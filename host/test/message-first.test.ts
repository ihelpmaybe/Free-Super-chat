import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { afterEach, describe, it } from "node:test";
import type { Address, Hex } from "viem";
import { EMU_TREASURY, NATIVE_PLS } from "../src/config.js";
import { chainEmulator } from "../src/chain/emulator.js";
import { reconcilePendingSpends } from "../src/chain/watch.js";
import { lineCommitHex } from "../src/deposit/commit.js";
import { promotePendingSpend } from "../src/deposit/promotePending.js";
import { issuePaymentQuote } from "../src/deposit/quote.js";
import { db } from "../src/db/index.js";
import { deposits, spends } from "../src/db/schema.js";
import {
  attachTxToSpend,
  createQuotedSpend,
  getSpendById,
  listPendingSpends,
  upsertPendingSpend,
} from "../src/ledger/service.js";
import { usdMicrosToAmountRaw } from "../src/pricing/oracle.js";
import { sha256Hex } from "../src/pricing/tts.js";

const PAYER = "0x2222222222222222222222222222222222222222" as Address;
const OTHER = "0x3333333333333333333333333333333333333333" as Address;
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39" as Address;
/** Stub PLS @ $0.00003 → ~$3 tip needs 100_000 PLS. */
const TIP_USD_MICROS = 3_000_000;
const AMOUNT = usdMicrosToAmountRaw(TIP_USD_MICROS, 0.00003, 18);
const NAME = "Caller";
const TEXT = "hello show";

function clearLedger(): void {
  db.delete(spends).where(sql`1=1`).run();
  db.delete(deposits).where(sql`1=1`).run();
}

function pay(opts?: {
  from?: Address;
  asset?: Address;
  amountRaw?: bigint;
  name?: string;
  text?: string;
  commit?: Hex | null;
}) {
  const from = opts?.from ?? PAYER;
  const asset = opts?.asset ?? NATIVE_PLS;
  const amountRaw = opts?.amountRaw ?? AMOUNT;
  const name = opts?.name ?? NAME;
  const text = opts?.text ?? TEXT;
  const commit =
    opts?.commit === null
      ? undefined
      : (opts?.commit ?? lineCommitHex(name, text));
  return chainEmulator.transfer({
    from,
    to: EMU_TREASURY as Address,
    asset,
    amountRaw,
    commit,
  });
}

function quotedPending(input?: {
  txHash?: string;
  fromAddress?: string;
  name?: string;
  text?: string;
  expectedAsset?: string;
  expectedAmountRaw?: string;
  quotedAt?: number;
}) {
  const text = input?.text ?? TEXT;
  const quotedAt = input?.quotedAt ?? Math.floor(Date.now() / 1000);
  const { spendId } = createQuotedSpend({
    fromAddress: input?.fromAddress ?? PAYER,
    name: input?.name ?? NAME,
    text,
    textSha256: sha256Hex(text),
    expectedAsset: input?.expectedAsset ?? NATIVE_PLS,
    expectedAmountRaw: input?.expectedAmountRaw ?? AMOUNT.toString(),
    quotedAt,
    quoteExpiresAt: quotedAt + 300,
  });
  if (input?.txHash) {
    attachTxToSpend({
      spendId,
      txHash: input.txHash,
      fromAddress: input?.fromAddress ?? PAYER,
    });
  }
  return getSpendById(spendId)!;
}

afterEach(() => {
  clearLedger();
});

