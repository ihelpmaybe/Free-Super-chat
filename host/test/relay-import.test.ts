import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterEach, describe, it } from "node:test";
import type { Address, Hex } from "viem";
import { EMU_TREASURY, NATIVE_PLS } from "../src/config.js";
import { chainEmulator } from "../src/chain/emulator.js";
import { lineCommitHex } from "../src/deposit/commit.js";
import { db } from "../src/db/index.js";
import { deposits, spends } from "../src/db/schema.js";
import { getSpendById } from "../src/ledger/service.js";
import { usdMicrosToAmountRaw } from "../src/pricing/oracle.js";
import { importRelayTip } from "../src/relay/importTip.js";

const PAYER = "0x2222222222222222222222222222222222222222" as Address;
const TIP_USD_MICROS = 3_000_000;
const AMOUNT = usdMicrosToAmountRaw(TIP_USD_MICROS, 0.00003, 18);
const NAME = "RelayCaller";
const TEXT = "from vps relay";

function clearLedger(): void {
  db.delete(spends).where(sql`1=1`).run();
  db.delete(deposits).where(sql`1=1`).run();
}

afterEach(() => {
  clearLedger();
});

describe("relay import + verify", () => {
  it("imports a ready relay tip and verifies against frozen quote", async () => {
    const quotedAt = Math.floor(Date.now() / 1000);
    const commit = lineCommitHex(NAME, TEXT);
    const tx = chainEmulator.transfer({
      from: PAYER,
      to: EMU_TREASURY as Address,
      asset: NATIVE_PLS,
      amountRaw: AMOUNT,
      commit: commit as Hex,
    });

    const result = await importRelayTip({
      relayTipId: randomUUID(),
      spendId: randomUUID(),
      fromAddress: PAYER,
      name: NAME,
      text: TEXT,
      tipUsdMicros: TIP_USD_MICROS,
      expectedAsset: NATIVE_PLS,
      expectedAmountRaw: AMOUNT.toString(),
      quotedAt,
      quoteExpiresAt: quotedAt + 300,
      txHash: tx.hash,
    });

    assert.equal(result.paymentStatus, "verified");
    const row = getSpendById(result.spendId);
    assert.ok(row);
    assert.equal(row.paymentStatus, "verified");
    assert.equal(row.txHash, tx.hash.toLowerCase());
    assert.equal(row.expectedAmountRaw, AMOUNT.toString());
  });

  it("is idempotent on the same tx hash", async () => {
    const quotedAt = Math.floor(Date.now() / 1000);
    const commit = lineCommitHex(NAME, TEXT);
    const tx = chainEmulator.transfer({
      from: PAYER,
      to: EMU_TREASURY as Address,
      asset: NATIVE_PLS,
      amountRaw: AMOUNT,
      commit: commit as Hex,
    });
    const item = {
      relayTipId: randomUUID(),
      spendId: randomUUID(),
      fromAddress: PAYER,
      name: NAME,
      text: TEXT,
      tipUsdMicros: TIP_USD_MICROS,
      expectedAsset: NATIVE_PLS,
      expectedAmountRaw: AMOUNT.toString(),
      quotedAt,
      quoteExpiresAt: quotedAt + 300,
      txHash: tx.hash,
    };

    const first = await importRelayTip(item);
    const second = await importRelayTip({ ...item, relayTipId: randomUUID() });
    assert.equal(first.paymentStatus, "verified");
    assert.equal(second.paymentStatus, "verified");
    assert.equal(second.spendId, first.spendId);
    assert.equal(second.already, true);
  });
});
