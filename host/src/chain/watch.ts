import {
  getAddress,
  parseAbiItem,
  type Address,
  type Hash,
} from "viem";
import {
  ALLOWLIST,
  EMU_TREASURY,
  NATIVE_PLS,
  env,
  getAsset,
} from "../config.js";
import { submitDeposit } from "../deposit/credit.js";
import { promotePendingSpend } from "../deposit/promotePending.js";
import { verifyDepositOnchain } from "../deposit/verify.js";
import { listPendingSpends } from "../ledger/service.js";
import {
  getSetting,
  getTreasuryAddress,
  isChainWatchEnabled,
  setChainWatchEnabled,
  setSetting,
} from "../settings/store.js";
import { pulseClient } from "./rpc.js";

const TRANSFER_EVENT = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);

const CURSOR_KEY = "chain_watch_block";
const TREASURY_SEEN_KEY = "chain_watch_treasury";
/** Treasury catch-up scan (full blocks) — can be slow / flaky on public RPC. */
const SCAN_MS = 6_000;
/**
 * Pending tip promotion (tx-hash → verify). Independent of the scan so a hung
 * getBlock / scan error cannot leave inbox tips `not_verified` for minutes.
 */
const RECONCILE_MS = 3_000;
const CONFIRMATIONS = 1n;
const MAX_RANGE = 12n;
const LOOKBACK = 120n;

export type ChainWatchStatus = {
  enabled: boolean;
  watching: boolean;
  rpcUrl: string;
  chainId: number;
  treasury: string;
  headBlock: number | null;
  scannedBlock: number | null;
  lastTickAt: number | null;
  lastError: string | null;
  creditedTotal: number;
};

const status: ChainWatchStatus = {
  enabled: false,
  watching: false,
  rpcUrl: env.RPC_URL,
  chainId: env.CHAIN_ID,
  treasury: "",
  headBlock: null,
  scannedBlock: null,
  lastTickAt: null,
  lastError: null,
  creditedTotal: 0,
};

let scanTimer: ReturnType<typeof setInterval> | null = null;
let reconcileTimer: ReturnType<typeof setInterval> | null = null;
let scanning = false;
let reconciling = false;

export function getChainWatchStatus(): ChainWatchStatus {
  return {
    ...status,
    enabled: isChainWatchEnabled(),
    treasury: getTreasuryAddress(),
  };
}

function isWatchableTreasury(addr: string): boolean {
  const a = addr.toLowerCase();
  if (a === "0x0000000000000000000000000000000000000000") return false;
  if (a === EMU_TREASURY.toLowerCase()) return false;
  return true;
}

function erc20Allowlist(): Address[] {
  return ALLOWLIST.filter((a) => a.address.toLowerCase() !== NATIVE_PLS.toLowerCase()).map(
    (a) => getAddress(a.address),
  );
}

async function creditOne(input: {
  txHash: Hash;
  logIndex: number;
  fromAddress: Address;
  asset: Address;
  amountRaw: bigint;
}): Promise<boolean> {
  if (input.amountRaw <= 0n) return false;
  if (!getAsset(input.asset)) return false;
  const result = await submitDeposit({
    txHash: input.txHash,
    logIndex: input.logIndex,
    fromAddress: input.fromAddress,
    asset: input.asset,
    amountRaw: input.amountRaw.toString(),
    verified: true,
  });
  return Boolean(result.credited);
}

/**
 * Promote message-first inbox rows once PulseChain confirms the tip.
 * Same spend id — never inserts a second message.
 */
export async function reconcilePendingSpends(): Promise<number> {
  const pending = listPendingSpends();
  let verified = 0;
  for (const spend of pending) {
    const result = await promotePendingSpend(spend);
    if (result.status === "verified" && !result.already) {
      verified += 1;
    } else if (result.status === "not_verified") {
      console.warn(`[chain-watch] pending ${spend.txHash}:`, result.reason);
    }
  }
  return verified;
}

