import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { env } from "./config.js";

export type HeartbeatAsset = {
  address: string;
  symbol: string;
  decimals: number;
  native: boolean;
  usdPerToken: number | null;
  priceSource: string;
  priceAsOf: number | null;
};

export type HostState = {
  treasury: string;
  treasuryReady: boolean;
  chainId: number;
  oracle: string;
  assetsJson: string;
  quoteTtlSec: number;
  updatedAt: number;
};

export type RelayTip = {
  id: string;
  fromAddress: string;
  name: string;
  text: string;
  tipUsdMicros: number;
  expectedAsset: string;
  expectedAmountRaw: string;
  quotedAt: number;
  quoteExpiresAt: number;
  symbol: string;
  decimals: number;
  priceUsdPerToken: number;
  priceSource: string;
  txHash: string | null;
  status: "quoted" | "ready" | "acked";
  createdAt: number;
  updatedAt: number;
};

const dbPath = resolve(process.cwd(), env.DATABASE_PATH);
mkdirSync(dirname(dbPath), { recursive: true });
const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

sqlite.exec(`
CREATE TABLE IF NOT EXISTS host_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  treasury TEXT NOT NULL DEFAULT '',
  treasury_ready INTEGER NOT NULL DEFAULT 0,
  chain_id INTEGER NOT NULL DEFAULT 369,
  oracle TEXT NOT NULL DEFAULT 'unavailable',
  assets_json TEXT NOT NULL DEFAULT '[]',
  quote_ttl_sec INTEGER NOT NULL DEFAULT 300,
  updated_at INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO host_state (id) VALUES (1);

CREATE TABLE IF NOT EXISTS tips (
  id TEXT PRIMARY KEY,
  from_address TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  tip_usd_micros INTEGER NOT NULL,
  expected_asset TEXT NOT NULL,
  expected_amount_raw TEXT NOT NULL,
  quoted_at INTEGER NOT NULL,
  quote_expires_at INTEGER NOT NULL,
  symbol TEXT NOT NULL,
  decimals INTEGER NOT NULL,
  price_usd_per_token REAL NOT NULL,
  price_source TEXT NOT NULL,
  tx_hash TEXT,
  status TEXT NOT NULL DEFAULT 'quoted',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS tips_tx_hash_uq
  ON tips(tx_hash) WHERE tx_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS tips_status_idx ON tips(status, created_at);
`);

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function getHostState(): HostState {
  const row = sqlite
    .prepare(
      `SELECT treasury, treasury_ready AS treasuryReady, chain_id AS chainId,
              oracle, assets_json AS assetsJson, quote_ttl_sec AS quoteTtlSec,
              updated_at AS updatedAt
       FROM host_state WHERE id = 1`,
    )
    .get() as {
    treasury: string;
    treasuryReady: number;
    chainId: number;
    oracle: string;
    assetsJson: string;
    quoteTtlSec: number;
    updatedAt: number;
  };
  return {
    treasury: row.treasury,
    treasuryReady: Boolean(row.treasuryReady),
    chainId: row.chainId,
    oracle: row.oracle,
    assetsJson: row.assetsJson,
    quoteTtlSec: row.quoteTtlSec,
    updatedAt: row.updatedAt,
  };
}

export function saveHeartbeat(input: {
  treasury: string;
  treasuryReady: boolean;
  chainId: number;
  oracle: string;
  assets: HeartbeatAsset[];
  quoteTtlSec?: number;
}): HostState {
  const t = nowSec();
  const ttl = Math.max(60, Math.min(3600, input.quoteTtlSec ?? 300));
  sqlite
    .prepare(
      `UPDATE host_state SET
         treasury = @treasury,
         treasury_ready = @treasuryReady,
         chain_id = @chainId,
         oracle = @oracle,
         assets_json = @assetsJson,
         quote_ttl_sec = @quoteTtlSec,
         updated_at = @updatedAt
       WHERE id = 1`,
    )
    .run({
      treasury: input.treasury.toLowerCase(),
      treasuryReady: input.treasuryReady ? 1 : 0,
      chainId: input.chainId,
      oracle: input.oracle,
      assetsJson: JSON.stringify(input.assets),
      quoteTtlSec: ttl,
      updatedAt: t,
    });
  return getHostState();
}

function mapTip(row: Record<string, unknown>): RelayTip {
  return {
    id: String(row.id),
    fromAddress: String(row.from_address ?? row.fromAddress),
    name: String(row.name),
    text: String(row.text ?? ""),
    tipUsdMicros: Number(row.tip_usd_micros ?? row.tipUsdMicros),
    expectedAsset: String(row.expected_asset ?? row.expectedAsset),
    expectedAmountRaw: String(row.expected_amount_raw ?? row.expectedAmountRaw),
    quotedAt: Number(row.quoted_at ?? row.quotedAt),
    quoteExpiresAt: Number(row.quote_expires_at ?? row.quoteExpiresAt),
    symbol: String(row.symbol),
    decimals: Number(row.decimals),
    priceUsdPerToken: Number(row.price_usd_per_token ?? row.priceUsdPerToken),
    priceSource: String(row.price_source ?? row.priceSource),
    txHash: (row.tx_hash ?? row.txHash) ? String(row.tx_hash ?? row.txHash) : null,
    status: String(row.status) as RelayTip["status"],
    createdAt: Number(row.created_at ?? row.createdAt),
    updatedAt: Number(row.updated_at ?? row.updatedAt),
  };
}

