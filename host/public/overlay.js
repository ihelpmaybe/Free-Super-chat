import { speakBrowser, setSpeechPrefs } from "/speech.js?v=14-csp";

const params = new URLSearchParams(location.search);
const POLL_MS = Number(params.get("poll") || 250);
const inObs = Boolean(window.obsstudio);
const boot = Date.now();
let extra = false;
let knownShellRev = null;

function markExtra() {
  extra = true;
  document.title = "PulseTEXT · extra overlay (close me)";
  const banner = document.getElementById("extraBanner");
  if (banner) banner.hidden = false;
  try {
    window.close();
  } catch {
    /* user-opened tabs ignore close */
  }
}

function hideCard() {
  const card = document.getElementById("card");
  if (!card) return;
  card.style.removeProperty("display");
  card.hidden = true;
  card.classList.remove("is-on", "is-out");
  card.innerHTML = "";
}

let localCue = null;
try {
  const bus = new BroadcastChannel("pulsetext-overlay");
  bus.onmessage = (ev) => {
    const msg = ev.data || {};
    if (!extra && msg.type === "cue") {
      localCue = msg.air || null;
      if (localCue) show(localCue);
      else blank();
    }
    if (!extra && (msg.type === "wake" || msg.type === "air")) {
      if (msg.type === "wake") loadConfig().catch(() => {});
      tick().catch(() => {});
    }
    if (inObs) return;
    if (msg.type === "claim" && Number(msg.boot) > boot) {
      markExtra();
      hideCard();
    }
  };
  bus.postMessage({ type: "claim", boot });
} catch {
  /* BroadcastChannel optional */
}

const POS = [
  "bottom",
  "bottom-left",
  "bottom-right",
  "center",
  "center-left",
  "center-right",
  "top",
  "top-left",
  "top-right",
];

