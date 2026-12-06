import type { Hono } from "hono";
import type { Address } from "viem";
import { z } from "zod";
import { chainEmulator } from "../chain/emulator.js";
import { ALLOWLIST, NATIVE_PLS, env } from "../config.js";
import { openSpeech } from "../crypto/chatSeal.js";
import { submitDeposit } from "../deposit/credit.js";
import { issuePaymentQuote } from "../deposit/quote.js";
import { promotePendingSpend } from "../deposit/promotePending.js";
import {
  attachTxToSpend,
  getSpendById,
} from "../ledger/service.js";
import { getSpotUsd } from "../pricing/oracle.js";
import { formatUsdMicros } from "../pricing/tts.js";
import { autoTagSpend } from "../tags/service.js";
import {
  getTreasuryAddress,
  isTreasuryReady,
} from "../settings/store.js";
import { requireEmulate, requireTreasury } from "./routeHelpers.js";

export function registerDepositRoutes(app: Hono): void {
app.get("/v1/assets", async (c) => {
  const assets = await Promise.all(
    ALLOWLIST.map(async (a) => {
      try {
        const spot = await getSpotUsd(a.address, { requireLive: !env.EMULATE_CHAIN });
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
  const live = assets.some((a) => a.priceSource === "pulsex");
  return c.json({
    chainId: env.CHAIN_ID,
    treasury: getTreasuryAddress(),
    treasuryReady: isTreasuryReady(),
    oracle: live ? "pulsex" : env.EMULATE_CHAIN ? "stub" : "unavailable",
    assets,
  });
});

const depositSchema = z.object({
  txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
  logIndex: z.number().int().nonnegative().optional(),
  fromAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  asset: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  amountRaw: z.string().regex(/^[0-9]+$/),
});

app.post("/v1/deposit", async (c) => {
  const blocked = requireTreasury(c);
  if (blocked) return blocked;
  try {
    const body = depositSchema.parse(await c.req.json());
    const result = await submitDeposit({
      txHash: body.txHash as `0x${string}`,
      logIndex: body.logIndex,
      fromAddress: body.fromAddress as `0x${string}`,
      asset: body.asset as `0x${string}`,
      amountRaw: body.amountRaw,
    });
    return c.json({
      ...result,
      creditUsd: formatUsdMicros(result.creditUsdMicros),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "deposit failed";
    return c.json({ error: message }, 400);
  }
});

const emuFaucetSchema = z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
});

/** Seed emulated wallet balances (demo only). */
app.post("/v1/emulate/faucet", async (c) => {
  const blocked = requireEmulate(c);
  if (blocked) return blocked;
  try {
    const body = emuFaucetSchema.parse(await c.req.json());
    const grants = chainEmulator.faucet(body.address as Address);
    return c.json({
      emulate: true,
      address: body.address.toLowerCase(),
      grants,
      balances: chainEmulator.snapshot(body.address as Address),
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "faucet failed" }, 400);
  }
});

const emuDepositSchema = z.object({
  fromAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  asset: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  amountRaw: z.string().regex(/^[0-9]+$/),
  commit: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
});

/**
 * Fake onchain transfer → treasury, then credit the tip.
 * Powers local caller + host dual-UI without MetaMask/RPC.
 */
app.post("/v1/emulate/deposit", async (c) => {
  const blocked = requireEmulate(c);
  if (blocked) return blocked;
  try {
    const body = emuDepositSchema.parse(await c.req.json());
    const from = body.fromAddress as Address;
    const asset = body.asset as Address;
    const amountRaw = BigInt(body.amountRaw);

    const tx = chainEmulator.transfer({
      from,
      to: getTreasuryAddress(),
      asset,
      amountRaw,
      commit: body.commit as `0x${string}`,
    });

    const result = await submitDeposit({
      txHash: tx.hash,
      logIndex: tx.logIndex,
      fromAddress: from,
      asset,
      amountRaw: amountRaw.toString(),
    });

    return c.json({
      emulate: true,
      txHash: tx.hash,
      blockNumber: tx.blockNumber,
      ...result,
      creditUsd: formatUsdMicros(result.creditUsdMicros),
      chainBalances: {
        payer: chainEmulator.snapshot(from),
        treasury: chainEmulator.snapshot(getTreasuryAddress()),
      },
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "emulate deposit failed" }, 400);
  }
});

app.get("/v1/emulate/balances/:address", (c) => {
  const blocked = requireEmulate(c);
  if (blocked) return blocked;
  const address = c.req.param("address");
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return c.json({ error: "invalid address" }, 400);
  }
  return c.json({
    emulate: true,
    address: address.toLowerCase(),
    balances: chainEmulator.snapshot(address as Address),
  });
});

const quoteSchema = z.object({
  tipUsdMicros: z.number().int().positive(),
  asset: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  fromAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  name: z.string().min(1).max(64),
  text: z.string().max(50_000).default(""),
  tipOnly: z.boolean().optional(),
});

/** Server-priced tip quote — freezes expected_asset / expected_amount_raw on a spends row. */
app.post("/v1/quote", async (c) => {
  const blocked = requireTreasury(c);
  if (blocked) return blocked;
  let body: z.infer<typeof quoteSchema>;
  try {
    body = quoteSchema.parse(await c.req.json());
  } catch (err) {
    return c.json({ error: "invalid body", detail: String(err) }, 400);
  }
  const tipOnly = Boolean(body.tipOnly);
  const text = tipOnly ? "" : body.text.trim();
  if (!tipOnly && !text) {
    return c.json({ error: "Write a line, or tick no message" }, 400);
  }
  try {
    const quote = await issuePaymentQuote({
      tipUsdMicros: body.tipUsdMicros,
      asset: body.asset as `0x${string}`,
      fromAddress: body.fromAddress as `0x${string}`,
      name: body.name.trim(),
      text,
    });
    return c.json({ ok: true, ...quote });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "quote failed" },
      400,
    );
  }
});

const lineSchema = z.object({
  spendId: z.string().uuid(),
  text: z.string().max(50_000).default(""),
  name: z.string().min(1).max(64),
  fromAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
  /** Ignored for enforcement — quote on the spend row is authoritative. */
  asset: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  amountRaw: z.string().regex(/^[0-9]+$/).optional(),
  tipOnly: z.boolean().optional(),
});

/** Attach tip tx to a quoted message, then verify against the frozen server quote. */
app.post("/v1/line", async (c) => {
  const blocked = requireTreasury(c);
  if (blocked) return blocked;
  let body: z.infer<typeof lineSchema>;
  try {
    body = lineSchema.parse(await c.req.json());
  } catch (err) {
    return c.json({ error: "invalid body", detail: String(err) }, 400);
  }
  const tipOnly = Boolean(body.tipOnly);
  const text = tipOnly ? "" : body.text.trim();
  const name = body.name.trim();
  if (!tipOnly && !text) {
    return c.json({ error: "Write a line, or tick no message" }, 400);
  }

  const txHash = body.txHash as `0x${string}`;
  const fromAddress = body.fromAddress as `0x${string}`;

  let attached: ReturnType<typeof attachTxToSpend>;
  try {
    attached = attachTxToSpend({
      spendId: body.spendId,
      txHash,
      fromAddress,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "line failed";
    const status =
      message === "wallet does not match payment" ||
      message === "tx already linked to another message" ||
      message === "message already linked to a different tx"
        ? 403
        : message === "quote not found"
          ? 404
          : 400;
    return c.json({ error: message }, status);
  }

  const row = getSpendById(attached.spendId);
  if (!row) {
    return c.json({ error: "could not attach line" }, 400);
  }

  // Quote is authoritative — never echo a swapped name/text from the request.
  const quoted = openSpeech(row.name, row.text);
  if (quoted.name !== name || quoted.text !== text) {
    return c.json({ error: "line does not match quote" }, 403);
  }
  const canonicalName = quoted.name;
  const canonicalText = quoted.text;
  const canonicalTipOnly = !canonicalText;

  if (attached.alreadyVerified) {
    return c.json({
      ok: true,
      spendId: attached.spendId,
      name: canonicalName,
      text: canonicalText,
      tipOnly: canonicalTipOnly,
      paymentStatus: "verified",
      chargedUsdMicros: row.amountUsdMicros,
      chargedUsd: formatUsdMicros(row.amountUsdMicros),
      delivery: "payee_inbox",
      tags: [],
    });
  }

  const promoted = await promotePendingSpend(row);
  if (promoted.status === "verified") {
    let lineTags: ReturnType<typeof autoTagSpend> = [];
    if (!promoted.already) {
      try {
        lineTags = autoTagSpend(promoted.spendId);
      } catch {
        lineTags = [];
      }
    }

    return c.json({
      ok: true,
      spendId: promoted.spendId,
      name: canonicalName,
      text: canonicalText,
      tipOnly: canonicalTipOnly,
      paymentStatus: "verified",
      chargedUsdMicros: promoted.chargedUsdMicros,
      chargedUsd: formatUsdMicros(promoted.chargedUsdMicros),
      delivery: "payee_inbox",
      tags: lineTags,
    });
  }

  return c.json({
    ok: true,
    spendId: attached.spendId,
    name: canonicalName,
    text: canonicalText,
    tipOnly: canonicalTipOnly,
    paymentStatus: "not_verified",
    chargedUsdMicros: 0,
    chargedUsd: formatUsdMicros(0),
    delivery: "payee_inbox",
    pendingReason: promoted.reason,
    tags: [],
  });
});
}
