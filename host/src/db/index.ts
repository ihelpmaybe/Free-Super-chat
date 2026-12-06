import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { env } from "../config.js";
import * as schema from "./schema.js";

const dbPath = resolve(process.cwd(), env.DATABASE_PATH);
mkdirSync(dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });

sqlite.exec(`
CREATE TABLE IF NOT EXISTS deposits (
  id TEXT PRIMARY KEY,
  tx_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL DEFAULT 0,
  from_address TEXT NOT NULL COLLATE NOCASE,
  asset TEXT NOT NULL COLLATE NOCASE,
  amount_raw TEXT NOT NULL,
  credit_usd_micros INTEGER NOT NULL,
  price_usd_per_token TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (tx_hash, log_index)
);

CREATE TABLE IF NOT EXISTS spends (
  id TEXT PRIMARY KEY,
  address TEXT NOT NULL COLLATE NOCASE,
  nonce TEXT NOT NULL,
  amount_usd_micros INTEGER NOT NULL,
  text_sha256 TEXT NOT NULL,
  text TEXT,
  voice TEXT NOT NULL,
  chars INTEGER NOT NULL,
  audio_path TEXT,
  content_type TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (address, nonce)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rating_examples (
  id TEXT PRIMARY KEY,
  spend_id TEXT,
  name TEXT,
  text TEXT NOT NULL,
  ai_score INTEGER,
  host_score INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS air_plays (
  id TEXT PRIMARY KEY,
  spend_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  consumed_at INTEGER
);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE,
  color TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (name COLLATE NOCASE)
);

CREATE TABLE IF NOT EXISTS spend_tags (
  id TEXT PRIMARY KEY,
  spend_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'host',
  created_at INTEGER NOT NULL,
  UNIQUE (spend_id, tag_id)
);

CREATE TABLE IF NOT EXISTS spend_tag_rejects (
  id TEXT PRIMARY KEY,
  spend_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (spend_id, tag_id)
);

CREATE TABLE IF NOT EXISTS unauth_attempts (
  id TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  from_address TEXT,
  tx_hash TEXT,
  name TEXT,
  text TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
`);

function ensureColumn(table: string, column: string, ddl: string) {
  const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

ensureColumn("spends", "text", "text TEXT");
ensureColumn("spends", "name", "name TEXT");
ensureColumn("spends", "audio_path", "audio_path TEXT");
ensureColumn("spends", "content_type", "content_type TEXT");
ensureColumn("spends", "rating_score", "rating_score INTEGER");
ensureColumn("spends", "rating_label", "rating_label TEXT");
ensureColumn("spends", "rating_reason", "rating_reason TEXT");
ensureColumn("spends", "rating_provider", "rating_provider TEXT");
ensureColumn("spends", "archived_at", "archived_at INTEGER");
/** Message-first payment fields. DEFAULT verified = old payment-gated rows + inserts. */
ensureColumn(
  "spends",
  "payment_status",
  "payment_status TEXT NOT NULL DEFAULT 'verified'",
);
ensureColumn("spends", "tx_hash", "tx_hash TEXT");
ensureColumn("spends", "expected_asset", "expected_asset TEXT");
ensureColumn("spends", "expected_amount_raw", "expected_amount_raw TEXT");
ensureColumn("spends", "quoted_at", "quoted_at INTEGER");
ensureColumn("spends", "quote_expires_at", "quote_expires_at INTEGER");
ensureColumn("spends", "verified_at", "verified_at INTEGER");

/** Backfill verified legacy spends: tx_hash from nonce, verified_at from created_at. */
sqlite.exec(`
UPDATE spends
SET tx_hash = lower(substr(nonce, 4))
WHERE tx_hash IS NULL
  AND nonce GLOB 'tx:0x*'
  AND length(nonce) = 69;
`);
sqlite.exec(`
UPDATE spends
SET verified_at = created_at
WHERE payment_status = 'verified'
  AND verified_at IS NULL;
`);

/** One inbox line per tip tx when tx_hash is known (NULL allowed for legacy/non-tx). */
sqlite.exec(
  `CREATE UNIQUE INDEX IF NOT EXISTS spends_tx_hash ON spends(tx_hash)`,
);
export type Db = typeof db;
