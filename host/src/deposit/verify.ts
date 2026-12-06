import {
  getAddress,
  parseAbiItem,
  parseEventLogs,
  type Address,
  type Hash,
} from "viem";
import { NATIVE_PLS, getAsset } from "../config.js";
import { pulseClient } from "../chain/rpc.js";
import { getTreasuryAddress } from "../settings/store.js";

const TRANSFER_EVENT = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);

export type VerifiedDeposit = {
  txHash: Hash;
  logIndex: number;
  fromAddress: Address;
  asset: Address;
  amountRaw: bigint;
};

/**
 * Read a tip tx from PulseChain — don't wait for chain watch.
 * Throws `payment not yet confirmed` if the receipt isn't in yet.
 */
export async function discoverPaymentOnchain(input: {
  txHash: Hash;
  fromAddress: Address;
}): Promise<VerifiedDeposit> {
  const treasury = getTreasuryAddress().toLowerCase();
  const from = input.fromAddress.toLowerCase();

  let receipt;
  try {
    receipt = await pulseClient.getTransactionReceipt({ hash: input.txHash });
  } catch {
    throw new Error("payment not yet confirmed");
  }
  if (!receipt) throw new Error("payment not yet confirmed");
  if (receipt.status !== "success") {
    throw new Error("transaction failed on chain");
  }

  const tx = await pulseClient.getTransaction({ hash: input.txHash });
  if (tx.from.toLowerCase() !== from) {
    throw new Error("wallet does not match payment");
  }

  if (tx.to && tx.to.toLowerCase() === treasury && tx.value > 0n) {
    return {
      txHash: input.txHash,
      logIndex: 0,
      fromAddress: getAddress(tx.from),
      asset: NATIVE_PLS,
      amountRaw: tx.value,
    };
  }

  const transfers = parseEventLogs({
    abi: [TRANSFER_EVENT],
    logs: receipt.logs,
    eventName: "Transfer",
  });
  const hit = transfers.find((log) => {
    if (!getAsset(log.address)) return false;
    if (log.args.to?.toLowerCase() !== treasury) return false;
    if (log.args.from?.toLowerCase() !== from) return false;
    return (log.args.value ?? 0n) > 0n;
  });
  if (!hit || !hit.args.from || hit.args.value === undefined) {
    throw new Error("payment not found");
  }
  return {
    txHash: input.txHash,
    logIndex: Number(hit.logIndex ?? 0),
    fromAddress: getAddress(hit.args.from),
    asset: getAddress(hit.address),
    amountRaw: hit.args.value,
  };
}

/** Confirm a claimed deposit actually hit the payee treasury on PulseChain. */
export async function verifyDepositOnchain(input: {
  txHash: Hash;
  logIndex?: number;
  fromAddress: Address;
  asset: Address;
  amountRaw: bigint;
}): Promise<VerifiedDeposit> {
  const treasury = getTreasuryAddress().toLowerCase();
  const receipt = await pulseClient.getTransactionReceipt({ hash: input.txHash });
  if (receipt.status !== "success") {
    throw new Error("transaction failed on chain");
  }

  if (input.asset.toLowerCase() === NATIVE_PLS.toLowerCase()) {
    const tx = await pulseClient.getTransaction({ hash: input.txHash });
    if (!tx.to || tx.to.toLowerCase() !== treasury) {
      throw new Error("tx is not a PLS payment to the show wallet");
    }
    if (tx.value !== input.amountRaw) {
      throw new Error("PLS amount does not match the chain");
    }
    if (tx.from.toLowerCase() !== input.fromAddress.toLowerCase()) {
      throw new Error("sender does not match the chain");
    }
    return {
      txHash: input.txHash,
      logIndex: 0,
      fromAddress: getAddress(tx.from),
      asset: NATIVE_PLS,
      amountRaw: tx.value,
    };
  }

  const token = getAsset(input.asset);
  if (!token) throw new Error("asset not allowlisted");

  const transfers = parseEventLogs({
    abi: [TRANSFER_EVENT],
    logs: receipt.logs,
    eventName: "Transfer",
  });
  const hit = transfers.find((log) => {
    if (log.address.toLowerCase() !== token.address.toLowerCase()) return false;
    if (log.args.to?.toLowerCase() !== treasury) return false;
    if (input.logIndex != null && Number(log.logIndex) !== Number(input.logIndex)) {
      return false;
    }
    return true;
  });
  if (!hit || !hit.args.from || hit.args.value === undefined) {
    throw new Error("no matching token transfer to the show wallet");
  }
  if (hit.args.value !== input.amountRaw) {
    throw new Error("token amount does not match the chain");
  }
  if (hit.args.from.toLowerCase() !== input.fromAddress.toLowerCase()) {
    throw new Error("sender does not match the chain");
  }
  return {
    txHash: input.txHash,
    logIndex: Number(hit.logIndex ?? input.logIndex ?? 0),
    fromAddress: getAddress(hit.args.from),
    asset: getAddress(token.address),
    amountRaw: hit.args.value,
  };
}
