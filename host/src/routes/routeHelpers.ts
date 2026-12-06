import type { Context } from "hono";
import { isLocalRequest } from "../auth/opsGate.js";
import { env } from "../config.js";
import { isTreasuryReady } from "../settings/store.js";

export function requireTreasury(c: Context) {
  if (isTreasuryReady()) return null;
  return c.json({ error: "show wallet not set" }, 503);
}

export function requireEmulate(c: Context) {
  if (!env.EMULATE_CHAIN) {
    return c.json({ error: "emulation disabled" }, 404);
  }
  if (!isLocalRequest(c)) {
    return c.json({ error: "emulation is local-only" }, 404);
  }
  return null;
}

export function clientIp(c: Context): string {
  const xf = (c.req.header("x-forwarded-for") || "").split(",")[0]?.trim();
  if (xf) return xf.slice(0, 64);
  return (c.req.header("x-real-ip") || "").trim().slice(0, 64);
}
