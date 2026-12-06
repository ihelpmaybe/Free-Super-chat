import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Credited onchain tips (idempotent on tx_hash + log_index). */
export const deposits = sqliteTable(
  "deposits",
  {
    id: text("id").primaryKey(),
    txHash: text("tx_hash").notNull(),
    logIndex: integer("log_index").notNull().default(0),
    fromAddress: text("from_address").notNull(),
    asset: text("asset").notNull(),
    amountRaw: text("amount_raw").notNull(),
    creditUsdMicros: integer("credit_usd_micros").notNull(),
    priceUsdPerToken: text("price_usd_per_token").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("deposits_tx_log").on(t.txHash, t.logIndex)],
);

/** Inbox line for one tip tx. nonce = tx:<hash> (one line per payment). */
export const spends = sqliteTable("spends", {
  id: text("id").primaryKey(),
  address: text("address").notNull(),
  nonce: text("nonce").notNull(),
  amountUsdMicros: integer("amount_usd_micros").notNull(),
  textSha256: text("text_sha256").notNull(),
  /** Sealed speech (c1. AES-GCM). Empty = tip only. */
  text: text("text"),
  /** Sealed caller display name. */
  name: text("name"),
  voice: text("voice").notNull().default("default"),
  chars: integer("chars").notNull(),
  /** Relative path under data/audio */
  audioPath: text("audio_path"),
  contentType: text("content_type"),
  /** Optional host 1–10 score */
  ratingScore: integer("rating_score"),
  ratingLabel: text("rating_label"),
  ratingReason: text("rating_reason"),
  ratingProvider: text("rating_provider"),
  /** Host archived — hidden from inbox */
  archivedAt: integer("archived_at"),
  /**
   * Payment verification lifecycle.
   * Default `verified` keeps the old payment-gated insert path correct until
   * message-first `/v1/line` starts writing `not_verified` explicitly.
   */
  paymentStatus: text("payment_status").notNull().default("verified"),
  /** On-chain tip tx; backfilled from nonce `tx:<hash>` when present. */
  txHash: text("tx_hash"),
  /** Expected tip asset (allowlisted address) — frozen server quote. */
  expectedAsset: text("expected_asset"),
  /** Expected tip amount in raw token/wei units — frozen server quote. */
  expectedAmountRaw: text("expected_amount_raw"),
  /** Unix sec when server froze the quote. */
  quotedAt: integer("quoted_at"),
  /** Optional unix sec after which a new quote should be requested. */
  quoteExpiresAt: integer("quote_expires_at"),
  /** When payment_status became verified (unix sec). */
  verifiedAt: integer("verified_at"),
  createdAt: integer("created_at").notNull(),
});

/** Legacy host-correction rows (AI taste teaching removed; table kept for old DBs). */
export const ratingExamples = sqliteTable("rating_examples", {
  id: text("id").primaryKey(),
  spendId: text("spend_id"),
  name: text("name"),
  text: text("text").notNull(),
  aiScore: integer("ai_score"),
  hostScore: integer("host_score").notNull(),
  createdAt: integer("created_at").notNull(),
});

/** Payee clicked Play on air — overlay consumes these (never auto on payer send). */
export const airPlays = sqliteTable("air_plays", {
  id: text("id").primaryKey(),
  spendId: text("spend_id").notNull(),
  createdAt: integer("created_at").notNull(),
  consumedAt: integer("consumed_at"),
});

/** Simple key/value settings (show desk toggles). */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

/** Host-defined tag vocabulary. */
export const tags = sqliteTable(
  "tags",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    color: text("color"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("tags_name").on(t.name)],
);

/** Tags applied to a spend/line (host or AI). */
export const spendTags = sqliteTable(
  "spend_tags",
  {
    id: text("id").primaryKey(),
    spendId: text("spend_id").notNull(),
    tagId: text("tag_id").notNull(),
    /** host | ai */
    source: text("source").notNull().default("host"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("spend_tags_spend_tag").on(t.spendId, t.tagId)],
);

/** Failed /v1/line — unpaid or mismatched chat attempts. */
export const unauthAttempts = sqliteTable("unauth_attempts", {
  id: text("id").primaryKey(),
  reason: text("reason").notNull(),
  fromAddress: text("from_address"),
  txHash: text("tx_hash"),
  name: text("name"),
  text: text("text"),
  ip: text("ip"),
  createdAt: integer("created_at").notNull(),
});

/** Host cleared a tag on a line — AI must not re-add it there. */
export const spendTagRejects = sqliteTable(
  "spend_tag_rejects",
  {
    id: text("id").primaryKey(),
    spendId: text("spend_id").notNull(),
    tagId: text("tag_id").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("spend_tag_rejects_spend_tag").on(t.spendId, t.tagId)],
);
