import { randomUUID } from "node:crypto";
import { getSetting, setOverlayConfig, setSetting, type OverlayConfig } from "../settings/store.js";
import { normalizeOverlayPos, type OverlayPos } from "./defaults.js";

const KEY = "overlay_templates";
const MAX_TEMPLATES = 24;
const MAX_NAME = 60;
const MAX_CSS = 20000;
const MAX_HTML = 20000;

export const OVERLAY_TEMPLATE_KIND = "pulsetext.overlay-template";
export const OVERLAY_TEMPLATE_BUNDLE = "pulsetext.overlay-templates";

export type OverlayTemplate = {
  id: string;
  name: string;
  bg: "charcoal" | "clear";
  pos: OverlayPos;
  speak: boolean;
  css: string;
  html: string;
  savedAt: number;
};

export type OverlayTemplateFile = {
  kind: typeof OVERLAY_TEMPLATE_KIND;
  v: 1;
  name: string;
  bg: "charcoal" | "clear";
  pos: OverlayPos;
  speak: boolean;
  css: string;
  html: string;
};

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function cleanName(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME);
}

function asLook(input: {
  bg?: unknown;
  pos?: unknown;
  speak?: unknown;
  css?: unknown;
  html?: unknown;
}): Pick<OverlayTemplate, "bg" | "pos" | "speak" | "css" | "html"> {
  return {
    bg: input.bg === "clear" ? "clear" : "charcoal",
    pos: normalizeOverlayPos(input.pos),
    speak: Boolean(input.speak),
    css: String(input.css ?? "").slice(0, MAX_CSS),
    html: String(input.html ?? "").slice(0, MAX_HTML),
  };
}

export function listOverlayTemplates(): OverlayTemplate[] {
  const raw = getSetting(KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row) => normalizeStored(row))
      .filter((row): row is OverlayTemplate => Boolean(row))
      .slice(0, MAX_TEMPLATES);
  } catch {
    return [];
  }
}

function persist(list: OverlayTemplate[]): OverlayTemplate[] {
  const next = list.slice(0, MAX_TEMPLATES);
  setSetting(KEY, JSON.stringify(next));
  return next;
}

function normalizeStored(row: unknown): OverlayTemplate | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const name = cleanName(r.name);
  if (!name) return null;
  const id = String(r.id || "").trim() || randomUUID();
  return {
    id,
    name,
    savedAt: Number(r.savedAt) > 0 ? Math.floor(Number(r.savedAt)) : nowSec(),
    ...asLook(r),
  };
}

export function getOverlayTemplate(id: string): OverlayTemplate | null {
  const want = String(id || "").trim();
  if (!want) return null;
  return listOverlayTemplates().find((t) => t.id === want) ?? null;
}

export function saveOverlayTemplate(input: {
  id?: string;
  name: string;
  bg?: unknown;
  pos?: unknown;
  speak?: unknown;
  css?: unknown;
  html?: unknown;
}): OverlayTemplate {
  const name = cleanName(input.name);
  if (!name) throw new Error("name required");
  const list = listOverlayTemplates();
  const look = asLook(input);
  const idIn = String(input.id || "").trim();
  const existing =
    (idIn && list.find((t) => t.id === idIn)) ||
    list.find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    existing.name = name;
    existing.bg = look.bg;
    existing.pos = look.pos;
    existing.speak = look.speak;
    existing.css = look.css;
    existing.html = look.html;
    existing.savedAt = nowSec();
    persist(list);
    return existing;
  }
  if (list.length >= MAX_TEMPLATES) {
    throw new Error(`template limit (${MAX_TEMPLATES})`);
  }
  const created: OverlayTemplate = {
    id: randomUUID(),
    name,
    savedAt: nowSec(),
    ...look,
  };
  persist([created, ...list]);
  return created;
}

export function deleteOverlayTemplate(id: string): boolean {
  const want = String(id || "").trim();
  const list = listOverlayTemplates();
  const next = list.filter((t) => t.id !== want);
  if (next.length === list.length) return false;
  persist(next);
  return true;
}

export function applyOverlayTemplate(id: string): {
  template: OverlayTemplate;
  overlay: OverlayConfig;
} {
  const template = getOverlayTemplate(id);
  if (!template) throw new Error("template not found");
  const overlay = setOverlayConfig({
    bg: template.bg,
    pos: template.pos,
    speak: template.speak,
    css: template.css,
    html: template.html,
  });
  return { template, overlay };
}

export function templateToFile(t: OverlayTemplate): OverlayTemplateFile {
  return {
    kind: OVERLAY_TEMPLATE_KIND,
    v: 1,
    name: t.name,
    bg: t.bg,
    pos: t.pos,
    speak: t.speak,
    css: t.css,
    html: t.html,
  };
}

function looksLikeTemplate(row: unknown): boolean {
  if (!row || typeof row !== "object") return false;
  const r = row as Record<string, unknown>;
  return (
    typeof r.html === "string" ||
    typeof r.css === "string" ||
    typeof r.pos === "string" ||
    typeof r.bg === "string" ||
    typeof r.name === "string"
  );
}

/** Accept single file, bundle, or bare config. */
export function parseOverlayImport(raw: unknown): Array<{
  name: string;
  bg: "charcoal" | "clear";
  pos: OverlayPos;
  speak: boolean;
  css: string;
  html: string;
}> {
  const out: Array<{
    name: string;
    bg: "charcoal" | "clear";
    pos: OverlayPos;
    speak: boolean;
    css: string;
    html: string;
  }> = [];

  const push = (row: unknown, fallbackName: string) => {
    if (!looksLikeTemplate(row)) return;
    const r = row as Record<string, unknown>;
    const look = asLook(r.html != null || r.css != null ? r : (r.overlay as object) || r);
    const name = cleanName(r.name) || fallbackName;
    if (!name) return;
    out.push({ name, ...look });
  };

  if (Array.isArray(raw)) {
    raw.forEach((row, i) => push(row, `Imported ${i + 1}`));
    return out;
  }
  if (!raw || typeof raw !== "object") return out;
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.templates)) {
    obj.templates.forEach((row, i) => push(row, `Imported ${i + 1}`));
    return out;
  }
  if (obj.overlay && typeof obj.overlay === "object") {
    push({ ...(obj.overlay as object), name: obj.name }, "Imported overlay");
    return out;
  }
  push(obj, "Imported overlay");
  return out;
}

export function importOverlayTemplates(raw: unknown): OverlayTemplate[] {
  const parsed = parseOverlayImport(raw);
  if (!parsed.length) throw new Error("no overlay template in file");
  const saved: OverlayTemplate[] = [];
  for (const row of parsed) {
    saved.push(saveOverlayTemplate(row));
  }
  return saved;
}

export function templateFilename(name: string): string {
  const slug =
    cleanName(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "overlay";
  return `pulsetext-${slug}.json`;
}