async function scanRange(fromBlock: bigint, toBlock: bigint, treasury: Address): Promise<number> {
  let credited = 0;
  const tokens = erc20Allowlist();
  if (tokens.length) {
    const logs = await pulseClient.getLogs({
      address: tokens,
      event: TRANSFER_EVENT,
      args: { to: treasury },
      fromBlock,
      toBlock,
    });
    for (const log of logs) {
      const token = getAsset(log.address);
      const from = log.args.from;
      const value = log.args.value;
      if (!token || !from || value === undefined) continue;
      try {
        if (
          await creditOne({
            txHash: log.transactionHash,
            logIndex: Number(log.logIndex ?? 0),
            fromAddress: getAddress(from),
            asset: getAddress(token.address),
            amountRaw: value,
          })
        ) {
          credited += 1;
        }
      } catch (err) {
        console.warn(
          `[chain-watch] erc20 ${log.transactionHash}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  for (let n = fromBlock; n <= toBlock; n += 1n) {
    const block = await pulseClient.getBlock({ blockNumber: n, includeTransactions: true });
    for (const tx of block.transactions) {
      if (typeof tx === "string" || !tx.to || !tx.value) continue;
      if (tx.to.toLowerCase() !== treasury.toLowerCase()) continue;
      if (tx.value === 0n) continue;
      try {
        // Never credit native PLS as verified until receipt.status === "success".
        const checked = await verifyDepositOnchain({
          txHash: tx.hash,
          logIndex: 0,
          fromAddress: getAddress(tx.from),
          asset: NATIVE_PLS,
          amountRaw: tx.value,
        });
        if (
          await creditOne({
            txHash: checked.txHash,
            logIndex: checked.logIndex,
            fromAddress: checked.fromAddress,
            asset: checked.asset,
            amountRaw: checked.amountRaw,
          })
        ) {
          credited += 1;
        }
      } catch (err) {
        console.warn(`[chain-watch] pls ${tx.hash}:`, err instanceof Error ? err.message : err);
      }
    }
  }

  return credited;
}

function watchGate(): "off" | "no_treasury" | "ok" {
  status.enabled = isChainWatchEnabled();
  if (!status.enabled) {
    status.watching = false;
    status.lastError = null;
    return "off";
  }
  const treasury = getTreasuryAddress();
  status.treasury = treasury;
  if (!isWatchableTreasury(treasury)) {
    status.watching = false;
    status.lastError = env.EMULATE_CHAIN
      ? null
      : "Set payment wallet in Settings to watch PulseChain";
    return "no_treasury";
  }
  return "ok";
}

/**
 * Promote known not_verified tips by tx hash. Does not depend on the
 * treasury block cursor — safe to run while a slow scan is in flight.
 */
async function tickReconcile(): Promise<void> {
  if (reconciling) return;
  reconciling = true;
  try {
    if (watchGate() !== "ok") {
      status.lastTickAt = Math.floor(Date.now() / 1000);
      return;
    }
    const promoted = await reconcilePendingSpends();
    if (promoted) {
      console.log(`[chain-watch] verified ${promoted} pending message(s)`);
    }
    status.watching = true;
    status.lastTickAt = Math.floor(Date.now() / 1000);
  } catch (err) {
    status.lastError = err instanceof Error ? err.message : "reconcile failed";
    status.lastTickAt = Math.floor(Date.now() / 1000);
    console.warn(`[chain-watch] reconcile:`, status.lastError);
  } finally {
    reconciling = false;
  }
}

/** Background treasury scan for tips that never hit /v1/line (or relay). */
async function tickScan(): Promise<void> {
  if (scanning) return;
  scanning = true;
  try {
    if (watchGate() !== "ok") {
      status.lastTickAt = Math.floor(Date.now() / 1000);
      return;
    }
    const treasury = getTreasuryAddress();

    const seen = (getSetting(TREASURY_SEEN_KEY) ?? "").toLowerCase();
    if (seen !== treasury.toLowerCase()) {
      setSetting(TREASURY_SEEN_KEY, treasury);
      setSetting(CURSOR_KEY, "0");
    }

    const head = await pulseClient.getBlockNumber();
    status.headBlock = Number(head);
    const confirmed = head > CONFIRMATIONS ? head - CONFIRMATIONS : 0n;

    let credited = 0;
    if (confirmed > 0n) {
      let from = BigInt(getSetting(CURSOR_KEY) || "0");
      if (from === 0n) {
        from = confirmed > LOOKBACK ? confirmed - LOOKBACK + 1n : 1n;
      } else {
        from += 1n;
      }
      if (from <= confirmed) {
        let to = confirmed;
        if (to - from + 1n > MAX_RANGE) to = from + MAX_RANGE - 1n;

        credited = await scanRange(from, to, getAddress(treasury));
        setSetting(CURSOR_KEY, String(to));
        status.scannedBlock = Number(to);
        status.creditedTotal += credited;
        if (credited) {
          console.log(`[chain-watch] credited ${credited} deposit(s) through block ${to}`);
        }
      } else {
        status.scannedBlock = Number(confirmed);
      }
    }

    status.watching = true;
    status.lastError = null;
    status.lastTickAt = Math.floor(Date.now() / 1000);
  } catch (err) {
    // Leave watching true if reconcile is healthy — scan RPC flakes must not
    // freeze tip verification.
    status.lastError = err instanceof Error ? err.message : "watch failed";
    status.lastTickAt = Math.floor(Date.now() / 1000);
    console.warn(`[chain-watch] scan:`, status.lastError);
  } finally {
    scanning = false;
  }
}

export function stopChainWatcher(): void {
  if (scanTimer) {
    clearInterval(scanTimer);
    scanTimer = null;
  }
  if (reconcileTimer) {
    clearInterval(reconcileTimer);
    reconcileTimer = null;
  }
  status.enabled = false;
  status.watching = false;
  status.lastError = null;
  status.lastTickAt = Math.floor(Date.now() / 1000);
}

export function startChainWatcher(): void {
  status.rpcUrl = env.RPC_URL;
  status.chainId = env.CHAIN_ID;
  status.enabled = true;
  if (!reconcileTimer) {
    reconcileTimer = setInterval(() => void tickReconcile(), RECONCILE_MS);
  }
  if (!scanTimer) {
    scanTimer = setInterval(() => void tickScan(), SCAN_MS);
  }
  void tickReconcile();
  void tickScan();
}

/** Honor the host toggle. Call on boot and whenever they flip Watch PulseChain. */
export function syncChainWatcher(): ChainWatchStatus {
  if (isChainWatchEnabled()) startChainWatcher();
  else stopChainWatcher();
  return getChainWatchStatus();
}

export function setChainWatchRunning(enabled: boolean): ChainWatchStatus {
  setChainWatchEnabled(enabled);
  return syncChainWatcher();
}
