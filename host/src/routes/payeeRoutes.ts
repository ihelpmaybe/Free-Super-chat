import type { Hono } from "hono";
import { z } from "zod";
import { openSpeech } from "../crypto/chatSeal.js";
import { env } from "../config.js";
import {
  getCallerProfile,
  getLeaderboard,
  getMessage,
  getPayeeOverview,
  archiveSpend,
  listArchivedSpends,
} from "../ledger/service.js";
import { clearUnauthAttempts, listUnauthAttempts } from "../unauth/service.js";
import { formatUsdMicros } from "../pricing/tts.js";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  clearNowPlaying,
  getNowPlaying,
  setNowPlaying,
} from "../air/nowPlaying.js";
import {
  createTag,
  deleteTag,
  getSpendTagsMap,
  listTags,
  setSpendTagsHost,
  toggleSpendTag,
} from "../tags/service.js";
import { getChainWatchStatus } from "../chain/watch.js";
import { getTreasuryAddress } from "../settings/store.js";

export function registerPayeeRoutes(app: Hono): void {
/** Payee desk: tips + inbox activity. */
app.get("/v1/payee/overview", (c) => {
  const overview = getPayeeOverview(25);
  return c.json({
    role: "payee",
    treasury: getTreasuryAddress(),
    chainId: env.CHAIN_ID,
    liabilityUsdMicros: overview.liabilityUsdMicros,
    liabilityUsd: formatUsdMicros(overview.liabilityUsdMicros),
    accountCount: overview.accountCount,
    callerCount: overview.callerCount,
    depositCount: overview.depositCount,
    spendCount: overview.spendCount,
    inboxCount: overview.inboxCount,
    pendingInboxCount: overview.pendingInboxCount,
    unauthCount24h: overview.unauthCount24h,
    orphanSpendCount: overview.orphanSpendCount,
    grossCreditedUsd: formatUsdMicros(overview.grossCreditedUsdMicros),
    grossSpentUsd: formatUsdMicros(overview.grossSpentUsdMicros),
    recentDeposits: overview.recentDeposits.map((d) => ({
      id: d.id,
      txHash: d.txHash,
      fromAddress: d.fromAddress,
      asset: d.asset,
      creditUsdMicros: d.creditUsdMicros,
      creditUsd: formatUsdMicros(d.creditUsdMicros),
      createdAt: d.createdAt,
    })),
    chainWatch: getChainWatchStatus(),
    recentSpends: overview.recentSpends.map((s) => {
      const speech = openSpeech(s.name, s.text);
      return {
        id: s.id,
        address: s.address,
        chars: s.chars,
        name: speech.name,
        text: speech.text,
        sealed: false,
        hasAudio: Boolean(s.audioPath),
        audioUrl: s.audioPath ? `/v1/payee/messages/${s.id}/audio` : null,
        amountUsdMicros: s.amountUsdMicros,
        amountUsd: formatUsdMicros(s.amountUsdMicros),
        createdAt: s.createdAt,
      };
    }),
  });
});

/** Payee inbox — messages paid by anyone, delivered here. */
app.get("/v1/payee/inbox", (c) => {
  const overview = getPayeeOverview(100);

  const messages = overview.recentSpends;
  const tagMap = getSpendTagsMap(messages.map((s) => s.id));
  const profileCache = new Map<string, ReturnType<typeof getCallerProfile>>();
  const profileOf = (addr: string) => {
    const key = addr.toLowerCase();
    if (!profileCache.has(key)) profileCache.set(key, getCallerProfile(key));
    return profileCache.get(key) ?? null;
  };

  return c.json({
    role: "payee",
    treasury: getTreasuryAddress(),
    tags: listTags(),
    air: getNowPlaying(),
    messages: messages.map((s) => {
      const profile = profileOf(s.address);
      const speech = openSpeech(s.name, s.text);
      const tipOnly = !speech.text.trim() || s.chars === 0;
      const akas = (profile?.akas ?? [])
        .map((a) => a.name)
        .filter((n) => n.toLowerCase() !== speech.name.toLowerCase());
      const paymentStatus =
        s.paymentStatus === "not_verified" ? "not_verified" : "verified";
      return {
        id: s.id,
        from: s.address,
        name: speech.name,
        akas,
        akaCount: profile?.akas.length ?? 0,
        linesFromWallet: profile?.lines ?? 1,
        text: speech.text,
        sealed: false,
        tipOnly,
        chars: s.chars,
        paymentStatus,
        txHash: s.txHash,
        verifiedAt: s.verifiedAt,
        amountUsd: formatUsdMicros(s.amountUsdMicros),
        amountUsdMicros: s.amountUsdMicros,
        audioUrl: s.audioPath ? `/v1/payee/messages/${s.id}/audio` : null,
        createdAt: s.createdAt,
        tags: tagMap.get(s.id) ?? [],
      };
    }),
  });
});

app.get("/v1/payee/callers/:address", (c) => {
  const address = c.req.param("address");
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return c.json({ error: "invalid address" }, 400);
  }
  const profile = getCallerProfile(address);
  if (!profile) return c.json({ error: "not found" }, 404);
  return c.json({
    address: profile.address,
    name: profile.name,
    akas: profile.akas,
    lines: profile.lines,
    spentUsdMicros: profile.spentUsdMicros,
    spentUsd: formatUsdMicros(profile.spentUsdMicros),
    firstAt: profile.firstAt,
    lastAt: profile.lastAt,
  });
});

