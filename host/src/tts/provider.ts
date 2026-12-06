/**
 * On-air TTS: Microsoft neural (Edge Read Aloud) by default.
 * Bring-your-own: OpenAI-compatible /audio/speech or ElevenLabs.
 * Browser speechSynthesis stays as a last-resort client engine.
 */
import { Readable } from "node:stream";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import {
  getTtsByoConfig,
  type TtsVoiceOption,
} from "../settings/store.js";

export type TtsEngine = "neural" | "custom" | "openai" | "browser";

export type { TtsVoiceOption };

export const NEURAL_VOICES: TtsVoiceOption[] = [
  { id: "en-US-AriaNeural", label: "Aria (US, warm)" },
  { id: "en-US-JennyNeural", label: "Jenny (US, clear)" },
  { id: "en-US-AvaNeural", label: "Ava (US)" },
  { id: "en-US-EmmaNeural", label: "Emma (US)" },
  { id: "en-US-MichelleNeural", label: "Michelle (US)" },
  { id: "en-US-AmberNeural", label: "Amber (US)" },
  { id: "en-US-GuyNeural", label: "Guy (US)" },
  { id: "en-US-DavisNeural", label: "Davis (US)" },
  { id: "en-US-AndrewNeural", label: "Andrew (US)" },
  { id: "en-US-BrianNeural", label: "Brian (US)" },
  { id: "en-US-ChristopherNeural", label: "Christopher (US)" },
  { id: "en-US-SteffanNeural", label: "Steffan (US)" },
  { id: "en-GB-SoniaNeural", label: "Sonia (UK)" },
  { id: "en-GB-LibbyNeural", label: "Libby (UK)" },
  { id: "en-GB-RyanNeural", label: "Ryan (UK)" },
  { id: "en-AU-NatashaNeural", label: "Natasha (AU)" },
  { id: "en-AU-WilliamNeural", label: "William (AU)" },
  { id: "en-IE-EmilyNeural", label: "Emily (IE)" },
  { id: "en-IE-ConnorNeural", label: "Connor (IE)" },
];

export const OPENAI_VOICES: TtsVoiceOption[] = [
  { id: "nova", label: "Nova" },
  { id: "alloy", label: "Alloy" },
  { id: "ash", label: "Ash" },
  { id: "coral", label: "Coral" },
  { id: "echo", label: "Echo" },
  { id: "fable", label: "Fable" },
  { id: "onyx", label: "Onyx" },
  { id: "sage", label: "Sage" },
  { id: "shimmer", label: "Shimmer" },
];

export const DEFAULT_NEURAL_VOICE = "en-US-AriaNeural";
export const DEFAULT_OPENAI_VOICE = "nova";

export type SynthesizeResult = {
  contentType: "audio/mpeg";
  body: Buffer;
  provider: string;
  voice: string;
};

function escapeXml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function readableToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function pitchHz(pitch: number): string {
  const hz = Math.round((clamp(pitch, 0.5, 2, 1) - 1) * 40);
  if (hz === 0) return "+0Hz";
  return hz > 0 ? `+${hz}Hz` : `${hz}Hz`;
}

function clamp(n: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function resolveNeuralVoice(voice: string): string {
  const v = String(voice || "").trim();
  if (!v) return DEFAULT_NEURAL_VOICE;
  if (NEURAL_VOICES.some((x) => x.id === v)) return v;
  // Any Edge short name, e.g. en-US-SaraNeural — not only the curated list.
  if (/^[A-Za-z]{2,3}-[A-Za-z]{2,4}-.+(Neural|DragonHD)?$/i.test(v)) return v;
  return DEFAULT_NEURAL_VOICE;
}

function resolveOpenAiVoice(voice: string): string {
  const v = String(voice || "").trim().toLowerCase();
  if (OPENAI_VOICES.some((x) => x.id === v)) return v;
  return DEFAULT_OPENAI_VOICE;
}

export async function synthesizeNeural(
  text: string,
  voiceRaw: string,
  rate = 1,
  pitch = 1,
): Promise<SynthesizeResult> {
  const voice = resolveNeuralVoice(voiceRaw);
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapeXml(text.trim().slice(0, 5000)), {
      rate: clamp(rate, 0.5, 2, 1),
      pitch: pitchHz(pitch),
    });
    const body = await readableToBuffer(audioStream);
    if (!body.length) throw new Error("neural TTS returned silence");
    return { contentType: "audio/mpeg", body, provider: "msedge-neural", voice };
  } finally {
    tts.close();
  }
}

export async function synthesizeOpenAi(
  text: string,
  voiceRaw: string,
  rate = 1,
): Promise<SynthesizeResult> {
  const cfg = getTtsByoConfig();
  if (!cfg.apiKey) throw new Error("Add a TTS API key to use OpenAI voices");
  const voice = resolveOpenAiVoice(voiceRaw);
  const base = cfg.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/audio/speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.model || "tts-1-hd",
      input: text.trim().slice(0, 4096),
      voice,
      speed: clamp(rate, 0.5, 2, 1),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail.slice(0, 240) || `OpenAI TTS failed (${res.status})`);
  }
  const body = Buffer.from(await res.arrayBuffer());
  if (!body.length) throw new Error("OpenAI TTS returned silence");
  return { contentType: "audio/mpeg", body, provider: "openai", voice };
}

