import { and, eq, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { open } from "../crypto/chatSeal.js";
import { db } from "../db/index.js";
import { spendTagRejects, spendTags, spends, tags } from "../db/schema.js";

const SIM_THRESHOLD = 0.18;

const STOP = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "to",
  "of",
  "in",
  "on",
  "for",
  "is",
  "are",
  "i",
  "you",
  "we",
  "it",
  "this",
  "that",
  "with",
  "my",
  "me",
  "like",
]);

export type TagRow = {
  id: string;
  name: string;
  color: string | null;
  createdAt: number;
};

export type SpendTagRow = {
  id: string;
  name: string;
  color: string | null;
  source: "host" | "ai";
};

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s']/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 1 && !STOP.has(w)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  return inter / (a.size + b.size - inter);
}

function normalizeTagName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, 40);
}

function isHexColor(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  return null;
}

export function listTags(): TagRow[] {
  return db
    .select()
    .from(tags)
    .all()
    .map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      createdAt: t.createdAt,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function createTag(nameRaw: string, color?: string | null): TagRow {
  const name = normalizeTagName(nameRaw);
  if (!name) throw new Error("tag name required");
  const existing = db
    .select()
    .from(tags)
    .all()
    .find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      color: existing.color,
      createdAt: existing.createdAt,
    };
  }
  const id = randomUUID();
  const t = nowSec();
  const colorVal = isHexColor(color);
  db.insert(tags)
    .values({ id, name, color: colorVal, createdAt: t })
    .run();
  return { id, name, color: colorVal, createdAt: t };
}

export function deleteTag(tagId: string): boolean {
  const row = db.select().from(tags).where(eq(tags.id, tagId)).get();
  if (!row) return false;
  db.delete(spendTags).where(eq(spendTags.tagId, tagId)).run();
  db.delete(spendTagRejects).where(eq(spendTagRejects.tagId, tagId)).run();
  db.delete(tags).where(eq(tags.id, tagId)).run();
  return true;
}

