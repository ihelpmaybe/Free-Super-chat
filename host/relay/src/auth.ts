import { timingSafeEqual } from "node:crypto";
import type { Context, Next } from "hono";
import { env } from "./config.js";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function requireHostToken(c: Context, next: Next) {
  const header = c.req.header("authorization") || "";
  const m = /^Bearer\s+(.+)$/i.exec(header);
  const token = (m?.[1] || c.req.header("x-pulsetext-relay-token") || "").trim();
  if (!token || !safeEqual(token, env.RELAY_TOKEN)) {
    return c.json({ error: "unauthorized" }, 401);
  }
  return next();
}
