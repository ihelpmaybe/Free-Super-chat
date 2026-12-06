/** Trusted tip-relay origins (config / meta). `?api=` only on local hosts. */
function isLocalHost(hostname) {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]";
}

function stripSlash(url) {
  return String(url || "").replace(/\/+$/, "");
}

export function configuredApiBase() {
  const meta = document.querySelector('meta[name="pulsetext-api"]');
  const fromMeta = meta?.getAttribute("content")?.trim();
  if (fromMeta) return stripSlash(fromMeta);
  if (typeof window.__PULSETEXT_API__ === "string" && window.__PULSETEXT_API__.trim()) {
    return stripSlash(window.__PULSETEXT_API__);
  }
  return "";
}

export function apiBase() {
  const q = new URLSearchParams(location.search).get("api");
  if (q) {
    // Public Pages must not honor attacker-controlled relays.
    if (!isLocalHost(location.hostname)) {
      return configuredApiBase();
    }
    return stripSlash(q);
  }
  // Local tip UI → local desk payer (:8788). config.js is for Pages / VPS.
  if (isLocalHost(location.hostname)) {
    const meta = document.querySelector('meta[name="pulsetext-api"]');
    const fromMeta = meta?.getAttribute("content")?.trim();
    if (fromMeta) return stripSlash(fromMeta);
    return "http://127.0.0.1:8788";
  }
  return configuredApiBase();
}

export function looksLikeHtml(text) {
  const t = String(text || "").trim().slice(0, 200).toLowerCase();
  return t.startsWith("<!doctype") || t.startsWith("<html") || t.includes("<title>");
}

export function apiOfflineMessage(detail) {
  const base = apiBase();
  if (!base) {
    return "No tip server on this demo page. Hosts: run the desk + tip relay, then set __PULSETEXT_API__ in config.js to that HTTPS origin.";
  }
  if (looksLikeHtml(detail) || /site not found|404/i.test(String(detail || ""))) {
    return `Tip API unreachable at ${base}. Start your tip relay (or fix the URL) and allow this tip page origin.`;
  }
  const msg = String(detail || "offline").trim().replace(/\s+/g, " ");
  return msg.length > 160 ? `${msg.slice(0, 157)}…` : msg;
}

export async function api(path, init) {
  const base = apiBase();
  if (!base && /github\.io$/i.test(location.hostname)) {
    throw new Error(
      "No tip server on this demo page. Hosts: run the desk + tip relay, then set __PULSETEXT_API__ in config.js to that HTTPS origin.",
    );
  }
  const res = await fetch(`${base}${path}`, init);
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || res.statusText);
    return json;
  }
  const bodyText = await res.text();
  if (!res.ok || looksLikeHtml(bodyText)) {
    throw new Error(apiOfflineMessage(bodyText || res.statusText));
  }
  return bodyText;
}
