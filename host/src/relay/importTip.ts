import { sha256Hex } from "../pricing/tts.js";
import {
  attachTxToSpend,
  createQuotedSpend,
  findSpendByTxHash,
  getSpendById,
} from "../ledger/service.js";
import { promotePendingSpend } from "../deposit/promotePending.js";

export type RelayPendingItem = {
  relayTipId: string;
  spendId: string;
  fromAddress: string;
  name: string;
  text: string;
  tipUsdMicros: number;
  expectedAsset: string;
  expectedAmountRaw: string;
  quotedAt: number;
  quoteExpiresAt: number;
  txHash: string;
  symbol?: string;
  decimals?: number;
  priceUsdPerToken?: number;
  priceSource?: string;
  createdAt?: number;
};

export type ImportRelayTipResult = {
  relayTipId: string;
  spendId: string;
  paymentStatus: "verified" | "not_verified";
  reason?: string;
  already?: boolean;
};

/**
 * Import one relay tip into local spends, then verify against PulseChain.
 * Idempotent on txHash — reuses an existing local row when present.
 */
export async function importRelayTip(
  item: RelayPendingItem,
): Promise<ImportRelayTipResult> {
  const txHash = String(item.txHash || "").toLowerCase();
  if (!/^0x[a-f0-9]{64}$/.test(txHash)) {
    throw new Error("invalid tx hash");
  }
  const fromAddress = item.fromAddress as `0x${string}`;
  const text = String(item.text ?? "").trim();
  const name = String(item.name ?? "").trim() || "Caller";

  const existing = findSpendByTxHash(txHash);
  let spendId: string;

  if (existing) {
    spendId = existing.id;
    if (existing.paymentStatus === "verified") {
      return {
        relayTipId: item.relayTipId,
        spendId,
        paymentStatus: "verified",
        already: true,
      };
    }
    if (!existing.txHash) {
      attachTxToSpend({ spendId, txHash, fromAddress });
    }
  } else {
    const created = createQuotedSpend({
      fromAddress,
      name,
      text,
      textSha256: sha256Hex(text),
      expectedAsset: item.expectedAsset,
      expectedAmountRaw: item.expectedAmountRaw,
      quotedAt: item.quotedAt,
      quoteExpiresAt: item.quoteExpiresAt,
    });
    spendId = created.spendId;
    attachTxToSpend({ spendId, txHash, fromAddress });
  }

  const row = getSpendById(spendId);
  if (!row) throw new Error("import failed");

  const promoted = await promotePendingSpend(row);
  return {
    relayTipId: item.relayTipId,
    spendId: promoted.spendId,
    paymentStatus: promoted.status,
    reason: promoted.status === "not_verified" ? promoted.reason : undefined,
    already: promoted.status === "verified" ? promoted.already : undefined,
  };
}
