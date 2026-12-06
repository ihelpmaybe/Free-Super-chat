import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import {
  isLocalRequest,
  isPublicPayerPath,
  withForwardedLocalPeer,
} from "../auth/opsGate.js";
import { app as deskApp } from "./api.js";

/** Tip UI files only — never ops / overlay / TTS. */
const PAYER_STATIC = new Set([
  "/",
  "/index.html",
  "/app.js",
  "/speech.js",
  "/styles.css",
  "/config.js",
  "/board.html",
  "/board.js",
]);

/**
 * Public listener: tip page + payer APIs. No desk, overlay, or TTS.
 * Safe to put behind Caddy / Cloudflare Tunnel. Do not tunnel :8787.
 */
export const payerApp = new Hono();

payerApp.use("*", async (c, next) => {
  const method = c.req.method;
  const path = c.req.path;
  if (isPublicPayerPath(method, path)) {
    // deskApp.fetch(raw) drops Node conninfo — carry local peer for EMULATE_CHAIN checks
    return withForwardedLocalPeer(isLocalRequest(c), () => deskApp.fetch(c.req.raw));
  }
  if (method.toUpperCase() === "GET" || method.toUpperCase() === "HEAD") {
    if (path === "/board") {
      const file = resolve(process.cwd(), "payer/board.html");
      if (!existsSync(file)) return c.json({ error: "not found" }, 404);
      return c.html(readFileSync(file, "utf8"));
    }
    if (PAYER_STATIC.has(path)) return next();
  }
  return c.json({ error: "not found" }, 404);
});

payerApp.use("/*", serveStatic({ root: "./payer" }));
