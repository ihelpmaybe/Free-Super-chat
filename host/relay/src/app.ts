import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { requireHostToken } from "./auth.js";
import { env } from "./config.js";
import {
  ackTips,
  attachTxToTip,
  getHostState,
  getTipById,
  insertQuotedTip,
  listReadyTips,
  purgeExpiredQuotes,
  saveHeartbeat,
  type HeartbeatAsset,
} from "./db.js";
import { formatUsdMicros, usdMicrosToAmountRaw } from "./money.js";

function parseOrigins(): string[] {
  return env.PAYER_ORIGIN.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const app = new Hono();

app.use(
  "*",
  cors({
    origin: (origin) => {
      const allowed = parseOrigins();
      if (!allowed.length) return origin || "*";
      if (!origin) return allowed[0]!;
      return allowed.includes(origin) ? origin : allowed[0]!;
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Pulsetext-Relay-Token"],
  }),
);

app.get("/health", (c) => {
  const host = getHostState();
  return c.json({
    ok: true,
    service: "pulsetext-relay",
    hostUpdatedAt: host.updatedAt,
    treasuryReady: host.treasuryReady,
  });
});

app.get("/v1/assets", (c) => {
  const host = getHostState();
  let assets: HeartbeatAsset[] = [];
  try {
    assets = JSON.parse(host.assetsJson) as HeartbeatAsset[];
  } catch {
    assets = [];
  }
  return c.json({
    chainId: host.chainId,
    treasury: host.treasury || null,
    treasuryReady: host.treasuryReady,
    oracle: host.oracle,
    assets,
    relay: true,
    hostUpdatedAt: host.updatedAt,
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

app.post("/v1/quote", async (c) => {
  purgeExpiredQuotes();
  const host = getHostState();
  if (!host.treasuryReady || !host.treasury) {
    return c.json({ error: "Host hasn’t set a wallet yet" }, 503);
  }
  if (!host.updatedAt) {
    return c.json({ error: "Host desk offline — try again shortly" }, 503);
  }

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

  let assets: HeartbeatAsset[] = [];
  try {
    assets = JSON.parse(host.assetsJson) as HeartbeatAsset[];
  } catch {
    assets = [];
  }
  const asset = assets.find(
    (a) => a.address.toLowerCase() === body.asset.toLowerCase(),
  );
  if (!asset) return c.json({ error: "asset not allowlisted" }, 400);
  if (!(asset.usdPerToken && asset.usdPerToken > 0)) {
    return c.json({ error: "price unavailable for this coin" }, 400);
  }

  try {
    const amountRaw = usdMicrosToAmountRaw(
      body.tipUsdMicros,
      asset.usdPerToken,
      asset.decimals,
    );
    if (amountRaw <= 0n) {
      return c.json({ error: "tip too small for this coin" }, 400);
    }
    const quotedAt = Math.floor(Date.now() / 1000);
    const quoteExpiresAt = quotedAt + host.quoteTtlSec;
    const spendId = randomUUID();
    const tip = insertQuotedTip({
      id: spendId,
      fromAddress: body.fromAddress,
      name: body.name.trim() || "Caller",
      text,
      tipUsdMicros: body.tipUsdMicros,
      expectedAsset: asset.address,
      expectedAmountRaw: amountRaw.toString(),
      quotedAt,
      quoteExpiresAt,
      symbol: asset.symbol,
      decimals: asset.decimals,
      priceUsdPerToken: asset.usdPerToken,
      priceSource: asset.priceSource || "host",
    });

    return c.json({
      ok: true,
      spendId: tip.id,
      expectedAsset: tip.expectedAsset,
      expectedAmountRaw: tip.expectedAmountRaw,
      quotedAt: tip.quotedAt,
      quoteExpiresAt: tip.quoteExpiresAt,
      tipUsdMicros: tip.tipUsdMicros,
      tipUsd: formatUsdMicros(tip.tipUsdMicros),
      symbol: tip.symbol,
      decimals: tip.decimals,
      priceUsdPerToken: tip.priceUsdPerToken,
      priceSource: tip.priceSource,
    });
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
  asset: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  amountRaw: z.string().regex(/^[0-9]+$/).optional(),
  tipOnly: z.boolean().optional(),
});

/**
 * Attach tip tx on the relay. Verification happens on the stream PC after pull.
 * Always returns not_verified so callers know the host desk must confirm on-chain.
 */
app.post("/v1/line", async (c) => {
  const host = getHostState();
  if (!host.treasuryReady) {
    return c.json({ error: "Host hasn’t set a wallet yet" }, 503);
  }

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

  const existing = getTipById(body.spendId);
  if (!existing) return c.json({ error: "quote not found" }, 404);

  try {
    const tip = attachTxToTip({
      id: body.spendId,
      txHash: body.txHash,
      fromAddress: body.fromAddress,
    });
    return c.json({
      ok: true,
      spendId: tip.id,
      name: tip.name,
      text: tip.text,
      tipOnly: !tip.text,
      paymentStatus: "not_verified",
      chargedUsdMicros: 0,
      chargedUsd: formatUsdMicros(0),
      delivery: "host_pull",
      pendingReason: "waiting for host desk to verify on PulseChain",
      rating: null,
      tags: [],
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
});

const heartbeatSchema = z.object({
  treasury: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  treasuryReady: z.boolean(),
  chainId: z.number().int().positive(),
  oracle: z.string().min(1).max(64),
  quoteTtlSec: z.number().int().min(60).max(3600).optional(),
  assets: z
    .array(
      z.object({
        address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
        symbol: z.string().min(1).max(32),
        decimals: z.number().int().min(0).max(36),
        native: z.boolean(),
        usdPerToken: z.number().nullable(),
        priceSource: z.string().max(64),
        priceAsOf: z.number().nullable(),
      }),
    )
    .max(32),
});

app.post("/v1/host/heartbeat", requireHostToken, async (c) => {
  try {
    const body = heartbeatSchema.parse(await c.req.json());
    const host = saveHeartbeat(body);
    return c.json({
      ok: true,
      updatedAt: host.updatedAt,
      treasuryReady: host.treasuryReady,
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "heartbeat failed" },
      400,
    );
  }
});

app.get("/v1/host/pending", requireHostToken, (c) => {
  purgeExpiredQuotes();
  const limit = Number(c.req.query("limit") || 50);
  const items = listReadyTips(limit).map((t) => ({
    relayTipId: t.id,
    spendId: t.id,
    fromAddress: t.fromAddress,
    name: t.name,
    text: t.text,
    tipUsdMicros: t.tipUsdMicros,
    expectedAsset: t.expectedAsset,
    expectedAmountRaw: t.expectedAmountRaw,
    quotedAt: t.quotedAt,
    quoteExpiresAt: t.quoteExpiresAt,
    txHash: t.txHash,
    symbol: t.symbol,
    decimals: t.decimals,
    priceUsdPerToken: t.priceUsdPerToken,
    priceSource: t.priceSource,
    createdAt: t.createdAt,
  }));
  return c.json({ ok: true, items });
});

const ackSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
});

app.post("/v1/host/ack", requireHostToken, async (c) => {
  try {
    const body = ackSchema.parse(await c.req.json());
    const acked = ackTips(body.ids);
    return c.json({ ok: true, acked });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "ack failed" },
      400,
    );
  }
});
