import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context } from "hono";
import { deskGate, isLocalRequest, setDeskPayerOrigins } from "../auth/opsGate.js";
import type { Address } from "viem";
import { z } from "zod";
import { chainEmulator } from "../chain/emulator.js";
import { getChainWatchStatus, setChainWatchRunning } from "../chain/watch.js";
import { ALLOWLIST, NATIVE_PLS, env } from "../config.js";
import { openSpeech } from "../crypto/chatSeal.js";
import { submitDeposit } from "../deposit/credit.js";
import { issuePaymentQuote } from "../deposit/quote.js";
import { promotePendingSpend } from "../deposit/promotePending.js";
import {
  attachTxToSpend,
  getCallerProfile,
  getLeaderboard,
  getMessage,
  getPayeeOverview,
  getSpendById,
  archiveSpend,
  listArchivedSpends,
} from "../ledger/service.js";
import {
  clearUnauthAttempts,
  listUnauthAttempts,
} from "../unauth/service.js";
import { getSpotUsd } from "../pricing/oracle.js";
import {
  formatUsdMicros,
} from "../pricing/tts.js";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { clearNowPlaying, getNowPlaying, setNowPlaying, setTestNowPlaying } from "../air/nowPlaying.js";
import { OVERLAY_POSITIONS } from "../overlay/defaults.js";
import {
  applyOverlayTemplate,
  deleteOverlayTemplate,
  getOverlayTemplate,
  importOverlayTemplates,
  listOverlayTemplates,
  saveOverlayTemplate,
  templateFilename,
  templateToFile,
} from "../overlay/templates.js";
import {
  autoTagSpend,
  createTag,
  deleteTag,
  getSpendTagsMap,
  listTags,
  setSpendTagsHost,
  toggleSpendTag,
} from "../tags/service.js";
import {
  getOverlayConfig,
  getPayerConfig,
  getTipRelayConfig,
  getTtsPrefs,
  getTreasuryAddress,
  isTreasuryReady,
  isChainWatchEnabled,
  isTipRelayConfigured,
  setOverlayConfig,
  setPayerConfig,
  setTipRelayConfig,
  clearTipRelayConfig,
  setTtsByoConfig,
  setTtsPrefs,
  setTreasuryAddress,
  ttsByoPublicView,
} from "../settings/store.js";
import { getTipRelayStatus, syncTipRelay } from "../relay/sync.js";
import {
  NEURAL_VOICES,
  OPENAI_VOICES,
  fetchByoVoices,
  parseTtsVoiceImport,
  synthesizeSpeech,
} from "../tts/provider.js";

function requireTreasury(c: Context) {
  if (isTreasuryReady()) return null;
  return c.json({ error: "show wallet not set" }, 503);
}

function requireEmulate(c: Context) {
  if (!env.EMULATE_CHAIN) {
    return c.json({ error: "emulation disabled" }, 404);
  }
  if (!isLocalRequest(c)) {
    return c.json({ error: "emulation is local-only" }, 404);
  }
  return null;
}

function clientIp(c: Context): string {
  const xf = (c.req.header("x-forwarded-for") || "").split(",")[0]?.trim();
  if (xf) return xf.slice(0, 64);
  return (c.req.header("x-real-ip") || "").trim().slice(0, 64);
}

export const app = new Hono();

app.use("*", deskGate);

app.get("/ops/login", (c) => c.redirect("/ops"));
app.post("/ops/login", (c) => c.redirect("/ops"));
app.get("/ops/logout", (c) => c.redirect("/ops"));
app.post("/ops/logout", (c) => c.json({ ok: true }));

app.get("/health", (c) =>
  c.json({
    ok: true,
    chainId: env.CHAIN_ID,
    treasury: getTreasuryAddress(),
    treasuryReady: isTreasuryReady(),
    emulate: env.EMULATE_CHAIN,
    chainWatch: getChainWatchStatus(),
  }),
);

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

app.get("/v1/settings", async (c) => {
  const tipRelay = getTipRelayConfig();
  return c.json({
    overlay: getOverlayConfig(),
    treasury: getTreasuryAddress(),
    payer: getPayerConfig(),
    tipRelay: {
      url: tipRelay.url,
      tokenSet: tipRelay.tokenSet,
      configured: isTipRelayConfigured(),
      status: getTipRelayStatus(),
    },
    chainWatchEnabled: isChainWatchEnabled(),
    chainWatch: getChainWatchStatus(),
    tts: getTtsPrefs(),
    ttsByo: ttsByoPublicView(),
  });
});

app.post("/v1/settings/tts", async (c) => {
  try {
    const body = z
      .object({
        engine: z.enum(["neural", "custom", "openai", "browser"]).optional(),
        voice: z.string().max(200).optional(),
        rate: z.number().min(0.5).max(2).optional(),
        pitch: z.number().min(0.5).max(2).optional(),
        volume: z.number().min(0.1).max(1).optional(),
      })
      .parse(await c.req.json());
    const tts = setTtsPrefs(body);
    return c.json({ ok: true, tts });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "invalid tts settings" },
      400,
    );
  }
});