export function insertQuotedTip(input: {
  id: string;
  fromAddress: string;
  name: string;
  text: string;
  tipUsdMicros: number;
  expectedAsset: string;
  expectedAmountRaw: string;
  quotedAt: number;
  quoteExpiresAt: number;
  symbol: string;
  decimals: number;
  priceUsdPerToken: number;
  priceSource: string;
}): RelayTip {
  const t = nowSec();
  sqlite
    .prepare(
      `INSERT INTO tips (
         id, from_address, name, text, tip_usd_micros,
         expected_asset, expected_amount_raw, quoted_at, quote_expires_at,
         symbol, decimals, price_usd_per_token, price_source,
         tx_hash, status, created_at, updated_at
       ) VALUES (
         @id, @fromAddress, @name, @text, @tipUsdMicros,
         @expectedAsset, @expectedAmountRaw, @quotedAt, @quoteExpiresAt,
         @symbol, @decimals, @priceUsdPerToken, @priceSource,
         NULL, 'quoted', @createdAt, @updatedAt
       )`,
    )
    .run({
      id: input.id,
      fromAddress: input.fromAddress.toLowerCase(),
      name: input.name,
      text: input.text,
      tipUsdMicros: input.tipUsdMicros,
      expectedAsset: input.expectedAsset.toLowerCase(),
      expectedAmountRaw: input.expectedAmountRaw,
      quotedAt: input.quotedAt,
      quoteExpiresAt: input.quoteExpiresAt,
      symbol: input.symbol,
      decimals: input.decimals,
      priceUsdPerToken: input.priceUsdPerToken,
      priceSource: input.priceSource,
      createdAt: t,
      updatedAt: t,
    });
  return getTipById(input.id)!;
}

export function getTipById(id: string): RelayTip | undefined {
  const row = sqlite.prepare(`SELECT * FROM tips WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapTip(row) : undefined;
}

export function getTipByTxHash(txHash: string): RelayTip | undefined {
  const row = sqlite
    .prepare(`SELECT * FROM tips WHERE tx_hash = ?`)
    .get(txHash.toLowerCase()) as Record<string, unknown> | undefined;
  return row ? mapTip(row) : undefined;
}

/** Drop unpaid quotes past TTL (and any already-expired leftovers). */
export function purgeExpiredQuotes(now = nowSec()): number {
  const res = sqlite
    .prepare(
      `DELETE FROM tips
       WHERE status = 'quoted'
         AND tx_hash IS NULL
         AND quote_expires_at < ?`,
    )
    .run(now);
  return Number(res.changes || 0);
}

export function attachTxToTip(input: {
  id: string;
  txHash: string;
  fromAddress: string;
}): RelayTip {
  purgeExpiredQuotes();
  const tip = getTipById(input.id);
  if (!tip) throw new Error("quote not found");
  if (tip.status !== "quoted" && tip.status !== "ready") {
    throw new Error("quote not found");
  }
  if (tip.status === "quoted" && tip.quoteExpiresAt < nowSec()) {
    purgeExpiredQuotes();
    throw new Error("quote expired — request a new tip");
  }
  if (tip.fromAddress !== input.fromAddress.toLowerCase()) {
    throw new Error("wallet does not match payment");
  }
  const hash = input.txHash.toLowerCase();
  if (!/^0x[a-f0-9]{64}$/.test(hash)) throw new Error("invalid tx hash");

  const byTx = getTipByTxHash(hash);
  if (byTx && byTx.id !== tip.id) {
    throw new Error("tx already linked to another message");
  }
  if (tip.txHash && tip.txHash !== hash) {
    throw new Error("message already linked to a different tx");
  }

  const t = nowSec();
  sqlite
    .prepare(
      `UPDATE tips SET tx_hash = @txHash, status = 'ready', updated_at = @updatedAt
       WHERE id = @id`,
    )
    .run({ id: tip.id, txHash: hash, updatedAt: t });
  return getTipById(tip.id)!;
}

export function listReadyTips(limit = 50): RelayTip[] {
  const rows = sqlite
    .prepare(
      `SELECT * FROM tips
       WHERE status = 'ready' AND tx_hash IS NOT NULL
       ORDER BY created_at ASC
       LIMIT ?`,
    )
    .all(Math.max(1, Math.min(200, limit))) as Record<string, unknown>[];
  return rows.map(mapTip);
}

export function ackTips(ids: string[]): number {
  if (!ids.length) return 0;
  const t = nowSec();
  const stmt = sqlite.prepare(
    `UPDATE tips SET status = 'acked', updated_at = @updatedAt
     WHERE id = @id AND status = 'ready'`,
  );
  let n = 0;
  const tx = sqlite.transaction((list: string[]) => {
    for (const id of list) {
      const res = stmt.run({ id, updatedAt: t });
      n += Number(res.changes || 0);
    }
  });
  tx(ids);
  return n;
}
