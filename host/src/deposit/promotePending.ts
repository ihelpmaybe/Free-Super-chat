import { openSpeech } from "../crypto/chatSeal.js";
import {
  markSpendVerified,
  type PendingSpendRow,
} from "../ledger/service.js";
import { assertLineMatchesPayment } from "./commit.js";
import { ensureDepositFromTx } from "./credit.js";

export type PromotePendingResult =
  | {
      status: "verified";
      spendId: string;
      chargedUsdMicros: number;
      already: boolean;
    }
  | {
      status: "not_verified";
      spendId: string;
      reason: string;
    };

export type PromotePendingDeps = {
  ensureDepositFromTx: typeof ensureDepositFromTx;
  assertLineMatchesPayment: typeof assertLineMatchesPayment;
};

const defaultDeps: PromotePendingDeps = {
  ensureDepositFromTx,
  assertLineMatchesPayment,
};

function hasFrozenQuote(spend: PendingSpendRow): boolean {
  return Boolean(
    spend.expectedAsset &&
      spend.expectedAmountRaw &&
      /^[0-9]+$/.test(spend.expectedAmountRaw) &&
      spend.quotedAt != null,
  );
}

/**
 * Re-check one message-first spend against PulseChain (or injected mocks).
 * Compares on-chain payment to the frozen server quote — not the live market price.
 * On success, updates that SAME row to verified — never inserts a duplicate.
 */
export async function promotePendingSpend(
  spend: PendingSpendRow,
  deps: Partial<PromotePendingDeps> = {},
): Promise<PromotePendingResult> {
  const ensure = deps.ensureDepositFromTx ?? defaultDeps.ensureDepositFromTx;
  const assertCommit =
    deps.assertLineMatchesPayment ?? defaultDeps.assertLineMatchesPayment;

  if (!hasFrozenQuote(spend)) {
    return {
      status: "not_verified",
      spendId: spend.id,
      reason: "missing payment quote",
    };
  }

  const txHash = spend.txHash;
  if (!txHash || !/^0x[a-f0-9]{64}$/i.test(txHash)) {
    return {
      status: "not_verified",
      spendId: spend.id,
      reason: "missing tx hash",
    };
  }

  const expectedAsset = spend.expectedAsset!.toLowerCase();
  const expectedAmountRaw = BigInt(spend.expectedAmountRaw!);

  try {
    const dep = await ensure({
      txHash: txHash as `0x${string}`,
      fromAddress: spend.address as `0x${string}`,
    });
    if (dep.fromAddress.toLowerCase() !== spend.address.toLowerCase()) {
      return {
        status: "not_verified",
        spendId: spend.id,
        reason: "wallet does not match payment",
      };
    }
    if (dep.asset.toLowerCase() !== expectedAsset) {
      return {
        status: "not_verified",
        spendId: spend.id,
        reason: "asset does not match expected tip",
      };
    }
    const paidRaw = BigInt(dep.amountRaw);
    if (paidRaw < expectedAmountRaw) {
      return {
        status: "not_verified",
        spendId: spend.id,
        reason: "amount below quoted tip",
      };
    }
    const { name, text } = openSpeech(spend.name, spend.text);
    await assertCommit({
      txHash,
      asset: dep.asset,
      name,
      text,
    });
    const result = markSpendVerified({
      spendId: spend.id,
      amountUsdMicros: dep.creditUsdMicros,
    });
    return {
      status: "verified",
      spendId: result.spendId,
      chargedUsdMicros: result.chargedUsdMicros,
      already: result.already,
    };
  } catch (err) {
    return {
      status: "not_verified",
      spendId: spend.id,
      reason: err instanceof Error ? err.message : "verification failed",
    };
  }
}
