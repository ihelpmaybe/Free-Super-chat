import { ALLOWLIST, NATIVE_PLS, env, getAsset } from "../config.js";
import { roundUsdMicrosToCents } from "./tts.js";

export type SpotPrice = {
  asset: `0x${string}`;
  symbol: string;
  /** USD per 1 whole token (not wei). */
  usdPerToken: number;
  asOf: number;
  source: "stub" | "pulsex";
};

const STUB_USD: Record<string, number> = {
  PLS: 0.00003,
  WPLS: 0.00003,
  PLSX: 0.000006,
  HEX: 0.008,
  USDC: 1,
};

const WPLS =
  ALLOWLIST.find((a) => a.symbol === "WPLS")?.address.toLowerCase() ??
  "0xa1077a294dde1b09bb078844df40758a5d0f9a27";

const FALLBACK_SUBGRAPH =
  "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex";

const CACHE_TTL_SEC = Math.max(15, Math.min(30, Math.floor(env.ORACLE_MAX_AGE_SEC / 2)));
const STALE_OK_SEC = Math.max(env.ORACLE_MAX_AGE_SEC, 300);

type CacheRow = SpotPrice;
const cache = new Map<string, CacheRow>();
let inflight: Promise<void> | null = null;

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function priceLookupId(assetAddress: string): string {
  const addr = assetAddress.toLowerCase();
  if (addr === NATIVE_PLS.toLowerCase()) return WPLS;
  return addr;
}

function stubSpot(asset: NonNullable<ReturnType<typeof getAsset>>): SpotPrice {
  const usd = STUB_USD[asset.symbol];
  if (usd === undefined) {
    throw new Error(`no stub price for ${asset.symbol}`);
  }
  return {
    asset: asset.address,
    symbol: asset.symbol,
    usdPerToken: usd,
    asOf: nowSec(),
    source: "stub",
  };
}

async function subgraphQuery(
  url: string,
  ids: string[],
): Promise<Array<{ id: string; derivedUSD: string | null }>> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: `query($ids:[ID!]!){ tokens(where:{ id_in:$ids }){ id derivedUSD } }`,
      variables: { ids },
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`PulseX subgraph ${res.status}`);
  const json = (await res.json()) as {
    data?: { tokens?: Array<{ id: string; derivedUSD?: string | null }> };
    errors?: Array<{ message?: string }>;
  };
  if (json.errors?.length) {
    throw new Error(json.errors[0]?.message || "PulseX subgraph error");
  }
  return (json.data?.tokens || []).map((t) => ({
    id: String(t.id || "").toLowerCase(),
    derivedUSD: t.derivedUSD ?? null,
  }));
}

async function refreshPulsex(): Promise<void> {
  const ids = [...new Set(ALLOWLIST.map((a) => priceLookupId(a.address)))];
  let rows: Array<{ id: string; derivedUSD: string | null }>;
  try {
    rows = await subgraphQuery(env.PULSEX_SUBGRAPH_URL, ids);
  } catch {
    rows = await subgraphQuery(FALLBACK_SUBGRAPH, ids);
  }
  const byId = new Map(rows.map((r) => [r.id, r]));
  const t = nowSec();
  for (const asset of ALLOWLIST) {
    const row = byId.get(priceLookupId(asset.address));
    const usd = Number(row?.derivedUSD);
    if (!Number.isFinite(usd) || usd <= 0) continue;
    cache.set(asset.address.toLowerCase(), {
      asset: asset.address,
      symbol: asset.symbol,
      usdPerToken: usd,
      asOf: t,
      source: "pulsex",
    });
  }
}

async function ensurePulsex(force = false): Promise<void> {
  const t = nowSec();
  const sample = cache.get(WPLS) || cache.values().next().value;
  if (!force && sample && t - sample.asOf <= CACHE_TTL_SEC) return;
  if (inflight) {
    await inflight;
    return;
  }
  inflight = refreshPulsex().finally(() => {
    inflight = null;
  });
  await inflight;
}

/**
 * Spot USD for an allowlisted asset.
 * PulseX `derivedUSD` first; stub only if the graph is down (demo / display).
 */
export async function getSpotUsd(
  assetAddress: string,
  opts?: { requireLive?: boolean },
): Promise<SpotPrice> {
  const asset = getAsset(assetAddress);
  if (!asset) {
    throw new Error(`asset not allowlisted: ${assetAddress}`);
  }
  /** Demo / tests: never block on PulseX. */
  if (env.EMULATE_CHAIN && !opts?.requireLive) {
    return stubSpot(asset);
  }
  const key = asset.address.toLowerCase();
  try {
    await ensurePulsex();
  } catch (err) {
    const stale = cache.get(key);
    if (stale && nowSec() - stale.asOf <= STALE_OK_SEC) {
      return stale;
    }
    if (opts?.requireLive) {
      throw new Error(
        err instanceof Error ? `PulseX price unavailable: ${err.message}` : "PulseX price unavailable",
      );
    }
    return stubSpot(asset);
  }

  const hit = cache.get(key);
  if (hit && hit.source === "pulsex" && hit.usdPerToken > 0) {
    return hit;
  }
  if (opts?.requireLive) {
    throw new Error(`PulseX has no USD price for ${asset.symbol}`);
  }
  return stubSpot(asset);
}

export function assertFresh(asOf: number): void {
  const age = nowSec() - asOf;
  if (age > env.ORACLE_MAX_AGE_SEC) {
    throw new Error(`oracle price too stale (${age}s)`);
  }
}

/** Convert raw token amount → USD micros using whole-token USD price. */
export function rawToUsdMicros(
  amountRaw: bigint,
  decimals: number,
  usdPerToken: number,
): number {
  const scale = 10n ** BigInt(decimals);
  const whole = Number(amountRaw) / Number(scale);
  const micros = Math.floor(whole * usdPerToken * 1_000_000);
  if (!Number.isFinite(micros) || micros < 0) {
    throw new Error("invalid conversion");
  }
  return roundUsdMicrosToCents(micros);
}

/**
 * USD tip (micros) → minimum raw token amount at a spot price.
 * Uses ceil in base units so the payer meets the quoted USD floor.
 */
export function usdMicrosToAmountRaw(
  tipUsdMicros: number,
  usdPerToken: number,
  decimals: number,
): bigint {
  const tip = Math.trunc(Number(tipUsdMicros));
  if (!Number.isFinite(tip) || tip <= 0) {
    throw new Error("tip must be positive");
  }
  if (!(usdPerToken > 0) || !Number.isFinite(usdPerToken)) {
    throw new Error("invalid spot price");
  }
  const priceMicrosPerToken = BigInt(Math.round(usdPerToken * 1_000_000));
  if (priceMicrosPerToken <= 0n) {
    throw new Error("spot price too small");
  }
  const scale = 10n ** BigInt(decimals);
  // ceil(tip * 10^decimals / priceMicrosPerToken)
  return (BigInt(tip) * scale + priceMicrosPerToken - 1n) / priceMicrosPerToken;
}

export function isNative(asset: string): boolean {
  return asset.toLowerCase() === NATIVE_PLS.toLowerCase();
}