app.get("/v1/payee/tags", (c) => {
  return c.json({ tags: listTags() });
});

app.post("/v1/payee/tags", async (c) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(40),
        color: z.string().max(16).optional().nullable(),
      })
      .parse(await c.req.json());
    const tag = createTag(body.name, body.color);
    return c.json({ ok: true, tag, tags: listTags() });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "bad request" }, 400);
  }
});

app.delete("/v1/payee/tags/:id", (c) => {
  const id = c.req.param("id");
  const ok = deleteTag(id);
  if (!ok) return c.json({ error: "not found" }, 404);
  return c.json({ ok: true, tags: listTags() });
});

app.post("/v1/payee/inbox/:id/tags", async (c) => {
  try {
    const id = c.req.param("id");
    const msg = getMessage(id);
    if (!msg) return c.json({ error: "not found" }, 404);
    const body = z
      .object({
        tagId: z.string().optional(),
        tagIds: z.array(z.string()).optional(),
        toggle: z.boolean().optional(),
      })
      .parse(await c.req.json());

    if (body.tagIds) {
      const tagsOn = setSpendTagsHost(id, body.tagIds);
      return c.json({ ok: true, id, tags: tagsOn });
    }
    if (body.tagId) {
      if (body.toggle !== false) {
        const result = toggleSpendTag(id, body.tagId);
        return c.json({
          ok: true,
          id,
          added: result.added,
          tags: result.tags,
        });
      }
    }
    return c.json({ error: "tagId or tagIds required" }, 400);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "bad request" }, 400);
  }
});

app.get("/v1/payee/unauth", (c) => {
  const rows = listUnauthAttempts(80);
  return c.json({
    count: rows.length,
    attempts: rows.map((a) => ({
      id: a.id,
      reason: a.reason,
      fromAddress: a.fromAddress,
      txHash: a.txHash,
      name: a.name,
      text: a.text,
      ip: a.ip,
      createdAt: a.createdAt,
    })),
  });
});

app.post("/v1/payee/unauth/clear", (c) => {
  const cleared = clearUnauthAttempts();
  return c.json({ ok: true, cleared });
});

app.post("/v1/payee/inbox/:id/archive", async (c) => {
  const id = c.req.param("id");
  const ok = archiveSpend(id);
  if (!ok) return c.json({ error: "not found" }, 404);
  // Drop from on-air if this was showing
  const air = getNowPlaying();
  if (air?.spendId === id) clearNowPlaying();
  return c.json({ ok: true, id, archived: true });
});

function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