export function getSpendTags(spendId: string): SpendTagRow[] {
  const rows = db
    .select({
      tagId: spendTags.tagId,
      source: spendTags.source,
      name: tags.name,
      color: tags.color,
    })
    .from(spendTags)
    .innerJoin(tags, eq(spendTags.tagId, tags.id))
    .where(eq(spendTags.spendId, spendId))
    .all();
  return rows
    .map((r) => ({
      id: r.tagId,
      name: r.name,
      color: r.color,
      source: (r.source === "ai" ? "ai" : "host") as "host" | "ai",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getSpendTagsMap(
  spendIds: string[],
): Map<string, SpendTagRow[]> {
  const map = new Map<string, SpendTagRow[]>();
  for (const id of spendIds) map.set(id, []);
  if (!spendIds.length) return map;

  const all = db
    .select({
      spendId: spendTags.spendId,
      tagId: spendTags.tagId,
      source: spendTags.source,
      name: tags.name,
      color: tags.color,
    })
    .from(spendTags)
    .innerJoin(tags, eq(spendTags.tagId, tags.id))
    .all();

  const want = new Set(spendIds);
  for (const r of all) {
    if (!want.has(r.spendId)) continue;
    const list = map.get(r.spendId) ?? [];
    list.push({
      id: r.tagId,
      name: r.name,
      color: r.color,
      source: r.source === "ai" ? "ai" : "host",
    });
    map.set(r.spendId, list);
  }
  for (const [id, list] of map) {
    list.sort((a, b) => a.name.localeCompare(b.name));
    map.set(id, list);
  }
  return map;
}

function isRejected(spendId: string, tagId: string): boolean {
  return Boolean(
    db
      .select()
      .from(spendTagRejects)
      .where(
        and(
          eq(spendTagRejects.spendId, spendId),
          eq(spendTagRejects.tagId, tagId),
        ),
      )
      .get(),
  );
}

function clearReject(spendId: string, tagId: string): void {
  db.delete(spendTagRejects)
    .where(
      and(
        eq(spendTagRejects.spendId, spendId),
        eq(spendTagRejects.tagId, tagId),
      ),
    )
    .run();
}

function addReject(spendId: string, tagId: string): void {
  if (isRejected(spendId, tagId)) return;
  db.insert(spendTagRejects)
    .values({
      id: randomUUID(),
      spendId,
      tagId,
      createdAt: nowSec(),
    })
    .run();
}

function applyTag(
  spendId: string,
  tagId: string,
  source: "host" | "ai",
): boolean {
  const tag = db.select().from(tags).where(eq(tags.id, tagId)).get();
  if (!tag) return false;
  const spend = db.select().from(spends).where(eq(spends.id, spendId)).get();
  if (!spend) return false;

  if (source === "ai" && isRejected(spendId, tagId)) return false;

  const existing = db
    .select()
    .from(spendTags)
    .where(and(eq(spendTags.spendId, spendId), eq(spendTags.tagId, tagId)))
    .get();

  if (existing) {
    if (source === "host" && existing.source !== "host") {
      db.update(spendTags)
        .set({ source: "host" })
        .where(eq(spendTags.id, existing.id))
        .run();
      clearReject(spendId, tagId);
      return true;
    }
    return false;
  }

  if (source === "host") clearReject(spendId, tagId);

  db.insert(spendTags)
    .values({
      id: randomUUID(),
      spendId,
      tagId,
      source,
      createdAt: nowSec(),
    })
    .run();
  return true;
}

function removeTag(spendId: string, tagId: string, asHost: boolean): boolean {
  const existing = db
    .select()
    .from(spendTags)
    .where(and(eq(spendTags.spendId, spendId), eq(spendTags.tagId, tagId)))
    .get();
  if (!existing) {
    if (asHost) addReject(spendId, tagId);
    return false;
  }
  db.delete(spendTags).where(eq(spendTags.id, existing.id)).run();
  if (asHost) addReject(spendId, tagId);
  return true;
}

/** Host toggle: add (host) or remove + reject AI re-add. */
export function toggleSpendTag(
  spendId: string,
  tagId: string,
): { tags: SpendTagRow[]; added: boolean } {
  const existing = db
    .select()
    .from(spendTags)
    .where(and(eq(spendTags.spendId, spendId), eq(spendTags.tagId, tagId)))
    .get();

  if (existing) {
    removeTag(spendId, tagId, true);
    return { tags: getSpendTags(spendId), added: false };
  }

  applyTag(spendId, tagId, "host");
  propagateTagFromSpend(spendId, tagId);
  return { tags: getSpendTags(spendId), added: true };
}

/** Host set exact tag set (adds missing as host, removes extras with reject). */
export function setSpendTagsHost(
  spendId: string,
  tagIds: string[],
): SpendTagRow[] {
  const spend = db.select().from(spends).where(eq(spends.id, spendId)).get();
  if (!spend) throw new Error("not found");

  const want = new Set(tagIds);
  const current = getSpendTags(spendId);
  for (const t of current) {
    if (!want.has(t.id)) removeTag(spendId, t.id, true);
  }
  for (const id of want) {
    const added = applyTag(spendId, id, "host");
    if (added || !current.some((t) => t.id === id && t.source === "host")) {
      propagateTagFromSpend(spendId, id);
    }
  }
  return getSpendTags(spendId);
}

function spendText(s: { name: string | null; text: string | null }): string {
  return `${open(s.name)} ${open(s.text)}`.trim();
}

/** After host tags a line, AI-tag similar unarchived spends. */
export function propagateTagFromSpend(spendId: string, tagId: string): number {
  const source = db.select().from(spends).where(eq(spends.id, spendId)).get();
  if (!source) return 0;
  const query = tokens(spendText(source));
  if (!query.size) return 0;

  let applied = 0;
  const others = db
    .select()
    .from(spends)
    .where(isNull(spends.archivedAt))
    .all()
    .filter((s) => s.id !== spendId);

  for (const s of others) {
    const sim = jaccard(query, tokens(spendText(s)));
    if (sim < SIM_THRESHOLD) continue;
    if (applyTag(s.id, tagId, "ai")) applied += 1;
  }
  return applied;
}

/**
 * Auto-tag a spend from host-tagged examples (on delivery).
 * For each vocabulary tag, if similar to any host-tagged line, apply AI tag.
 */
export function autoTagSpend(spendId: string): SpendTagRow[] {
  const target = db.select().from(spends).where(eq(spends.id, spendId)).get();
  if (!target) return [];
  const query = tokens(spendText(target));
  if (!query.size) return getSpendTags(spendId);

  const vocab = listTags();
  if (!vocab.length) return getSpendTags(spendId);

  const hostTagged = db
    .select({
      spendId: spendTags.spendId,
      tagId: spendTags.tagId,
      name: spends.name,
      text: spends.text,
    })
    .from(spendTags)
    .innerJoin(spends, eq(spendTags.spendId, spends.id))
    .where(eq(spendTags.source, "host"))
    .all();

  const byTag = new Map<string, { name: string | null; text: string | null }[]>();
  for (const row of hostTagged) {
    if (row.spendId === spendId) continue;
    const list = byTag.get(row.tagId) ?? [];
    list.push({ name: row.name, text: row.text });
    byTag.set(row.tagId, list);
  }

  for (const tag of vocab) {
    const examples = byTag.get(tag.id);
    if (!examples?.length) continue;
    let best = 0;
    for (const ex of examples) {
      best = Math.max(best, jaccard(query, tokens(spendText(ex))));
    }
    if (best >= SIM_THRESHOLD) applyTag(spendId, tag.id, "ai");
  }

  return getSpendTags(spendId);
}
