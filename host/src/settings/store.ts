import { eq } from "drizzle-orm";
import type { Address } from "viem";
import { getAddress, isAddress } from "viem";
import { EMU_TREASURY, env } from "../config.js";
import {
  isSealedSecret,
  openSecret,
  resealSecretValue,
  sealSecret,
} from "../crypto/chatSeal.js";
import { db } from "../db/index.js";
import { settings } from "../db/schema.js";
import {
  DEFAULT_OVERLAY_CSS,
  DEFAULT_OVERLAY_HTML,
  OVERLAY_POS_CSS,
  normalizeOverlayPos,
  type OverlayPos,
} from "../overlay/defaults.js";

const TREASURY_KEY = "treasury_address";
const PAYER_PUBLIC_URL_KEY = "payer_public_url";
const PAYER_ORIGIN_KEY = "payer_origin";
const CHAIN_WATCH_KEY = "chain_watch_enabled";
const TIP_RELAY_URL_KEY = "tip_relay_url";
const TIP_RELAY_TOKEN_KEY = "tip_relay_token";
const OVERLAY_BG = "overlay_bg";
const OVERLAY_POS = "overlay_pos";
const OVERLAY_SPEAK = "overlay_speak";
const OVERLAY_CSS = "overlay_css";
const OVERLAY_HTML = "overlay_html";
const TTS_VOICE = "tts_voice";
const TTS_RATE = "tts_rate";
const TTS_PITCH = "tts_pitch";
const TTS_VOLUME = "tts_volume";
const TTS_ENGINE = "tts_engine";
const TTS_BYO_PROVIDER = "tts_byo_provider";
const TTS_BYO_BASE_URL = "tts_byo_base_url";
const TTS_BYO_API_KEY = "tts_byo_api_key";
const TTS_BYO_MODEL = "tts_byo_model";
const TTS_BYO_VOICES = "tts_byo_voices";

/** Legacy desk password row — no longer written; boot migrates it out. */
export const OPS_SECRET_SETTING_KEY = "ops_secret";

const MAX_OVERLAY_CSS = 20000;
const MAX_OVERLAY_HTML = 20000;

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function getSetting(key: string): string | undefined {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value;
}

export function setSetting(key: string, value: string): void {
  const t = nowSec();
  const existing = db.select().from(settings).where(eq(settings.key, key)).get();
  if (existing) {
    db.update(settings).set({ value, updatedAt: t }).where(eq(settings.key, key)).run();
  } else {
    db.insert(settings).values({ key, value, updatedAt: t }).run();
  }
}

export function deleteSetting(key: string): boolean {
  const res = db.delete(settings).where(eq(settings.key, key)).run();
  return Boolean(res.changes);
}

function readSecretSetting(key: string): string {
  const raw = (getSetting(key) ?? "").trim();
  if (!raw) return "";
  if (isSealedSecret(raw)) return openSecret(raw);
  setSetting(key, sealSecret(raw));
  return raw;
}

function writeSecretSetting(key: string, value: string): void {
  const v = value.trim();
  setSetting(key, v ? sealSecret(v) : "");
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/** Desk-saved payee wallet; env TREASURY_ADDRESS is fallback. */
export function getTreasuryAddress(): Address {
  const stored = (getSetting(TREASURY_KEY) ?? "").trim();
  if (isAddress(stored)) return getAddress(stored);
  return getAddress(env.TREASURY_ADDRESS);
}

/** Live show has a real host wallet. Demo treasury / zero is not ship identity. */
export function isTreasuryReady(): boolean {
  if (env.EMULATE_CHAIN) return true;
  const t = getTreasuryAddress().toLowerCase();
  if (t === ZERO_ADDRESS) return false;
  if (t === EMU_TREASURY.toLowerCase()) return false;
  return true;
}

export function setTreasuryAddress(raw: string): Address {
  const v = String(raw ?? "").trim();
  if (!isAddress(v)) throw new Error("invalid address");
  const addr = getAddress(v);
  setSetting(TREASURY_KEY, addr);
  return addr;
}

function parseOrigin(raw: string): string {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  const u = new URL(v);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("origin must be http(s)");
  }
  if (u.username || u.password || u.search || u.hash) {
    throw new Error("origin must be scheme + host only");
  }
  if (u.pathname && u.pathname !== "/") {
    throw new Error("origin must not include a path");
  }
  return u.origin;
}

