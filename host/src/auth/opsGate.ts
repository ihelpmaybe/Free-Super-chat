import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context, Next } from "hono";
import { env } from "../config.js";

/**
 * When payer :8788 forwards into deskApp.fetch(raw), Node conninfo is lost.
 * Payer sets this from the real TCP peer before forwarding.
 */
const forwardedLocalPeer = new AsyncLocalStorage<boolean>();

/** Run desk handlers with the payer listener's local-peer result. */
export function withForwardedLocalPeer<T>(isLocal: boolean, fn: () => T): T {
  return forwardedLocalPeer.run(isLocal, fn);
}

/** Desk-saved CORS origins. Merged with env PAYER_ORIGIN. */
let deskPayerOriginRaw = "";

/** At-rest seal key when OPS_SECRET is unset. Never written to sqlite. */
let memorySecret = "";

/**
 * Use a password previously stored in sqlite for this process only.
 * Call before the first getOpsSecret() when migrating off DB storage.
 */
export function adoptLegacyOpsSecret(stored: string | undefined | null): void {
  if (env.OPS_SECRET.trim()) return;
  const v = String(stored ?? "").trim();
  if (v) memorySecret = v;
}

/** Seal key for chats / API keys. Not a desk login. */
export function getOpsSecret(): string {
  const fromEnv = env.OPS_SECRET.trim();
  if (fromEnv) return fromEnv;
  if (memorySecret) return memorySecret;
  memorySecret = randomBytes(16).toString("hex");
  return memorySecret;
}

/** Call on boot / after Settings save. Avoids importing settings/store here. */
export function setDeskPayerOrigins(raw: string | undefined | null): void {
  deskPayerOriginRaw = String(raw ?? "").trim();
}

export function logOpsLock(): void {
  const port = env.PORT;
  console.log(`ops desk + overlay · http://127.0.0.1:${port}/ops · http://127.0.0.1:${port}/overlay`);
  if (env.PAYER_PORT > 0) {
    console.log(
      `public payer · http://${env.PAYER_HOST}:${env.PAYER_PORT}/ · tip page + /v1/assets /v1/quote /v1/deposit /v1/line (skipped when tip relay is configured)`,
    );
  } else {
    console.log("public payer · off (PAYER_PORT=0)");
  }
  const origins = payerOrigins();
  console.log(
    origins.length
      ? `payer CORS · ${origins.join(" ")}`
      : "payer CORS · any origin (set website origin in Settings)",
  );
}

function normalizeIp(raw: string): string {
  let ip = String(raw || "").trim().toLowerCase();
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  if (ip === "::1") return "127.0.0.1";
  return ip;
}

/** True only if the TCP peer is this machine. Host / X-Forwarded-For do not count. */
export function isLocalRequest(c: Context): boolean {
  const forwarded = forwardedLocalPeer.getStore();
  if (typeof forwarded === "boolean") return forwarded;
  try {
    const info = getConnInfo(c);
    const ip = normalizeIp(String(info.remote.address || ""));
    return ip === "127.0.0.1";
  } catch {
    return false;
  }
}

const PUBLIC_PAYER_PATHS = new Set([
  "/health",
  "/v1/assets",
  "/v1/deposit",
  "/v1/quote",
  "/v1/line",
  "/v1/leaderboard",
]);

export function isPublicPayerPath(method: string, path: string): boolean {
  const m = method.toUpperCase();
  // Local demo only — tip page on :8788 must reach faucet/deposit. requireEmulate still enforces loopback.
  if (env.EMULATE_CHAIN && path.startsWith("/v1/emulate/")) {
    if (m === "OPTIONS") return true;
    if (path === "/v1/emulate/faucet" || path === "/v1/emulate/deposit") return m === "POST";
    if (path.startsWith("/v1/emulate/balances/")) return m === "GET";
    return false;
  }
  if (!PUBLIC_PAYER_PATHS.has(path)) return false;
  if (m === "OPTIONS") return true;
  if (path === "/v1/deposit" || path === "/v1/quote" || path === "/v1/line") return m === "POST";
  return m === "GET";
}

export function payerOrigins(): string[] {
  const merged = `${env.PAYER_ORIGIN},${deskPayerOriginRaw}`
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(merged)];
}

function applyPayerCors(c: Context): void {
  const origin = (c.req.header("origin") || "").trim();
  if (!origin) return;
  const allowed = payerOrigins();
  const any = allowed.length === 0 || allowed.includes("*");
  if (!any && !allowed.includes(origin)) return;
  c.header("Access-Control-Allow-Origin", any && allowed.includes("*") ? "*" : origin);
  c.header("Vary", "Origin");
  c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  c.header("Access-Control-Allow-Headers", "Content-Type");
  c.header("Access-Control-Max-Age", "86400");
}

/**
 * Website may hit payer APIs. Desk, overlay, and everything else is loopback-only.
 */
export async function deskGate(c: Context, next: Next) {
  const method = c.req.method;
  const path = c.req.path;
  if (isPublicPayerPath(method, path)) {
    applyPayerCors(c);
    if (method.toUpperCase() === "OPTIONS") return c.body(null, 204);
    return next();
  }
  if (!isLocalRequest(c)) {
    return c.json({ error: "not found" }, 404);
  }
  return next();
}