/** Download host-archived lines (CSV default, or ?format=json). */
app.get("/v1/payee/archive", (c) => {
  const rows = listArchivedSpends();
  const format = c.req.query("format") === "json" ? "json" : "csv";
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    const tagMap = getSpendTagsMap(rows.map((s) => s.id));
    const payload = rows.map((s) => {
      const speech = openSpeech(s.name, s.text);
      const lineTags = tagMap.get(s.id) ?? [];
      return {
        id: s.id,
        wallet: s.address,
        name: speech.name,
        text: speech.text,
        tipOnly: !speech.text.trim() || s.chars === 0,
        chars: s.chars,
        amountUsd: formatUsdMicros(s.amountUsdMicros),
        amountUsdMicros: s.amountUsdMicros,
        tags: lineTags.map((t) => t.name),
        createdAt: s.createdAt,
        archivedAt: s.archivedAt,
      };
    });
    c.header("Content-Disposition", `attachment; filename="pulsetext-archive-${stamp}.json"`);
    return c.json({ count: payload.length, messages: payload });
  }

  const tagMap = getSpendTagsMap(rows.map((s) => s.id));
  const header = [
    "archivedAt",
    "createdAt",
    "id",
    "wallet",
    "name",
    "tipOnly",
    "text",
    "chars",
    "amountUsd",
    "tags",
  ];
  const lines = [
    header.join(","),
    ...rows.map((s) => {
      const speech = openSpeech(s.name, s.text);
      const tipOnly = !speech.text.trim() || s.chars === 0;
      const tagNames = (tagMap.get(s.id) ?? []).map((t) => t.name).join("|");
      return [
        csvCell(s.archivedAt ? new Date(s.archivedAt * 1000).toISOString() : ""),
        csvCell(new Date(s.createdAt * 1000).toISOString()),
        csvCell(s.id),
        csvCell(s.address),
        csvCell(speech.name),
        csvCell(tipOnly ? "1" : "0"),
        csvCell(speech.text),
        csvCell(s.chars),
        csvCell(formatUsdMicros(s.amountUsdMicros)),
        csvCell(tagNames),
      ].join(",");
    }),
  ];
  c.header("Content-Type", "text/csv; charset=utf-8");
  c.header("Content-Disposition", `attachment; filename="pulsetext-archive-${stamp}.csv"`);
  return c.body(lines.join("\n"));
});

/** Host Play — sets the single on-air line. Overlay stays blank otherwise. */
app.post("/v1/payee/inbox/:id/air", async (c) => {
  try {
    const id = c.req.param("id");
    const body = z
      .object({ holdSec: z.number().int().min(3).max(120).optional() })
      .catch({})
      .parse(await c.req.json().catch(() => ({})));
    const air = setNowPlaying(id, body.holdSec ?? 12);
    return c.json({ ok: true, air });
  } catch (err) {
    const message = err instanceof Error ? err.message : "air failed";
    const status = message === "not found" ? 404 : 400;
    return c.json({ error: message }, status);
  }
});

/** Overlay reads this. null = show nothing (ideal idle). */
app.get("/v1/payee/air/now", (c) => {
  return c.json({ air: getNowPlaying() });
});

app.post("/v1/payee/air/clear", (c) => {
  clearNowPlaying();
  return c.json({ ok: true, air: null });
});

app.get("/v1/leaderboard", (c) => {
  const raw = (c.req.query("range") || "all").toLowerCase();
  const range = raw === "today" ? "today" : "all";
  const rows = getLeaderboard(50, range);
  return c.json({
    range,
    board: rows.map((r, i) => ({
      rank: i + 1,
      address: r.address,
      name: r.name,
      lines: r.lines,
      spentUsdMicros: r.spentUsdMicros,
      spentUsd: formatUsdMicros(r.spentUsdMicros),
      lastAt: r.lastAt,
    })),
  });
});

app.get("/v1/payee/messages/:id/audio", (c) => {
  const id = c.req.param("id");
  const msg = getMessage(id);
  if (!msg?.audioPath) {
    return c.json({ error: "audio not found" }, 404);
  }
  const full = resolve(process.cwd(), msg.audioPath);
  if (!existsSync(full)) {
    return c.json({ error: "audio file missing" }, 404);
  }
  const buf = readFileSync(full);
  c.header("Content-Type", msg.contentType ?? "audio/wav");
  c.header("Cache-Control", "private, max-age=60");
  return c.body(new Uint8Array(buf));
});
}
