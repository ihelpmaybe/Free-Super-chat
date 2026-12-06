import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getOpsSecret } from "../auth/opsGate.js";
import { db } from "../db/index.js";
import { ratingExamples, spends } from "../db/schema.js";

const CHAT_PREFIX = "c1.";
const CHAT_INFO = "pulsetext.chat.v1|";
const SECRET_PREFIX = "s1.";
const SECRET_INFO = "pulsetext.secret.v1|";

let cachedSecret = "";
let cachedChatKey: Buffer | null = null;

function keyFrom(secret: string, info: string): Buffer {
  return createHash("sha256").update(`${info}${secret}`).digest();
}

function chatKey(secret = getOpsSecret()): Buffer {
  if (cachedChatKey && cachedSecret === secret) return cachedChatKey;
  cachedSecret = secret;
  cachedChatKey = keyFrom(secret, CHAT_INFO);
  return cachedChatKey;
}

function sealWith(key: Buffer, prefix: string, plain: string): string {
  const text = String(plain ?? "");
  if (!text) return "";
  if (text.startsWith(prefix)) return text;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return prefix + Buffer.concat([iv, enc, tag]).toString("base64url");
}

function openWith(key: Buffer, prefix: string, blob: string): string {
  const raw = String(blob ?? "");
  if (!raw) return "";
  if (!raw.startsWith(prefix)) return raw;
  try {
    const buf = Buffer.from(raw.slice(prefix.length), "base64url");
    if (buf.length < 12 + 16 + 1) return "";
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(buf.length - 16);
    const enc = buf.subarray(12, buf.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function isSealed(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(CHAT_PREFIX);
}

export function isSealedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(SECRET_PREFIX);
}

/** AES-256-GCM blob. Empty stays empty. */
export function seal(plain: string | null | undefined): string {
  const text = String(plain ?? "");
  if (!text) return "";
  if (isSealed(text)) return text;
  return sealWith(chatKey(), CHAT_PREFIX, text);
}

/** Decrypt sealed blob. Legacy plaintext passes through. */
export function open(blob: string | null | undefined): string {
  const raw = String(blob ?? "");
  if (!raw) return "";
  if (!isSealed(raw)) return raw;
  return openWith(chatKey(), CHAT_PREFIX, raw);
}

/** Setting secrets (API keys) — different prefix so they never mix with chats. */
export function sealSecret(plain: string | null | undefined, secret = getOpsSecret()): string {
  const text = String(plain ?? "").trim();
  if (!text) return "";
  if (isSealedSecret(text)) return text;
  return sealWith(keyFrom(secret, SECRET_INFO), SECRET_PREFIX, text);
}

export function openSecret(blob: string | null | undefined, secret = getOpsSecret()): string {
  const raw = String(blob ?? "").trim();
  if (!raw) return "";
  if (!isSealedSecret(raw)) return raw;
  return openWith(keyFrom(secret, SECRET_INFO), SECRET_PREFIX, raw);
}

export function openSpeech(
  name: string | null | undefined,
  text: string | null | undefined,
): { name: string; text: string } {
  return {
    name: open(name).trim() || "Caller",
    text: open(text),
  };
}

/** Encrypt any leftover plaintext rows (one-time after deploy). */
export function sealLegacyChats(): { spends: number; examples: number } {
  let spendN = 0;
  let exampleN = 0;
  for (const s of db.select().from(spends).all()) {
    const name = s.name ?? "";
    const text = s.text ?? "";
    const nextName = name && !isSealed(name) ? seal(name) : name;
    const nextText = text && !isSealed(text) ? seal(text) : text;
    if (nextName === name && nextText === text) continue;
    db.update(spends)
      .set({ name: nextName, text: nextText })
      .where(eq(spends.id, s.id))
      .run();
    spendN += 1;
  }
  for (const e of db.select().from(ratingExamples).all()) {
    const name = e.name ?? "";
    const text = e.text ?? "";
    const nextName = name && !isSealed(name) ? seal(name) : name;
    const nextText = text && !isSealed(text) ? seal(text) : text;
    if (nextName === name && nextText === text) continue;
    db.update(ratingExamples)
      .set({ name: nextName, text: nextText })
      .where(eq(ratingExamples.id, e.id))
      .run();
    exampleN += 1;
  }
  return { spends: spendN, examples: exampleN };
}

/** Re-encrypt chats after OPS_SECRET moves from sqlite → .env. */
export function resealChatsWithSecret(oldSecret: string, newSecret: string): number {
  const oldS = oldSecret.trim();
  const newS = newSecret.trim();
  if (!oldS || !newS || oldS === newS) return 0;
  const oldKey = keyFrom(oldS, CHAT_INFO);
  const newKey = keyFrom(newS, CHAT_INFO);
  cachedSecret = "";
  cachedChatKey = null;
  let n = 0;
  for (const s of db.select().from(spends).all()) {
    const name = s.name ?? "";
    const text = s.text ?? "";
    let nextName = name;
    let nextText = text;
    if (isSealed(name)) {
      const pt = openWith(oldKey, CHAT_PREFIX, name);
      if (pt) nextName = sealWith(newKey, CHAT_PREFIX, pt);
    }
    if (isSealed(text)) {
      const pt = openWith(oldKey, CHAT_PREFIX, text);
      if (pt) nextText = sealWith(newKey, CHAT_PREFIX, pt);
    }
    if (nextName === name && nextText === text) continue;
    db.update(spends)
      .set({ name: nextName, text: nextText })
      .where(eq(spends.id, s.id))
      .run();
    n += 1;
  }
  for (const e of db.select().from(ratingExamples).all()) {
    const name = e.name ?? "";
    const text = e.text ?? "";
    let nextName = name;
    let nextText = text;
    if (isSealed(name)) {
      const pt = openWith(oldKey, CHAT_PREFIX, name);
      if (pt) nextName = sealWith(newKey, CHAT_PREFIX, pt);
    }
    if (isSealed(text)) {
      const pt = openWith(oldKey, CHAT_PREFIX, text);
      if (pt) nextText = sealWith(newKey, CHAT_PREFIX, pt);
    }
    if (nextName === name && nextText === text) continue;
    db.update(ratingExamples)
      .set({ name: nextName, text: nextText })
      .where(eq(ratingExamples.id, e.id))
      .run();
    n += 1;
  }
  return n;
}

export function resealSecretValue(
  blob: string,
  oldSecret: string,
  newSecret: string,
): string {
  const raw = String(blob ?? "").trim();
  if (!raw) return "";
  if (isSealedSecret(raw)) {
    const pt =
      openSecret(raw, oldSecret) || openSecret(raw, newSecret);
    return pt ? sealSecret(pt, newSecret) : raw;
  }
  if (isSealed(raw)) {
    const pt =
      openWith(keyFrom(oldSecret, CHAT_INFO), CHAT_PREFIX, raw) ||
      openWith(keyFrom(newSecret, CHAT_INFO), CHAT_PREFIX, raw);
    return pt ? sealSecret(pt, newSecret) : raw;
  }
  return sealSecret(raw, newSecret);
}