app.get("/v1/tts/voices", (c) => {
  const byo = ttsByoPublicView();
  const customOk = Boolean(byo.apiKeySet);
  const customVoices =
    byo.provider === "elevenlabs"
      ? byo.voices
      : [...OPENAI_VOICES, ...byo.voices.filter((v) => !OPENAI_VOICES.some((o) => o.id === v.id))];
  return c.json({
    engines: [
      { id: "neural", label: "Neural (Microsoft)", available: true },
      { id: "custom", label: "Bring your own", available: customOk },
      { id: "browser", label: "Browser (device)", available: true },
    ],
    voices: {
      neural: NEURAL_VOICES,
      custom: customVoices,
    },
    byo,
  });
});

app.post("/v1/settings/tts/byo", async (c) => {
  try {
    const body = z
      .object({
        provider: z.enum(["openai", "elevenlabs"]).optional(),
        baseUrl: z.string().max(300).optional(),
        model: z.string().max(120).optional(),
        apiKey: z.string().max(500).optional(),
        clearApiKey: z.boolean().optional(),
      })
      .parse(await c.req.json());
    setTtsByoConfig(body);
    return c.json({ ok: true, ttsByo: ttsByoPublicView(), tts: getTtsPrefs() });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "invalid tts key" },
      400,
    );
  }
});

app.post("/v1/tts/voices/import", async (c) => {
  try {
    const body = z
      .object({
        source: z.enum(["provider", "json"]).default("provider"),
        voices: z.unknown().optional(),
      })
      .parse(await c.req.json());
    const voices =
      body.source === "json"
        ? parseTtsVoiceImport(body.voices)
        : await fetchByoVoices();
    if (!voices.length) throw new Error("No voices to import");
    setTtsByoConfig({ voices });
    return c.json({
      ok: true,
      imported: voices.length,
      ttsByo: ttsByoPublicView(),
      voices,
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "import failed" },
      400,
    );
  }
});

app.post("/v1/tts/speak", async (c) => {
  try {
    const prefs = getTtsPrefs();
    const body = z
      .object({
        text: z.string().min(1).max(5000),
        engine: z.enum(["neural", "custom", "openai", "browser"]).optional(),
        voice: z.string().max(200).optional(),
        rate: z.number().min(0.5).max(2).optional(),
        pitch: z.number().min(0.5).max(2).optional(),
      })
      .parse(await c.req.json());
    const engine = body.engine ?? prefs.engine;
    if (engine === "browser") {
      return c.json({ error: "browser engine is client-side" }, 400);
    }
    const result = await synthesizeSpeech({
      text: body.text,
      engine,
      voice: body.voice || prefs.voice,
      rate: body.rate ?? prefs.rate,
      pitch: body.pitch ?? prefs.pitch,
    });
    c.header("Content-Type", result.contentType);
    c.header("X-Pulsetext-Tts-Provider", result.provider);
    c.header("X-Pulsetext-Tts-Voice", result.voice);
    c.header("Cache-Control", "no-store");
    return c.body(new Uint8Array(result.body));
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "tts failed" },
      502,
    );
  }
});

app.post("/v1/settings/treasury", async (c) => {
  try {
    const body = z
      .object({ address: z.string().min(42).max(42) })
      .parse(await c.req.json());
    const treasury = setTreasuryAddress(body.address);
    return c.json({ ok: true, treasury });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "invalid address" },
      400,
    );
  }
});

app.post("/v1/settings/payer", async (c) => {
  try {
    const body = z
      .object({
        publicUrl: z.string().max(300).optional(),
        origin: z.string().max(500).optional(),
      })
      .parse(await c.req.json());
    const payer = setPayerConfig(body);
    setDeskPayerOrigins(payer.origin);
    return c.json({ ok: true, payer });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "invalid payer settings" },
      400,
    );
  }
});

const OVERLAY_CSP = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'unsafe-inline'",
  "connect-src 'self'",
  "img-src 'self' https: data: blob:",
  "media-src blob:",
  "font-src 'self' https: data:",
  "worker-src 'none'",
].join("; ");

function isOverlayDocument(path: string): boolean {
  return path === "/overlay" || path === "/obs" || path === "/overlay.html";
}

function overlayShellRev(): string {
  const stamp = (file: string) => {
    try {
      return String(statSync(resolve(file)).mtimeMs);
    } catch {
      return "0";
    }
  };
  return `${stamp("public/overlay.html")}-${stamp("public/overlay.js")}`;
}

/** Public overlay look — OBS browser source reads this. */
app.get("/v1/overlay/config", (c) => {
  c.header("Cache-Control", "no-store");
  return c.json({ ...getOverlayConfig(), shellRev: overlayShellRev() });
});

app.post("/v1/overlay/config", async (c) => {
  try {
    const body = z
      .object({
        bg: z.enum(["charcoal", "clear"]).optional(),
        pos: z.enum(OVERLAY_POSITIONS).optional(),
        speak: z.boolean().optional(),
        css: z.string().max(20000).optional(),
        html: z.string().max(20000).optional(),
      })
      .parse(await c.req.json());
    const overlay = setOverlayConfig(body);
    return c.json({ ok: true, overlay });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "bad request" }, 400);
  }
});

