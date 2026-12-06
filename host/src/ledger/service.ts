import { and, desc, eq, isNotNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { open, seal } from "../crypto/chatSeal.js";
import { db } from "../db/index.js";
import { deposits, spends } from "../db/schema.js";
import { countOrphanSpends, countUnauthSince } from "../unauth/service.js";

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function normalizeAddress(address: string): string {
  return address.toLowerCase();
}

export function getPayeeOverview(limit = 20) {
  const allDeposits = db.select().from(deposits).all();
  const allSpends = db.select().from(spends).all();
  const activeSpends = allSpends.filter((s) => !s.archivedAt);
  const grossCreditedUsdMicros = allDeposits.reduce((s, d) => s + d.creditUsdMicros, 0);
  /** Only verified spends count toward liability — pending/not_verified must not. */
  const grossSpentUsdMicros = allSpends
    .filter((s) => s.paymentStatus === "verified")
    .reduce((s, d) => s + d.amountUsdMicros, 0);
  /** Tips credited on chain but not yet attached to a verified line. */
  const liabilityUsdMicros = Math.max(0, grossCreditedUsdMicros - grossSpentUsdMicros);

  /** Unique wallets that have sent a line / tip — not display names. */
  const callerWallets = new Set(allSpends.map((s) => s.address.toLowerCase()));
  const depositorWallets = new Set(allDeposits.map((d) => d.fromAddress.toLowerCase()));

  const recentDeposits = [...allDeposits]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
  const recentSpends = [...activeSpends]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
  const pendingInboxCount = activeSpends.filter(
    (s) => s.paymentStatus === "not_verified",
  ).length;

  return {
    liabilityUsdMicros,
    accountCount: depositorWallets.size,
    /** Distinct payer wallets (address), not names. */
    callerCount: callerWallets.size,
    depositCount: allDeposits.length,
    spendCount: allSpends.length,
    /** Unarchived inbox lines waiting. */
    inboxCount: activeSpends.length,
    /** Unarchived message-first lines still awaiting payment. */
    pendingInboxCount,
    grossCreditedUsdMicros,
    grossSpentUsdMicros,
    unauthCount24h: countUnauthSince(nowSec() - 86_400),
    orphanSpendCount: countOrphanSpends(),
    recentDeposits,
    recentSpends,
  };
}

/** Top callers by amount spent on lines (USD micros). */
export function getLeaderboard(
  limit = 25,
  range: "all" | "today" = "all",
) {
  let allSpends = db.select().from(spends).all();
  if (range === "today") {
    const start = startOfLocalDaySec();
    allSpends = allSpends.filter((s) => s.createdAt >= start);
  }

  const byAddress = new Map<
    string,
    {
      address: string;
      name: string;
      spentUsdMicros: number;
      lines: number;
      lastAt: number;
    }
  >();

  for (const s of allSpends) {
    const key = s.address.toLowerCase();
    const prev = byAddress.get(key);
    const spokenName = open(s.name).trim();
    const name = spokenName || prev?.name || "Caller";

    if (!prev) {
      byAddress.set(key, {
        address: key,
        name,
        spentUsdMicros: s.amountUsdMicros,
        lines: 1,
        lastAt: s.createdAt,
      });
    } else {
      prev.spentUsdMicros += s.amountUsdMicros;
      prev.lines += 1;
      if (s.createdAt > prev.lastAt) {
        prev.lastAt = s.createdAt;
        if (spokenName) prev.name = spokenName;
      }
    }
  }

  return [...byAddress.values()]
    .map((r) => ({
      address: r.address,
      name: r.name,
      spentUsdMicros: r.spentUsdMicros,
      lines: r.lines,
      lastAt: r.lastAt,
    }))
    .sort((a, b) => b.spentUsdMicros - a.spentUsdMicros || b.lines - a.lines)
    .slice(0, limit);
}

function startOfLocalDaySec(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

export type CallerAka = {
  name: string;
  count: number;
  lastAt: number;
};

/** Wallet-keyed customer profile — tracks every display name (AKA) used. */
export function getCallerProfile(address: string): {
  address: string;
  name: string;
  akas: CallerAka[];
  lines: number;
  spentUsdMicros: number;
  firstAt: number | null;
  lastAt: number | null;
} | null {
  const key = normalizeAddress(address);
  if (!/^0x[a-f0-9]{40}$/.test(key)) return null;

  const rows = db.select().from(spends).where(eq(spends.address, key)).all();
  if (!rows.length) {
    return {
      address: key,
      name: "Caller",
      akas: [],
      lines: 0,
      spentUsdMicros: 0,
      firstAt: null,
      lastAt: null,
    };
  }

  const byName = new Map<string, CallerAka>();
  let spentUsdMicros = 0;
  let firstAt = rows[0].createdAt;
  let lastAt = rows[0].createdAt;
  let latestName = "Caller";
  let latestNameAt = 0;

  for (const s of rows) {
    spentUsdMicros += s.amountUsdMicros;
    if (s.createdAt < firstAt) firstAt = s.createdAt;
    if (s.createdAt > lastAt) lastAt = s.createdAt;

    const spoken = open(s.name).trim();
    const raw = spoken || "Caller";
    const mapKey = raw.toLowerCase();
    const prev = byName.get(mapKey);
    if (prev) {
      prev.count += 1;
      if (s.createdAt >= prev.lastAt) {
        prev.lastAt = s.createdAt;
        prev.name = raw;
      }
    } else {
      byName.set(mapKey, { name: raw, count: 1, lastAt: s.createdAt });
    }
    if (s.createdAt >= latestNameAt && spoken) {
      latestNameAt = s.createdAt;
      latestName = raw;
    }
  }

  const akas = [...byName.values()].sort(
    (a, b) => b.count - a.count || b.lastAt - a.lastAt,
  );
  if (!latestNameAt && akas.length) latestName = akas[0].name;

  return {
    address: key,
    name: latestName,
    akas,
    lines: rows.length,
    spentUsdMicros,
    firstAt,
    lastAt,
  };
}


export type CreditDepositInput = {
  txHash: `0x${string}`;
  logIndex?: number;
  fromAddress: `0x${string}`;
  asset: `0x${string}`;
  amountRaw: bigint;
  creditUsdMicros: number;
  priceUsdPerToken: string;
};

export function getDepositByTxHash(txHash: string) {
  return db.select().from(deposits).where(eq(deposits.txHash, txHash.toLowerCase())).get();
}

/** Idempotent tip credit. Returns credited micros (0 if duplicate). */
export function creditDeposit(input: CreditDepositInput): {
  credited: boolean;
  creditUsdMicros: number;
} {
  const addr = normalizeAddress(input.fromAddress);
  const logIndex = input.logIndex ?? 0;
  const t = nowSec();

  return db.transaction(() => {
    const dup = db
      .select()
      .from(deposits)
      .where(eq(deposits.txHash, input.txHash.toLowerCase()))
      .all()
      .find((d) => d.logIndex === logIndex);
    if (dup) {
      return { credited: false, creditUsdMicros: 0 };
    }

    db.insert(deposits)
      .values({
        id: randomUUID(),
        txHash: input.txHash.toLowerCase(),
        logIndex,
        fromAddress: addr,
        asset: input.asset.toLowerCase(),
        amountRaw: input.amountRaw.toString(),
        creditUsdMicros: input.creditUsdMicros,
        priceUsdPerToken: input.priceUsdPerToken,
        createdAt: t,
      })
      .run();

    return { credited: true, creditUsdMicros: input.creditUsdMicros };
  });
}

export function findSpendByTxHash(txHash: string) {
  const hash = txHash.toLowerCase();
  return (
    db.select().from(spends).where(eq(spends.txHash, hash)).get() ??
    db.select().from(spends).where(eq(spends.nonce, `tx:${hash}`)).get()
  );
}

/** Shape used by promotePendingSpend / watcher reconciliation. */
export type PendingSpendRow = {
  id: string;
  address: string;
  txHash: string | null;
  name: string | null;
  text: string | null;
  expectedAsset: string | null;
  expectedAmountRaw: string | null;
  quotedAt: number | null;
  quoteExpiresAt: number | null;
  paymentStatus: string;
};

/** Inbox lines waiting for on-chain payment confirmation (message-first). */
export function listPendingSpends(limit = 100): PendingSpendRow[] {
  return db
    .select()
    .from(spends)
    .where(
      and(eq(spends.paymentStatus, "not_verified"), isNotNull(spends.txHash)),
    )
    .orderBy(spends.createdAt)
    .limit(limit)
    .all()
    .filter((s) => Boolean(s.txHash && /^0x[a-f0-9]{64}$/i.test(s.txHash)));
}

export function getSpendById(id: string) {
  return db.select().from(spends).where(eq(spends.id, id)).get();
}

/**
 * Create a message row with a frozen server payment quote (no tx yet).
 * nonce = quote:<id> until /v1/line attaches the tip hash.
 */
export function createQuotedSpend(input: {
  fromAddress: string;
  name: string;
  text: string;
  textSha256: string;
  expectedAsset: string;
  expectedAmountRaw: string;
  quotedAt: number;
  quoteExpiresAt?: number | null;
}): { spendId: string } {
  const addr = normalizeAddress(input.fromAddress);
  const text = String(input.text ?? "").trim();
  const name = String(input.name ?? "").trim() || "Caller";
  const expectedAsset = input.expectedAsset.toLowerCase();
  const expectedAmountRaw = String(input.expectedAmountRaw);
  if (!expectedAsset || !/^[0-9]+$/.test(expectedAmountRaw)) {
    throw new Error("invalid payment quote");
  }
  if (BigInt(expectedAmountRaw) <= 0n) {
    throw new Error("invalid payment quote");
  }

  const t = nowSec();
  const spendId = randomUUID();
  const nonce = `quote:${spendId}`;
  db.insert(spends)
    .values({
      id: spendId,
      address: addr,
      nonce,
      amountUsdMicros: 0,
      textSha256: input.textSha256,
      text: text ? seal(text) : "",
      name: seal(name),
      voice: "default",
      chars: text.length,
      audioPath: null,
      contentType: null,
      paymentStatus: "not_verified",
      txHash: null,
      expectedAsset,
      expectedAmountRaw,
      quotedAt: input.quotedAt,
      quoteExpiresAt: input.quoteExpiresAt ?? null,
      verifiedAt: null,
      createdAt: t,
    })
    .run();
  return { spendId };
}

/**
 * Bind an on-chain tip hash to an existing quoted message (same row).
 * Does not rewrite the frozen quote.
 */
export function attachTxToSpend(input: {
  spendId: string;
  txHash: string;
  fromAddress: string;
}): { spendId: string; alreadyVerified: boolean } {
  const hash = input.txHash.toLowerCase();
  if (!/^0x[a-f0-9]{64}$/.test(hash)) {
    throw new Error("invalid tx hash");
  }
  const addr = normalizeAddress(input.fromAddress);
  const row = db.select().from(spends).where(eq(spends.id, input.spendId)).get();
  if (!row) throw new Error("quote not found");
  if (row.address.toLowerCase() !== addr) {
    throw new Error("wallet does not match payment");
  }
  if (row.paymentStatus === "verified") {
    return { spendId: row.id, alreadyVerified: true };
  }
  if (
    !row.expectedAsset ||
    !row.expectedAmountRaw ||
    row.quotedAt == null
  ) {
    throw new Error("missing payment quote");
  }

  const byTx = findSpendByTxHash(hash);
  if (byTx && byTx.id !== row.id) {
    throw new Error("tx already linked to another message");
  }

  if (row.txHash && row.txHash.toLowerCase() !== hash) {
    throw new Error("message already linked to a different tx");
  }

  const nonce = `tx:${hash}`;
  db.update(spends)
    .set({
      txHash: hash,
      nonce,
    })
    .where(eq(spends.id, row.id))
    .run();

  return { spendId: row.id, alreadyVerified: false };
}

/**
 * Message-first: create or refresh one inbox row before payment verification.
 * Always sets payment_status='not_verified' on insert; never creates a second card for the same tx.
 * When a server quote already exists on the row, expected_* / quoted_at stay frozen.
 */
export function upsertPendingSpend(input: {
  txHash: string;
  fromAddress: string;
  text: string;
  name: string;
  textSha256: string;
  expectedAsset?: string | null;
  expectedAmountRaw?: string | null;
  quotedAt?: number | null;
  quoteExpiresAt?: number | null;
}): {
  spendId: string;
  alreadyVerified: boolean;
  created: boolean;
  chargedUsdMicros: number;
} {
  const hash = input.txHash.toLowerCase();
  const addr = normalizeAddress(input.fromAddress);
  const nonce = `tx:${hash}`;
  const text = String(input.text ?? "").trim();
  const name = String(input.name ?? "").trim() || "Caller";
  const incomingAsset = input.expectedAsset
    ? input.expectedAsset.toLowerCase()
    : null;
  const incomingAmount = input.expectedAmountRaw
    ? String(input.expectedAmountRaw)
    : null;

  const existing = findSpendByTxHash(hash);
  if (existing) {
    if (existing.address.toLowerCase() !== addr) {
      throw new Error("wallet does not match payment");
    }
    if (existing.paymentStatus === "verified") {
      return {
        spendId: existing.id,
        alreadyVerified: true,
        created: false,
        chargedUsdMicros: existing.amountUsdMicros,
      };
    }
    const hasQuote =
      Boolean(existing.expectedAsset) &&
      Boolean(existing.expectedAmountRaw) &&
      existing.quotedAt != null;
    db.update(spends)
      .set({
        textSha256: input.textSha256,
        text: text ? seal(text) : "",
        name: seal(name),
        chars: text.length,
        txHash: hash,
        nonce,
        // Freeze existing server quote; only fill quote fields if missing.
        expectedAsset: hasQuote
          ? existing.expectedAsset
          : (incomingAsset ?? existing.expectedAsset),
        expectedAmountRaw: hasQuote
          ? existing.expectedAmountRaw
          : (incomingAmount ?? existing.expectedAmountRaw),
        quotedAt: hasQuote
          ? existing.quotedAt
          : (input.quotedAt ?? existing.quotedAt),
        quoteExpiresAt: hasQuote
          ? existing.quoteExpiresAt
          : (input.quoteExpiresAt ?? existing.quoteExpiresAt),
        paymentStatus: "not_verified",
      })
      .where(eq(spends.id, existing.id))
      .run();
    return {
      spendId: existing.id,
      alreadyVerified: false,
      created: false,
      chargedUsdMicros: 0,
    };
  }

  const t = nowSec();
  const spendId = randomUUID();
  const quotedAt =
    incomingAsset && incomingAmount
      ? (input.quotedAt ?? t)
      : (input.quotedAt ?? null);
  try {
    db.insert(spends)
      .values({
        id: spendId,
        address: addr,
        nonce,
        amountUsdMicros: 0,
        textSha256: input.textSha256,
        text: text ? seal(text) : "",
        name: seal(name),
        voice: "default",
        chars: text.length,
        audioPath: null,
        contentType: null,
        paymentStatus: "not_verified",
        txHash: hash,
        expectedAsset: incomingAsset,
        expectedAmountRaw: incomingAmount,
        quotedAt,
        quoteExpiresAt: input.quoteExpiresAt ?? null,
        verifiedAt: null,
        createdAt: t,
      })
      .run();
  } catch {
    const raced = findSpendByTxHash(hash);
    if (raced) {
      if (raced.address.toLowerCase() !== addr) {
        throw new Error("wallet does not match payment");
      }
      return {
        spendId: raced.id,
        alreadyVerified: raced.paymentStatus === "verified",
        created: false,
        chargedUsdMicros: raced.amountUsdMicros,
      };
    }
    throw new Error("could not attach line");
  }

  return {
    spendId,
    alreadyVerified: false,
    created: true,
    chargedUsdMicros: 0,
  };
}

/** Promote an existing inbox row after on-chain + commit checks pass. */
export function markSpendVerified(input: {
  spendId: string;
  amountUsdMicros: number;
  expectedAsset?: string | null;
  expectedAmountRaw?: string | null;
}): { spendId: string; chargedUsdMicros: number; already: boolean } {
  const row = db.select().from(spends).where(eq(spends.id, input.spendId)).get();
  if (!row) throw new Error("could not attach line");
  if (row.paymentStatus === "verified" && row.amountUsdMicros > 0) {
    return {
      spendId: row.id,
      chargedUsdMicros: row.amountUsdMicros,
      already: true,
    };
  }
  if (input.amountUsdMicros <= 0) throw new Error("payment too small");

  const patch: {
    paymentStatus: string;
    verifiedAt: number;
    amountUsdMicros: number;
    expectedAsset?: string;
    expectedAmountRaw?: string;
  } = {
    paymentStatus: "verified",
    verifiedAt: nowSec(),
    amountUsdMicros: input.amountUsdMicros,
  };
  if (input.expectedAsset) patch.expectedAsset = input.expectedAsset.toLowerCase();
  if (input.expectedAmountRaw) patch.expectedAmountRaw = String(input.expectedAmountRaw);

  db.update(spends).set(patch).where(eq(spends.id, input.spendId)).run();
  return {
    spendId: input.spendId,
    chargedUsdMicros: input.amountUsdMicros,
    already: false,
  };
}

/** One on-chain tip → one inbox line. No extra signature. (legacy payment-gated path) */
export function attachLineToDeposit(input: {
  txHash: string;
  fromAddress: string;
  text: string;
  name: string;
  textSha256: string;
}): { spendId: string; chargedUsdMicros: number; already: boolean } {
  const hash = input.txHash.toLowerCase();
  const addr = normalizeAddress(input.fromAddress);
  const dep = db.select().from(deposits).where(eq(deposits.txHash, hash)).get();
  if (!dep) throw new Error("payment not found");
  if (dep.fromAddress.toLowerCase() !== addr) {
    throw new Error("wallet does not match payment");
  }
  const amount = dep.creditUsdMicros;
  if (amount <= 0) throw new Error("payment too small");

  const pending = upsertPendingSpend({
    ...input,
    expectedAsset: dep.asset,
    expectedAmountRaw: dep.amountRaw,
  });
  if (pending.alreadyVerified) {
    return {
      spendId: pending.spendId,
      chargedUsdMicros: pending.chargedUsdMicros,
      already: true,
    };
  }
  return markSpendVerified({
    spendId: pending.spendId,
    amountUsdMicros: amount,
    expectedAsset: dep.asset,
    expectedAmountRaw: dep.amountRaw,
  });
}

export function getMessage(id: string) {
  return db.select().from(spends).where(eq(spends.id, id)).get();
}

export function archiveSpend(id: string): boolean {
  const row = db.select().from(spends).where(eq(spends.id, id)).get();
  if (!row) return false;
  if (row.archivedAt) return true;
  db.update(spends)
    .set({ archivedAt: nowSec() })
    .where(eq(spends.id, id))
    .run();
  return true;
}

/** Host-archived lines, newest archive first. */
export function listArchivedSpends() {
  return db
    .select()
    .from(spends)
    .where(isNotNull(spends.archivedAt))
    .orderBy(desc(spends.archivedAt))
    .all();
}