export function openaiTtsAvailable(): boolean {
  return Boolean(getTtsByoConfig().apiKey);
}

export function parseTtsVoiceImport(raw: unknown): TtsVoiceOption[] {
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? Array.isArray((raw as { voices?: unknown }).voices)
        ? ((raw as { voices: unknown[] }).voices)
        : []
      : [];
  const out: TtsVoiceOption[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (typeof row === "string") {
      const id = row.trim().slice(0, 200);
      if (!id || seen.has(id.toLowerCase())) continue;
      seen.add(id.toLowerCase());
      out.push({ id, label: id });
      continue;
    }
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const id = String(rec.id ?? rec.voice_id ?? rec.voiceId ?? rec.voice ?? "")
      .trim()
      .slice(0, 200);
    const label = String(rec.label ?? rec.name ?? rec.friendlyName ?? id)
      .trim()
      .slice(0, 80);
    if (!id || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    out.push({ id, label: label || id });
    if (out.length >= 100) break;
  }
  return out;
}

function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  if (b.endsWith("/v1") && p.startsWith("/v1/")) return `${b}${p.slice(3)}`;
  return `${b}${p}`;
}

function elevenRoot(base: string): string {
  const b = base.replace(/\/+$/, "");
  return b.endsWith("/v1") ? b : `${b}/v1`;
}

export async function fetchByoVoices(): Promise<TtsVoiceOption[]> {
  const cfg = getTtsByoConfig();
  if (!cfg.apiKey) throw new Error("Add a TTS API key first");
  if (cfg.provider === "elevenlabs") {
    const res = await fetch(joinUrl(elevenRoot(cfg.baseUrl), "/voices"), {
      headers: { "xi-api-key": cfg.apiKey, Accept: "application/json" },
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(detail.slice(0, 240) || `ElevenLabs voices failed (${res.status})`);
    }
    const json = (await res.json()) as unknown;
    const voices = parseTtsVoiceImport(json);
    if (!voices.length) throw new Error("No ElevenLabs voices on this key");
    return voices;
  }
  const attempts = ["/audio/voices", "/voices"];
  for (const path of attempts) {
    try {
      const res = await fetch(joinUrl(cfg.baseUrl, path), {
        headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: "application/json" },
      });
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      const voices = parseTtsVoiceImport(json);
      if (voices.length) return voices;
    } catch {
      /* try next */
    }
  }
  return [...OPENAI_VOICES];
}

export async function synthesizeByo(
  text: string,
  voiceRaw: string,
  rate = 1,
): Promise<SynthesizeResult> {
  const cfg = getTtsByoConfig();
  if (!cfg.apiKey) {
    throw new Error("Add a TTS API key (OpenAI-compatible or ElevenLabs)");
  }
  const voice = String(voiceRaw || cfg.voices[0]?.id || "").trim();
  if (!voice) throw new Error("Pick or paste a voice id");
  const input = text.trim().slice(0, 5000);
  if (cfg.provider === "elevenlabs") {
    const res = await fetch(
      joinUrl(elevenRoot(cfg.baseUrl), `/text-to-speech/${encodeURIComponent(voice)}`),
      {
        method: "POST",
        headers: {
          "xi-api-key": cfg.apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: input,
          model_id: cfg.model || "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.75,
            speed: clamp(rate, 0.7, 1.2, 1),
          },
        }),
      },
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(detail.slice(0, 240) || `ElevenLabs TTS failed (${res.status})`);
    }
    const body = Buffer.from(await res.arrayBuffer());
    if (!body.length) throw new Error("ElevenLabs returned silence");
    return { contentType: "audio/mpeg", body, provider: "elevenlabs", voice };
  }
  const res = await fetch(joinUrl(cfg.baseUrl, "/audio/speech"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.model || "tts-1-hd",
      input: input.slice(0, 4096),
      voice,
      speed: clamp(rate, 0.5, 2, 1),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail.slice(0, 240) || `Custom TTS failed (${res.status})`);
  }
  const body = Buffer.from(await res.arrayBuffer());
  if (!body.length) throw new Error("Custom TTS returned silence");
  return { contentType: "audio/mpeg", body, provider: "openai-compat", voice };
}

export async function synthesizeSpeech(input: {
  text: string;
  engine: TtsEngine;
  voice: string;
  rate?: number;
  pitch?: number;
}): Promise<SynthesizeResult> {
  const text = input.text.trim();
  if (!text) throw new Error("nothing to speak");
  if (input.engine === "browser") {
    throw new Error("browser TTS runs in the desk, not on the server");
  }
  if (input.engine === "custom" || input.engine === "openai") {
    return synthesizeByo(text, input.voice, input.rate);
  }
  return synthesizeNeural(text, input.voice, input.rate, input.pitch);
}