app.get("/v1/overlay/templates", (c) => {
  c.header("Cache-Control", "no-store");
  return c.json({ templates: listOverlayTemplates() });
});

app.post("/v1/overlay/templates", async (c) => {
  try {
    const body = z
      .object({
        id: z.string().max(80).optional(),
        name: z.string().min(1).max(60),
        bg: z.enum(["charcoal", "clear"]).optional(),
        pos: z.enum(OVERLAY_POSITIONS).optional(),
        speak: z.boolean().optional(),
        css: z.string().max(20000).optional(),
        html: z.string().max(20000).optional(),
      })
      .parse(await c.req.json());
    const template = saveOverlayTemplate(body);
    return c.json({ ok: true, template, templates: listOverlayTemplates() });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "save failed" }, 400);
  }
});

app.post("/v1/overlay/templates/import", async (c) => {
  try {
    const raw = await c.req.json();
    const imported = importOverlayTemplates(raw);
    return c.json({
      ok: true,
      imported,
      templates: listOverlayTemplates(),
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "import failed" }, 400);
  }
});

app.get("/v1/overlay/templates/:id/export", (c) => {
  const tpl = getOverlayTemplate(c.req.param("id"));
  if (!tpl) return c.json({ error: "not found" }, 404);
  const file = templateToFile(tpl);
  c.header("Content-Type", "application/json; charset=utf-8");
  c.header("Content-Disposition", `attachment; filename="${templateFilename(tpl.name)}"`);
  return c.json(file);
});

app.post("/v1/overlay/templates/:id/apply", (c) => {
  try {
    const result = applyOverlayTemplate(c.req.param("id"));
    return c.json({ ok: true, ...result, templates: listOverlayTemplates() });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "apply failed" }, 400);
  }
});

app.delete("/v1/overlay/templates/:id", (c) => {
  const ok = deleteOverlayTemplate(c.req.param("id"));
  if (!ok) return c.json({ error: "not found" }, 404);
  return c.json({ ok: true, templates: listOverlayTemplates() });
});

/** Push a sample on-air line so Customize → Test can preview the overlay. */
app.post("/v1/overlay/test", async (c) => {
  try {
    const body = z
      .object({ holdSec: z.number().int().min(3).max(60).optional() })
      .catch({})
      .parse(await c.req.json().catch(() => ({})));
    const air = setTestNowPlaying(body.holdSec ?? 10);
    return c.json({ ok: true, air });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "test failed" }, 400);
  }
});

app.post("/v1/settings/chain-watch", async (c) => {
  try {
    const body = z.object({ enabled: z.boolean() }).parse(await c.req.json());
    const chainWatch = setChainWatchRunning(body.enabled);
    return c.json({
      ok: true,
      chainWatchEnabled: chainWatch.enabled,
      chainWatch,
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "bad request" }, 400);
  }
});

app.post("/v1/settings/tip-relay", async (c) => {
  try {
    const body = z
      .object({
        url: z.string().max(500).optional(),
        token: z.string().max(200).optional(),
        clear: z.boolean().optional(),
      })
      .parse(await c.req.json());
    if (body.clear) {
      clearTipRelayConfig();
    } else {
      setTipRelayConfig({
        url: body.url,
        token: body.token,
      });
    }
    const tipRelay = syncTipRelay();
    const cfg = getTipRelayConfig();
    return c.json({
      ok: true,
      tipRelay: {
        url: cfg.url,
        tokenSet: cfg.tokenSet,
        configured: isTipRelayConfigured(),
        status: tipRelay,
      },
      payerPortDisabled: isTipRelayConfigured(),
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "bad request" },
      400,
    );
  }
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

app.use("/*", async (c, next) => {
  await next();
  const path = c.req.path;
  if (
    path.endsWith(".js") ||
    path.endsWith(".html") ||
    path === "/" ||
    path === "/ops" ||
    path === "/ops/login" ||
    path === "/overlay" ||
    path === "/obs" ||
    path === "/board" ||
    path === "/leaderboard"
  ) {
    c.header("Cache-Control", "no-store, no-cache, must-revalidate");
    c.header("Pragma", "no-cache");
  }
  if (isOverlayDocument(path)) {
    c.header("Content-Security-Policy", OVERLAY_CSP);
    c.header("X-Content-Type-Options", "nosniff");
  }
});

app.use("/*", serveStatic({ root: "./public" }));
app.get("/", serveStatic({ path: "./public/index.html" }));
app.get("/ops", serveStatic({ path: "./public/ops.html" }));
app.get("/overlay", serveStatic({ path: "./public/overlay.html" }));
app.get("/obs", serveStatic({ path: "./public/overlay.html" }));
app.get("/board", serveStatic({ path: "./public/board.html" }));
app.get("/leaderboard", serveStatic({ path: "./public/board.html" }));
