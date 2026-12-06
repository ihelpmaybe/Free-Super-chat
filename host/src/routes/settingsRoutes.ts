import type { Hono } from "hono";
import { z } from "zod";
import { setDeskPayerOrigins } from "../auth/opsGate.js";
import { getChainWatchStatus, setChainWatchRunning } from "../chain/watch.js";
import {
  NEURAL_VOICES,
  OPENAI_VOICES,
  fetchByoVoices,
  parseTtsVoiceImport,
  synthesizeSpeech,
} from "../tts/provider.js";
import {
  clearTipRelayConfig,
  getOverlayConfig,
  getPayerConfig,
  getTipRelayConfig,
  getTtsPrefs,
  getTreasuryAddress,
  isChainWatchEnabled,
  isTipRelayConfigured,
  setPayerConfig,
  setTipRelayConfig,
  setTtsByoConfig,
  setTtsPrefs,
  setTreasuryAddress,
  ttsByoPublicView,
} from "../settings/store.js";
import { getTipRelayStatus, syncTipRelay } from "../relay/sync.js";

export function registerSettingsRoutes(app: Hono): void {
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
}
