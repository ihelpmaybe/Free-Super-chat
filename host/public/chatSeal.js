const PREFIX = "c1.";
const INFO = "pulsetext.chat.v1|";
const STORE = "pulsetext_ops_secret";

let keyPromise = null;
let keyFor = "";

export function rememberChatKey(secret) {
  const v = String(secret || "");
  if (!v) return;
  sessionStorage.setItem(STORE, v);
  keyPromise = null;
  keyFor = "";
}

export function forgetChatKey() {
  sessionStorage.removeItem(STORE);
  keyPromise = null;
  keyFor = "";
}

export function hasChatKey() {
  return Boolean(sessionStorage.getItem(STORE));
}

export function isSealedChat(value) {
  return typeof value === "string" && value.startsWith(PREFIX);
}

function b64urlToBytes(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function aesKey() {
  const secret = sessionStorage.getItem(STORE) || "";
  if (!secret) throw new Error("Desk password needed to unlock chats");
  if (keyPromise && keyFor === secret) return keyPromise;
  keyFor = secret;
  keyPromise = (async () => {
    const raw = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`${INFO}${secret}`),
    );
    return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  })();
  return keyPromise;
}

/** Decrypt c1. blob. Plaintext / empty pass through. */
export async function openChat(blob) {
  const raw = String(blob ?? "");
  if (!raw) return "";
  if (!isSealedChat(raw)) return raw;
  const buf = b64urlToBytes(raw.slice(PREFIX.length));
  if (buf.length < 12 + 16 + 1) return "";
  try {
    const iv = buf.slice(0, 12);
    const data = buf.slice(12);
    const key = await aesKey();
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return new TextDecoder().decode(pt);
  } catch {
    location.replace("/ops/login?unlock=1");
    return "";
  }
}

export async function openSpeech(name, text) {
  return {
    name: ((await openChat(name)) || "").trim() || "Caller",
    text: await openChat(text),
  };
}