function parsePublicUrl(raw: string): string {
  const v = String(raw ?? "").trim().replace(/\/+$/, "");
  if (!v) return "";
  const u = new URL(v);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("public URL must be http(s)");
  }
  return `${u.origin}${u.pathname === "/" ? "" : u.pathname.replace(/\/+$/, "")}`;
}

/** Public HTTPS host callers use (Caddy / tunnel). Empty = unset. */
export function getPayerPublicUrl(): string {
  const stored = (getSetting(PAYER_PUBLIC_URL_KEY) ?? "").trim();
  if (stored) {
    try {
      return parsePublicUrl(stored);
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * CORS allowlist for a tip page on another origin.
 * Desk setting first, then env PAYER_ORIGIN. Comma-separated.
 */
export function getPayerOriginSetting(): string {
  const stored = (getSetting(PAYER_ORIGIN_KEY) ?? "").trim();
  if (stored) return stored;
  return env.PAYER_ORIGIN.trim();
}

export function getPayerConfig(): { publicUrl: string; origin: string } {
  return {
    publicUrl: getPayerPublicUrl(),
    origin: getPayerOriginSetting(),
  };
}

export function setPayerConfig(input: { publicUrl?: string; origin?: string }): {
  publicUrl: string;
  origin: string;
} {
  if (input.publicUrl !== undefined) {
    setSetting(PAYER_PUBLIC_URL_KEY, parsePublicUrl(input.publicUrl));
  }
  if (input.origin !== undefined) {
    const parts = String(input.origin)
      .split(",")
      .map((s) => parseOrigin(s.trim()))
      .filter(Boolean);
    setSetting(PAYER_ORIGIN_KEY, parts.join(","));
  }
  return getPayerConfig();
}

/** Host toggle — payee watches PulseChain only when this is on. Default off. */
export function isChainWatchEnabled(): boolean {
  return getSetting(CHAIN_WATCH_KEY) === "1";
}

export function setChainWatchEnabled(enabled: boolean): boolean {
  setSetting(CHAIN_WATCH_KEY, enabled ? "1" : "0");
  return enabled;
}

function parseRelayUrl(raw: string): string {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    throw new Error("invalid tip relay URL");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("tip relay URL must be http(s)");
  }
  // Strip trailing slash for stable client joins
  return `${u.origin}${u.pathname}`.replace(/\/+$/, "");
}

/** Host-owned VPS tip relay. Empty = local payer port / tunnel mode. */
export function getTipRelayConfig(): { url: string; token: string; tokenSet: boolean } {
  const url = (getSetting(TIP_RELAY_URL_KEY) ?? "").trim();
  const token = readSecretSetting(TIP_RELAY_TOKEN_KEY);
  return { url, token, tokenSet: Boolean(token) };
}

export function isTipRelayConfigured(): boolean {
  const cfg = getTipRelayConfig();
  return Boolean(cfg.url && cfg.token);
}

export function setTipRelayConfig(input: {
  url?: string;
  token?: string;
}): { url: string; tokenSet: boolean } {
  if (input.url !== undefined) {
    setSetting(TIP_RELAY_URL_KEY, parseRelayUrl(input.url));
  }
  if (input.token !== undefined) {
    writeSecretSetting(TIP_RELAY_TOKEN_KEY, input.token);
  }
  const cfg = getTipRelayConfig();
  return { url: cfg.url, tokenSet: cfg.tokenSet };
}

export function clearTipRelayConfig(): void {
  deleteSetting(TIP_RELAY_URL_KEY);
  deleteSetting(TIP_RELAY_TOKEN_KEY);
}

export type TtsEnginePref = "neural" | "custom" | "browser";
export type TtsByoProvider = "openai" | "elevenlabs";
export type TtsVoiceOption = { id: string; label: string };

export type TtsPrefs = {
  engine: TtsEnginePref;
  voice: string;
  rate: number;
  pitch: number;
  volume: number;
};

export type TtsByoConfig = {
  provider: TtsByoProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  voices: TtsVoiceOption[];
};

function clampNum(n: unknown, min: number, max: number, fallback: number): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function normalizeTtsEngine(raw: unknown): TtsEnginePref {
  const v = String(raw ?? "").trim();
  if (v === "openai" || v === "custom") return "custom";
  if (v === "browser") return "browser";
  return "neural";
}

function parseStoredVoices(raw: string): TtsVoiceOption[] {
  try {
    const data = JSON.parse(raw || "[]");
    const list = Array.isArray(data) ? data : [];
    const out: TtsVoiceOption[] = [];
    const seen = new Set<string>();
    for (const row of list) {
      if (!row || typeof row !== "object") continue;
      const rec = row as Record<string, unknown>;
      const id = String(rec.id ?? rec.voice_id ?? rec.voiceId ?? "").trim().slice(0, 200);
      const label = String(rec.label ?? rec.name ?? id).trim().slice(0, 80);
      if (!id || seen.has(id.toLowerCase())) continue;
      seen.add(id.toLowerCase());
      out.push({ id, label: label || id });
      if (out.length >= 100) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function getTtsByoConfig(): TtsByoConfig {
  const provider: TtsByoProvider =
    getSetting(TTS_BYO_PROVIDER) === "elevenlabs" ? "elevenlabs" : "openai";
  const ownKey = readSecretSetting(TTS_BYO_API_KEY);
  const defaultBase =
    provider === "elevenlabs" ? "https://api.elevenlabs.io" : "https://api.openai.com/v1";
  const defaultModel =
    provider === "elevenlabs" ? "eleven_multilingual_v2" : "tts-1-hd";
  return {
    provider,
    baseUrl: (getSetting(TTS_BYO_BASE_URL) ?? "").trim() || defaultBase,
    apiKey: ownKey,
    model: (getSetting(TTS_BYO_MODEL) ?? "").trim() || defaultModel,
    voices: parseStoredVoices(getSetting(TTS_BYO_VOICES) ?? ""),
  };
}

export function setTtsByoConfig(input: {
  provider?: string;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  voices?: TtsVoiceOption[];
}): TtsByoConfig {
  if (input.provider !== undefined) {
    setSetting(
      TTS_BYO_PROVIDER,
      input.provider === "elevenlabs" ? "elevenlabs" : "openai",
    );
  }
  if (input.baseUrl !== undefined) {
    const v = input.baseUrl.trim().slice(0, 300);
    if (v) setSetting(TTS_BYO_BASE_URL, v);
  }
  if (input.model !== undefined) {
    const v = input.model.trim().slice(0, 120);
    if (v) setSetting(TTS_BYO_MODEL, v);
  }
  if (input.clearApiKey) {
    writeSecretSetting(TTS_BYO_API_KEY, "");
  } else if (input.apiKey !== undefined && input.apiKey.trim()) {
    writeSecretSetting(TTS_BYO_API_KEY, input.apiKey.trim().slice(0, 500));
  }
  if (input.voices !== undefined) {
    setSetting(TTS_BYO_VOICES, JSON.stringify(input.voices.slice(0, 100)));
  }
  return getTtsByoConfig();
}

export function ttsByoPublicView() {
  const cfg = getTtsByoConfig();
  const ownKey = Boolean((getSetting(TTS_BYO_API_KEY) ?? "").trim());
  return {
    provider: cfg.provider,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    apiKeySet: Boolean(cfg.apiKey),
    apiKeyHint: cfg.apiKey ? `••••${cfg.apiKey.slice(-4)}` : "",
    keySource: ownKey ? "tts" : "none",
    voices: cfg.voices,
  };
}

export function getTtsPrefs(): TtsPrefs {
  const engine = normalizeTtsEngine(getSetting(TTS_ENGINE) ?? "neural");
  let voice = (getSetting(TTS_VOICE) ?? "").trim();
  if (engine === "neural" && !/Neural$/i.test(voice)) voice = "en-US-AriaNeural";
  if (engine === "custom" && !voice) {
    const byo = getTtsByoConfig();
    voice = byo.voices[0]?.id || (byo.provider === "elevenlabs" ? "" : "nova");
  }
  return {
    engine,
    voice,
    rate: clampNum(getSetting(TTS_RATE), 0.5, 2, 1),
    pitch: clampNum(getSetting(TTS_PITCH), 0.5, 2, 1),
    volume: clampNum(getSetting(TTS_VOLUME), 0.1, 1, 1),
  };
}

export function setTtsPrefs(input: {
  engine?: string;
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
}): TtsPrefs {
  if (input.engine !== undefined) {
    setSetting(TTS_ENGINE, normalizeTtsEngine(input.engine));
  }
  if (input.voice !== undefined) {
    setSetting(TTS_VOICE, String(input.voice).trim().slice(0, 200));
  }
  if (input.rate !== undefined) {
    setSetting(TTS_RATE, String(clampNum(input.rate, 0.5, 2, 1)));
  }
  if (input.pitch !== undefined) {
    setSetting(TTS_PITCH, String(clampNum(input.pitch, 0.5, 2, 1)));
  }
  if (input.volume !== undefined) {
    setSetting(TTS_VOLUME, String(clampNum(input.volume, 0.1, 1, 1)));
  }
  return getTtsPrefs();
}

export type OverlayConfig = {
  bg: "charcoal" | "clear";
  pos: OverlayPos;
  speak: boolean;
  /** Effective CSS (saved, or built-in default). */
  css: string;
  /** Effective HTML (saved, or built-in default). */
  html: string;
  /** True when payee has saved custom CSS (not blank). */
  cssCustom: boolean;
  /** True when payee has saved custom HTML (not blank). */
  htmlCustom: boolean;
  /** Structural place-items rules — overlay shell always injects these. */
  posCss: string;
  tts: TtsPrefs;
};

export function getOverlayConfig(): OverlayConfig {
  const bg = getSetting(OVERLAY_BG) === "clear" ? "clear" : "charcoal";
  const pos = normalizeOverlayPos(getSetting(OVERLAY_POS) || "bottom");
  let cssSaved = (getSetting(OVERLAY_CSS) ?? "").trim();
  // Old Customize saves used grid + place-items (broken vertical anchors). Upgrade in place.
  if (
    cssSaved &&
    /place-items\s*:/.test(cssSaved) &&
    !cssSaved.includes("pos-bottom-left")
  ) {
    cssSaved = DEFAULT_OVERLAY_CSS;
    setSetting(OVERLAY_CSS, cssSaved);
  }
  const htmlSaved = (getSetting(OVERLAY_HTML) ?? "").trim();
  return {
    bg,
    pos,
    speak: getSetting(OVERLAY_SPEAK) === "1",
    css: (cssSaved || DEFAULT_OVERLAY_CSS).slice(0, MAX_OVERLAY_CSS),
    html: (htmlSaved || DEFAULT_OVERLAY_HTML).slice(0, MAX_OVERLAY_HTML),
    cssCustom: Boolean(cssSaved),
    htmlCustom: Boolean(htmlSaved),
    posCss: OVERLAY_POS_CSS,
    tts: getTtsPrefs(),
  };
}

export function setOverlayConfig(input: {
  bg?: string;
  pos?: string;
  speak?: boolean;
  css?: string;
  html?: string;
}): OverlayConfig {
  if (input.bg !== undefined) {
    setSetting(OVERLAY_BG, input.bg === "clear" ? "clear" : "charcoal");
  }
  if (input.pos !== undefined) {
    setSetting(OVERLAY_POS, normalizeOverlayPos(input.pos));
  }
  if (input.speak !== undefined) {
    setSetting(OVERLAY_SPEAK, input.speak ? "1" : "0");
  }
  if (input.css !== undefined) {
    setSetting(OVERLAY_CSS, String(input.css).slice(0, MAX_OVERLAY_CSS));
  }
  if (input.html !== undefined) {
    setSetting(OVERLAY_HTML, String(input.html).slice(0, MAX_OVERLAY_HTML));
  }
  return getOverlayConfig();
}

const SECRET_SETTING_KEYS = [TTS_BYO_API_KEY, TIP_RELAY_TOKEN_KEY] as const;

/** Encrypt leftover plaintext API keys in settings. */
export function sealLegacySettingSecrets(): number {
  let n = 0;
  for (const key of SECRET_SETTING_KEYS) {
    const raw = (getSetting(key) ?? "").trim();
    if (!raw || isSealedSecret(raw)) continue;
    setSetting(key, sealSecret(raw));
    n += 1;
  }
  return n;
}

/** Re-encrypt API keys after OPS_SECRET changes. */
export function migrateSealedSettingSecrets(oldSecret: string, newSecret: string): number {
  if (!oldSecret.trim() || !newSecret.trim()) return 0;
  let n = 0;
  for (const key of SECRET_SETTING_KEYS) {
    const raw = (getSetting(key) ?? "").trim();
    if (!raw) continue;
    const next = resealSecretValue(raw, oldSecret, newSecret);
    if (next === raw) continue;
    setSetting(key, next);
    n += 1;
  }
  return n;
}