describe("message-first verification", () => {
  it("valid PulseChain payment → message becomes verified", async () => {
    const tx = pay();
    const row = quotedPending({ txHash: tx.hash });
    assert.equal(row.paymentStatus, "not_verified");
    assert.ok(row.quotedAt != null);

    const result = await promotePendingSpend(getSpendById(row.id)!);
    assert.equal(result.status, "verified");
    const next = getSpendById(row.id)!;
    assert.equal(next.paymentStatus, "verified");
    assert.ok(next.verifiedAt != null);
    assert.ok(next.amountUsdMicros > 0);
  });

  it("wrong wallet → stays not_verified", async () => {
    const tx = pay({ from: OTHER });
    const row = quotedPending({ txHash: tx.hash, fromAddress: PAYER });
    const result = await promotePendingSpend(getSpendById(row.id)!);
    assert.equal(result.status, "not_verified");
    assert.match(result.reason, /wallet|payment not found|does not match/i);
    assert.equal(getSpendById(row.id)?.paymentStatus, "not_verified");
  });

  it("failed/reverted tx → stays not_verified", async () => {
    const tx = pay();
    const row = quotedPending({ txHash: tx.hash });
    const result = await promotePendingSpend(getSpendById(row.id)!, {
      ensureDepositFromTx: async () => {
        throw new Error("transaction failed on chain");
      },
    });
    assert.equal(result.status, "not_verified");
    assert.equal(result.reason, "transaction failed on chain");
  });

  it("missing/unconfirmed receipt → stays not_verified", async () => {
    const fakeHash =
      "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const row = quotedPending({ txHash: fakeHash });
    const result = await promotePendingSpend(getSpendById(row.id)!, {
      ensureDepositFromTx: async () => {
        throw new Error("payment not yet confirmed");
      },
    });
    assert.equal(result.status, "not_verified");
    assert.equal(result.reason, "payment not yet confirmed");
  });

  it("correct tx later confirms → same message flips to verified", async () => {
    const reservedHash =
      "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const row = quotedPending({ txHash: reservedHash });

    const first = await promotePendingSpend(getSpendById(row.id)!, {
      ensureDepositFromTx: async () => {
        throw new Error("payment not yet confirmed");
      },
    });
    assert.equal(first.status, "not_verified");

    const later = await promotePendingSpend(getSpendById(row.id)!, {
      ensureDepositFromTx: async () => ({
        id: "dep-1",
        txHash: reservedHash,
        logIndex: 0,
        fromAddress: PAYER.toLowerCase(),
        asset: NATIVE_PLS.toLowerCase(),
        amountRaw: AMOUNT.toString(),
        creditUsdMicros: 3_000_000,
        priceUsdPerToken: "0.00003",
        createdAt: Math.floor(Date.now() / 1000),
      }),
      assertLineMatchesPayment: async () => {},
    });
    assert.equal(later.status, "verified");
    assert.equal(later.spendId, row.id);
    assert.equal(db.select().from(spends).all().length, 1);
  });

  it("wrong sender → stays not_verified", async () => {
    const tx = pay();
    const row = quotedPending({ txHash: tx.hash });
    const result = await promotePendingSpend(getSpendById(row.id)!, {
      ensureDepositFromTx: async () => ({
        id: "dep-wrong-sender",
        txHash: tx.hash.toLowerCase(),
        logIndex: 0,
        fromAddress: OTHER.toLowerCase(),
        asset: NATIVE_PLS.toLowerCase(),
        amountRaw: AMOUNT.toString(),
        creditUsdMicros: 3_000_000,
        priceUsdPerToken: "0.00003",
        createdAt: Math.floor(Date.now() / 1000),
      }),
    });
    assert.equal(result.status, "not_verified");
    assert.equal(result.reason, "wallet does not match payment");
  });

  it("wrong asset/amount → stays not_verified", async () => {
    const tx = pay({ asset: NATIVE_PLS, amountRaw: AMOUNT });
    const badAsset = quotedPending({
      txHash: tx.hash,
      expectedAsset: HEX,
      expectedAmountRaw: AMOUNT.toString(),
    });
    const assetResult = await promotePendingSpend(getSpendById(badAsset.id)!);
    assert.equal(assetResult.status, "not_verified");
    assert.equal(assetResult.reason, "asset does not match expected tip");

    clearLedger();
    const tx2 = pay({ amountRaw: AMOUNT });
    const badAmt = quotedPending({
      txHash: tx2.hash,
      expectedAmountRaw: (AMOUNT * 2n).toString(),
    });
    const amtResult = await promotePendingSpend(getSpendById(badAmt.id)!);
    assert.equal(amtResult.status, "not_verified");
    assert.equal(amtResult.reason, "amount below quoted tip");
  });

  it("line commit mismatch → stays not_verified", async () => {
    const tx = pay({ commit: lineCommitHex(NAME, "different line") });
    const row = quotedPending({ txHash: tx.hash, text: TEXT });
    const result = await promotePendingSpend(getSpendById(row.id)!);
    assert.equal(result.status, "not_verified");
    assert.equal(result.reason, "line does not match payment");
  });

  it("duplicate tx does not create duplicate messages", async () => {
    const tx = pay();
    const first = quotedPending({ txHash: tx.hash });
    const second = upsertPendingSpend({
      txHash: tx.hash,
      fromAddress: PAYER,
      text: TEXT,
      name: NAME,
      textSha256: sha256Hex(TEXT),
      expectedAsset: "0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
      expectedAmountRaw: "1",
      quotedAt: 1,
    });
    assert.equal(second.spendId, first.id);
    // Frozen quote must not be overwritten by client-supplied fake amounts.
    assert.equal(getSpendById(first.id)?.expectedAmountRaw, AMOUNT.toString());
    assert.equal(getSpendById(first.id)?.expectedAsset?.toLowerCase(), NATIVE_PLS.toLowerCase());

    const promoted = await promotePendingSpend(getSpendById(first.id)!);
    assert.equal(promoted.status, "verified");
    assert.equal(db.select().from(spends).all().length, 1);
  });

  it("watcher reconciliation upgrades an existing pending message", async () => {
    const tx = pay();
    const row = quotedPending({ txHash: tx.hash });
    assert.equal(listPendingSpends().length, 1);

    const promoted = await reconcilePendingSpends();
    assert.equal(promoted, 1);
    assert.equal(listPendingSpends().length, 0);
    assert.equal(getSpendById(row.id)?.paymentStatus, "verified");
  });

  it("missing server quote → stays not_verified", async () => {
    const tx = pay();
    const orphan = upsertPendingSpend({
      txHash: tx.hash,
      fromAddress: PAYER,
      text: TEXT,
      name: NAME,
      textSha256: sha256Hex(TEXT),
      // no quotedAt / expected_*
    });
    const result = await promotePendingSpend(getSpendById(orphan.spendId)!);
    assert.equal(result.status, "not_verified");
    assert.equal(result.reason, "missing payment quote");
  });
});

