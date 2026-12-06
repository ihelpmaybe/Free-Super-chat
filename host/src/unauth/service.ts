import { desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../db/index.js";
import { deposits, spends, unauthAttempts } from "../db/schema.js";

export type UnauthReason =
  | "no_payment"
  | "wallet_mismatch"
  | "commit_mismatch"
  | "too_small"
  | "attach_failed"
  | "rejected";

const KEEP = 500;
const TEXT_CAP = 280;

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function clip(s: string, max: number): string {
  const t = String(s ?? "").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

export function reasonFromLineError(message: string): UnauthReason {
  if (message === "payment not found") return "no_payment";
  if (message === "wallet does not match payment") return "wallet_mismatch";
  if (message === "line does not match payment") return "commit_mismatch";
  if (message === "payment too small") return "too_small";
  if (message === "could not attach line") return "attach_failed";
  return "rejected";
}

/** Only real cheats — not “watch hasn’t caught up yet”. */
export function shouldRecordUnauth(message: string): boolean {
  const reason = reasonFromLineError(message);
  return (
    reason === "no_payment" ||
    reason === "wallet_mismatch" ||
    reason === "commit_mismatch"
  );
}

export function recordUnauthAttempt(input: {
  reason: UnauthReason;
  fromAddress?: string;
  txHash?: string;
  name?: string;
  text?: string;
  ip?: string;
}): void {
  const t = nowSec();
  db.insert(unauthAttempts)
    .values({
      id: randomUUID(),
      reason: input.reason,
      fromAddress: input.fromAddress ? input.fromAddress.toLowerCase() : null,
      txHash: input.txHash ? input.txHash.toLowerCase() : null,
      name: clip(input.name || "", 64),
      text: clip(input.text || "", TEXT_CAP),
      ip: clip(input.ip || "", 64) || null,
      createdAt: t,
    })
    .run();

  const ids = db
    .select({ id: unauthAttempts.id })
    .from(unauthAttempts)
    .orderBy(desc(unauthAttempts.createdAt))
    .all();
  for (const row of ids.slice(KEEP)) {
    db.delete(unauthAttempts).where(eq(unauthAttempts.id, row.id)).run();
  }
}

export function countUnauthSince(sinceSec: number): number {
  const row = db
    .select({ n: sql<number>`count(*)` })
    .from(unauthAttempts)
    .where(sql`${unauthAttempts.createdAt} >= ${sinceSec}`)
    .get();
  return Number(row?.n ?? 0);
}

export function listUnauthAttempts(limit = 50) {
  return db
    .select()
    .from(unauthAttempts)
    .orderBy(desc(unauthAttempts.createdAt))
    .limit(limit)
    .all();
}

export function clearUnauthAttempts(): number {
  const row = db.select({ n: sql<number>`count(*)` }).from(unauthAttempts).get();
  db.delete(unauthAttempts).where(sql`1=1`).run();
  return Number(row?.n ?? 0);
}

/** Inbox lines whose tx nonce has no matching deposit. */
export function countOrphanSpends(): number {
  const depHashes = new Set(
    db
      .select({ txHash: deposits.txHash })
      .from(deposits)
      .all()
      .map((d) => d.txHash.toLowerCase()),
  );
  let n = 0;
  for (const s of db.select({ nonce: spends.nonce }).from(spends).all()) {
    const m = /^tx:(0x[a-f0-9]{64})$/i.exec(s.nonce);
    if (!m) continue;
    if (!depHashes.has(m[1].toLowerCase())) n += 1;
  }
  return n;
}
