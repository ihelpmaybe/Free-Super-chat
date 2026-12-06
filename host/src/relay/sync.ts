import { ALLOWLIST, NATIVE_PLS, env } from "../config.js";
import { QUOTE_TTL_SEC } from "../deposit/quote.js";
import { getSpotUsd } from "../pricing/oracle.js";
import {
  getTipRelayConfig,
  getTreasuryAddress,
  isTipRelayConfigured,
  isTreasuryReady,
} from "../settings/store.js";
import {
  ackPending,
  describeRelayError,
  pullPending,
  pushHeartbeat,
} from "./client.js";
import { importRelayTip } from "./importTip.js";

const INTERVAL_MS = 4_000;

export type TipRelayStatus = {
  configured: boolean;
  running: boolean;
  lastOkAt: number | null;
  lastError: string | null;
  lastHeartbeatAt: number | null;
  lastPullCount: number;
  lastImported: number;
  lastVerified: number;
};

const status: TipRelayStatus = {
  configured: false,
  running: false,
  lastOkAt: null,
  lastError: null,
  lastHeartbeatAt: null,
  lastPullCount: 0,
  lastImported: 0,
  lastVerified: 0,
};

let timer: ReturnType<typeof setInterval> | null = null;
let tickInflight: Promise<void> | null = null;

export function getTipRelayStatus(): TipRelayStatus {
  return {
    ...status,
    configured: isTipRelayConfigured(),
    running: Boolean(timer),
  };
}

async function buildHeartbeatAssets() {
  return Promise.all(
    ALLOWLIST.map(async (a) => {
      try {
        const spot = await getSpotUsd(a.address, {
          requireLive: !env.EMULATE_CHAIN,
        });
        return {
          address: a.address,
          symbol: a.symbol,
          decimals: a.decimals,
          native: a.address.toLowerCase() === NATIVE_PLS.toLowerCase(),
          usdPerToken: spot.usdPerToken,
          priceSource: spot.source,
          priceAsOf: spot.asOf,
        };
      } catch {
        return {
          address: a.address,
          symbol: a.symbol,
          decimals: a.decimals,
          native: a.address.toLowerCase() === NATIVE_PLS.toLowerCase(),
          usdPerToken: null,
          priceSource: "unavailable",
          priceAsOf: null,
        };
      }
    }),
  );
}

async function tickOnce(): Promise<void> {
  const cfg = getTipRelayConfig();
  if (!cfg.url || !cfg.token) {
    status.configured = false;
    return;
  }
  status.configured = true;

  const assets = await buildHeartbeatAssets();
  const live = assets.some((a) => a.priceSource === "pulsex");
  await pushHeartbeat(cfg.url, cfg.token, {
    treasury: getTreasuryAddress(),
    treasuryReady: isTreasuryReady(),
    chainId: env.CHAIN_ID,
    oracle: live ? "pulsex" : env.EMULATE_CHAIN ? "stub" : "unavailable",
    quoteTtlSec: QUOTE_TTL_SEC,
    assets,
  });
  status.lastHeartbeatAt = Math.floor(Date.now() / 1000);

  const pending = await pullPending(cfg.url, cfg.token);
  status.lastPullCount = pending.length;

  const ackIds: string[] = [];
  let imported = 0;
  let verified = 0;
  for (const item of pending) {
    try {
      const result = await importRelayTip(item);
      imported += 1;
      if (result.paymentStatus === "verified") verified += 1;
      // Ack after import even if still not_verified — desk owns the row;
      // chain watch / later reconcile will promote. Avoids endless re-pull storms.
      ackIds.push(item.relayTipId);
    } catch (err) {
      console.warn(
        `[tip-relay] import ${item.relayTipId}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
  if (ackIds.length) {
    await ackPending(cfg.url, cfg.token, ackIds);
  }
  status.lastImported = imported;
  status.lastVerified = verified;
  status.lastOkAt = Math.floor(Date.now() / 1000);
  status.lastError = null;
}

async function safeTick(): Promise<void> {
  if (tickInflight) return tickInflight;
  tickInflight = (async () => {
    try {
      await tickOnce();
    } catch (err) {
      status.lastError = describeRelayError(err);
      console.warn(`[tip-relay]`, status.lastError);
    } finally {
      tickInflight = null;
    }
  })();
  return tickInflight;
}

export function startTipRelaySync(): void {
  if (timer) return;
  if (!isTipRelayConfigured()) return;
  timer = setInterval(() => {
    void safeTick();
  }, INTERVAL_MS);
  void safeTick();
  console.log(`tip relay sync on → ${getTipRelayConfig().url}`);
}

export function stopTipRelaySync(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

/** Boot / after Settings save. */
export function syncTipRelay(): TipRelayStatus {
  stopTipRelaySync();
  // A URL/token save begins a fresh connection attempt; never show the old
  // relay's health as though it applied to the newly saved endpoint.
  status.lastOkAt = null;
  status.lastError = null;
  status.lastHeartbeatAt = null;
  status.lastPullCount = 0;
  status.lastImported = 0;
  status.lastVerified = 0;
  if (isTipRelayConfigured()) startTipRelaySync();
  return getTipRelayStatus();
}
