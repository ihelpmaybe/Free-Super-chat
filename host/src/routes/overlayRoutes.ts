import type { Hono } from "hono";
import { z } from "zod";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { setTestNowPlaying } from "../air/nowPlaying.js";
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
import { getOverlayConfig, setOverlayConfig } from "../settings/store.js";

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

export function registerOverlayRoutes(app: Hono): void {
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
}

export { OVERLAY_CSP, isOverlayDocument };