describe("frozen server quote vs price movement", () => {
  it("valid payment against original quote verifies", async () => {
    const quote = await issuePaymentQuote({
      tipUsdMicros: TIP_USD_MICROS,
      asset: NATIVE_PLS,
      fromAddress: PAYER,
      name: NAME,
      text: TEXT,
    });
    assert.ok(BigInt(quote.expectedAmountRaw) > 0n);
    const tx = pay({ amountRaw: BigInt(quote.expectedAmountRaw) });
    attachTxToSpend({
      spendId: quote.spendId,
      txHash: tx.hash,
      fromAddress: PAYER,
    });
    const result = await promotePendingSpend(getSpendById(quote.spendId)!);
    assert.equal(result.status, "verified");
  });

  it("price changes after quote creation do not rewrite the quote", async () => {
    const quote = await issuePaymentQuote({
      tipUsdMicros: TIP_USD_MICROS,
      asset: NATIVE_PLS,
      fromAddress: PAYER,
      name: NAME,
      text: TEXT,
    });
    const frozen = quote.expectedAmountRaw;
    assert.equal(getSpendById(quote.spendId)?.expectedAmountRaw, frozen);

    // Simulate a later market that would require a different raw amount for the same USD tip.
    const laterRaw = usdMicrosToAmountRaw(
      TIP_USD_MICROS,
      quote.priceUsdPerToken * 10,
      quote.decimals,
    );
    assert.notEqual(laterRaw.toString(), frozen);
    assert.equal(getSpendById(quote.spendId)?.expectedAmountRaw, frozen);

    const tx = pay({ amountRaw: BigInt(frozen) });
    attachTxToSpend({
      spendId: quote.spendId,
      txHash: tx.hash,
      fromAddress: PAYER,
    });
    const result = await promotePendingSpend(getSpendById(quote.spendId)!);
    assert.equal(result.status, "verified");
  });

  it("underpayment remains unverified even if price later changes", async () => {
    const quote = await issuePaymentQuote({
      tipUsdMicros: TIP_USD_MICROS,
      asset: NATIVE_PLS,
      fromAddress: PAYER,
      name: NAME,
      text: TEXT,
    });
    const frozen = BigInt(quote.expectedAmountRaw);
    const under = frozen / 2n;
    assert.ok(under > 0n && under < frozen);

    const tx = pay({ amountRaw: under });
    attachTxToSpend({
      spendId: quote.spendId,
      txHash: tx.hash,
      fromAddress: PAYER,
    });

    // Later price where `under` would cover the USD tip — still fails raw quote check.
    const laterWouldNeed = usdMicrosToAmountRaw(
      TIP_USD_MICROS,
      quote.priceUsdPerToken * 2,
      quote.decimals,
    );
    assert.ok(under >= laterWouldNeed);

    const result = await promotePendingSpend(getSpendById(quote.spendId)!);
    assert.equal(result.status, "not_verified");
    assert.equal(result.reason, "amount below quoted tip");
    assert.equal(getSpendById(quote.spendId)?.expectedAmountRaw, frozen.toString());
  });

  it("client fake/omitted amount cannot weaken a frozen quote", async () => {
    const quote = await issuePaymentQuote({
      tipUsdMicros: TIP_USD_MICROS,
      asset: NATIVE_PLS,
      fromAddress: PAYER,
      name: NAME,
      text: TEXT,
    });
    const tx = pay({ amountRaw: BigInt(quote.expectedAmountRaw) });
    attachTxToSpend({
      spendId: quote.spendId,
      txHash: tx.hash,
      fromAddress: PAYER,
    });

    upsertPendingSpend({
      txHash: tx.hash,
      fromAddress: PAYER,
      text: TEXT,
      name: NAME,
      textSha256: sha256Hex(TEXT),
      expectedAsset: NATIVE_PLS,
      expectedAmountRaw: "1",
      quotedAt: 999,
    });
    const row = getSpendById(quote.spendId)!;
    assert.equal(row.expectedAmountRaw, quote.expectedAmountRaw);
    assert.equal(row.quotedAt, quote.quotedAt);

    const result = await promotePendingSpend(row);
    assert.equal(result.status, "verified");
  });
});