/** align-items, justify-content, padding */
const PIN = {
  bottom: ["flex-end", "center", "0 4vw 8vh"],
  "bottom-left": ["flex-end", "flex-start", "0 0 8vh 4vw"],
  "bottom-right": ["flex-end", "flex-end", "0 4vw 8vh 0"],
  center: ["center", "center", "4vh 4vw"],
  "center-left": ["center", "flex-start", "0 0 0 4vw"],
  "center-right": ["center", "flex-end", "0 4vw 0 0"],
  top: ["flex-start", "center", "8vh 4vw 0"],
  "top-left": ["flex-start", "flex-start", "8vh 0 0 4vw"],
  "top-right": ["flex-start", "flex-end", "8vh 4vw 0 0"],
};

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function sanitizeHtml(raw) {
  return String(raw || "")
    .replace(/<script[\s\S]*?>[\s\S]*?(<\/script>|$)/gi, "")
    .replace(/<\/?(iframe|object|embed|base|meta|link|form)\b[^>]*>/gi, "")
    .replace(/\ssrcdoc\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

function bindFields(card) {
  return {
    card,
    name: card.querySelector("#name, .name, [data-overlay='name']") || null,
    line:
      card.querySelector(
        "#line, .line, [data-overlay='text'], [data-overlay='line']",
      ) || null,
    meta:
      card.querySelector(
        "#meta, .meta, [data-overlay='amount'], [data-overlay='meta']",
      ) || null,
  };
}

let templateHtml = "";
let useTemplateTokens = false;
let els = bindFields(document.getElementById("card"));
let currentPos = "bottom";

function mountTemplate(html) {
  const cleaned = sanitizeHtml(html).trim();
  templateHtml = cleaned;
  useTemplateTokens = /\{\{\s*(name|text|line|amount|meta)\s*\}\}/i.test(cleaned);
  if (!cleaned) {
    templateHtml = `<p id="name" class="name"></p>
<p id="line" class="line"></p>
<p id="meta" class="meta"></p>`;
    useTemplateTokens = false;
  }
  if (!useTemplateTokens) {
    els.card.innerHTML = templateHtml;
    els = bindFields(els.card);
  }
}

function paintCard(air) {
  const name = air.name || "Caller";
  const text = air.text || "";
  const amount = air.amountUsd ? `$${air.amountUsd}` : "";
  if (useTemplateTokens) {
    els.card.innerHTML = templateHtml
      .replaceAll(/\{\{\s*name\s*\}\}/gi, escapeHtml(name))
      .replaceAll(/\{\{\s*text\s*\}\}/gi, escapeHtml(text))
      .replaceAll(/\{\{\s*line\s*\}\}/gi, escapeHtml(text))
      .replaceAll(/\{\{\s*amount\s*\}\}/gi, escapeHtml(amount))
      .replaceAll(/\{\{\s*meta\s*\}\}/gi, escapeHtml(amount));
    els = bindFields(els.card);
    return;
  }
  if (els.name) els.name.textContent = name;
  if (els.line) els.line.textContent = text;
  if (els.meta) els.meta.textContent = amount;
}

function normalizePos(raw) {
  let v = String(raw || "bottom").toLowerCase();
  if (v === "left") v = "center-left";
  if (v === "right") v = "center-right";
  return POS.includes(v) ? v : "bottom";
}

/** Beat any saved Custom CSS — pin the stage with inline !important. */
function pinStage(pos) {
  currentPos = normalizePos(pos);
  const stage = document.getElementById("stage");
  if (!stage) return;
  const [align, justify, padding] = PIN[currentPos] || PIN.bottom;
  const set = (prop, val) => stage.style.setProperty(prop, val, "important");
  set("display", "flex");
  set("flex-direction", "row");
  set("flex-wrap", "nowrap");
  set("position", "fixed");
  set("top", "0");
  set("right", "0");
  set("bottom", "0");
  set("left", "0");
  set("width", "100%");
  set("height", "100%");
  set("min-height", "100vh");
  set("min-width", "100vw");
  set("box-sizing", "border-box");
  set("margin", "0");
  set("place-items", "normal");
  set("place-content", "normal");
  set("align-content", "normal");
  set("align-items", align);
  set("justify-content", justify);
  set("padding", padding);
  set("pointer-events", "none");
  set("background", "transparent");
}

let lastCfgKey = "";

function applyConfig(cfg) {
  const root = document.documentElement;
  const clear = params.has("clear")
    ? params.get("clear") === "1"
    : cfg?.bg === "clear";
  root.classList.toggle("clear", clear);

  for (const p of POS) root.classList.remove(`pos-${p}`);
  root.classList.remove("pos-left", "pos-right");
  const pos = normalizePos(cfg?.pos || params.get("pos") || "bottom");
  root.classList.add(`pos-${pos}`);
  pinStage(pos);

  const css = typeof cfg?.css === "string" && cfg.css.trim() ? cfg.css : "";
  const posCss =
    typeof cfg?.posCss === "string" && cfg.posCss.trim() ? cfg.posCss : "";
  const html =
    typeof cfg?.html === "string" && cfg.html.trim()
      ? cfg.html
      : `<p id="name" class="name"></p>
<p id="line" class="line"></p>
<p id="meta" class="meta"></p>`;

  if (cfg?.tts) setSpeechPrefs(cfg.tts);

  const key = `${clear}|${pos}|${css.length}:${css.slice(0, 48)}|${posCss.length}|${html.length}:${html.slice(0, 48)}`;
  if (key !== lastCfgKey) {
    lastCfgKey = key;
    const baseCss = document.getElementById("overlayBaseCss");
    if (baseCss) baseCss.textContent = css;
    const posCssEl = document.getElementById("overlayPosCss");
    if (posCssEl) posCssEl.textContent = posCss;
    mountTemplate(html);
    pinStage(pos);
  }

  // Desk Settings are source of truth (URL ?speak=1 used to force a second voice over desk TTS).
  return Boolean(cfg?.speak);
}

let SPEAK = params.get("speak") === "1";
async function loadConfig() {
  try {
    const res = await fetch("/v1/overlay/config", { cache: "no-store" });
    const cfg = await res.json();
    if (!res.ok) return;
    const rev = cfg?.shellRev != null ? String(cfg.shellRev) : "";
    if (rev) knownShellRev = rev;
    SPEAK = applyConfig(cfg);
  } catch {
    /* keep last look — never wipe CSS (white flash) */
  }
}
await loadConfig();

let currentId = null;
let spokenFor = null;
let hideTimer = null;

function blank() {
  if (!currentId && els.card.hidden) return;
  currentId = null;
  spokenFor = null;
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  els.card.style.removeProperty("display");
  els.card.hidden = true;
  els.card.classList.remove("is-on", "is-out");
  if (useTemplateTokens) {
    els.card.innerHTML = "";
  } else {
    if (els.name) els.name.textContent = "";
    if (els.line) els.line.textContent = "";
    if (els.meta) els.meta.textContent = "";
  }
}

function show(air) {
  if (extra) return;
  const key = `${air.spendId}:${air.startedAt}`;
  const sameLine = spokenFor === air.spendId;
  if (currentId === key) return;

  currentId = key;
  paintCard(air);
  pinStage(currentPos);
  els.card.hidden = false;
  els.card.style.setProperty("display", "block", "important");
  els.card.classList.remove("is-out");
  void els.card.offsetWidth;
  els.card.classList.add("is-on");

  // Dedupe by spendId — cue + poll can differ on startedAt and used to double-speak.
  if (SPEAK && !sameLine) {
    spokenFor = air.spendId;
    const line = (air.text || "").trim();
    const spoken = line
      ? `${air.name || "Caller"}. ${line}`
      : air.name || "Caller";
    speakBrowser(spoken).catch(() => {});
  }

  const msLeft = Math.max(500, (air.until - Date.now() / 1000) * 1000);
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    els.card.classList.remove("is-on");
    els.card.classList.add("is-out");
    setTimeout(blank, 360);
  }, msLeft);
}

async function tick() {
  if (extra) {
    hideCard();
    return;
  }
  if (localCue && Number(localCue.until) > Date.now() / 1000) {
    show(localCue);
    return;
  }
  localCue = null;
  try {
    const res = await fetch("/v1/payee/air/now", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (data.air) show(data.air);
    else blank();
  } catch {
    /* stay blank */
  }
}

blank();
tick();
setInterval(tick, POLL_MS);
setInterval(loadConfig, Math.max(2000, POLL_MS * 2));
