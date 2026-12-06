/** Overlay desk controls — peeled from ops.js */
const {
  els,
  state,
  haltTts,
  isSpeaking,
  stopSpeech,
  setSpeechPrefs,
  getSpeechPrefs,
  listVoices,
  speakBrowser,
  anyModalOpen,
  unlockBodyIfIdle,
  setStatusMessage,
  openSettingsModal,
  closeSettingsModal,
  openTtsModal,
  closeTtsModal,
  openHowtoModal,
  closeHowtoModal,
  openDeskDrawer,
  closeDeskDrawer,
  queueTtsSave,
  saveTtsPrefs,
  loadTtsCatalog,
  fillTtsVoices,
  ttsFormPrefs,
  syncTtsByoPanel,
  applyTtsByo,
  paintTtsReadouts,
  applyTtsPrefs,
  fillSettingsTreasury,
  fillSettingsPayer,
  fillSettingsTipRelay,
  payerPublicUrl,
  payerMetaSnippet,
  payerIframeSnippet,
  copyText,
  addPulseChainFromHowto,
  ensurePulseChain,
  closeCallerModal,
  openCallerProfile,
  openTagsModal,
  closeTagsModal,
} = window.__PT_DESK__;
const OVERLAY_PREFS_KEY = "pulsetext.overlayPrefs";
const OVERLAY_POS_OPTS = [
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

function defaultOverlayPrefs() {
  return { bg: "charcoal", pos: "bottom", speak: false, css: "", html: "" };
}

function normalizeClientPos(raw) {
  if (raw === "left") return "center-left";
  if (raw === "right") return "center-right";
  return OVERLAY_POS_OPTS.includes(raw) ? raw : "bottom";
}

function loadOverlayPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(OVERLAY_PREFS_KEY) || "{}");
    return {
      bg: raw.bg === "clear" ? "clear" : "charcoal",
      pos: normalizeClientPos(raw.pos),
      speak: Boolean(raw.speak),
      css: typeof raw.css === "string" ? raw.css : "",
      html: typeof raw.html === "string" ? raw.html : "",
    };
  } catch {
    return defaultOverlayPrefs();
  }
}

function saveOverlayPrefs(prefs) {
  localStorage.setItem(OVERLAY_PREFS_KEY, JSON.stringify(prefs));
}

function buildOverlayPath(prefs = loadOverlayPrefs()) {
  const q = new URLSearchParams();
  if (prefs.bg === "clear") q.set("clear", "1");
  if (prefs.speak) q.set("speak", "1");
  const qs = q.toString();
  return qs ? `/overlay?${qs}` : "/overlay";
}

function readOverlayFormPrefs() {
  return {
    bg: els.overlayBg?.value === "clear" ? "clear" : "charcoal",
    pos: els.overlayPos?.value || "bottom",
    speak: Boolean(els.overlaySpeak?.checked),
    css: els.overlayCss?.value ?? "",
    html: els.overlayHtml?.value ?? "",
  };
}

const OVERLAY_WIN = "pulsetext-overlay";
let overlayBus = null;
try {
  overlayBus = new BroadcastChannel("pulsetext-overlay");
} catch {
  overlayBus = null;
}

function pingOverlayPeers(type = "wake") {
  overlayBus?.postMessage({ type, t: Date.now() });
}

function pingOverlayCue(air) {
  overlayBus?.postMessage({ type: "cue", air, t: Date.now() });
}

function openOverlayWindow(e) {
  if (e && (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
    return;
  }
  e?.preventDefault();
  closeDeskDrawer();
  const path = syncOverlayLinks(loadOverlayPrefs());
  window.open(path, OVERLAY_WIN);
  pingOverlayPeers();
}

function syncOverlayLinks(prefs = loadOverlayPrefs()) {
  const path = buildOverlayPath(prefs);
  const abs = `${location.origin}${path}`;
  if (els.openOverlayBtn) els.openOverlayBtn.href = path;
  if (els.overlayOpenCustom) els.overlayOpenCustom.href = path;
  if (els.overlayUrlPreview) els.overlayUrlPreview.value = abs;
  return path;
}

function fillOverlayForm(prefs = loadOverlayPrefs()) {
  if (els.overlayBg) els.overlayBg.value = prefs.bg;
  if (els.overlayPos) els.overlayPos.value = prefs.pos;
  if (els.overlaySpeak) els.overlaySpeak.checked = prefs.speak;
  // API always returns effective html/css (built-in filled in when blank)
  if (els.overlayCss && prefs.css != null) els.overlayCss.value = prefs.css;
  if (els.overlayHtml && prefs.html != null) els.overlayHtml.value = prefs.html;
  syncOverlayLinks(prefs);
}

async function applyOverlayForm({ quiet = false } = {}) {
  const prefs = readOverlayFormPrefs();
  saveOverlayPrefs(prefs);
  syncOverlayLinks(prefs);
  try {
    const res = await fetch("/v1/overlay/config", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(prefs),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (data.overlay) {
      saveOverlayPrefs(data.overlay);
      fillOverlayForm(data.overlay);
    }
    pingOverlayPeers();
    if (!quiet && els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = "Saved · OBS will pick this up";
    }
  } catch (err) {
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = err.message || "Save failed";
    }
  }
  return prefs;
}

let overlayTemplates = [];

function fillOverlayTemplateSelect(selectedId = "") {
  const sel = els.overlayTplSelect;
  if (!sel) return;
  const current = selectedId || sel.value || "";
  sel.innerHTML = `<option value="">— unsaved —</option>`;
  for (const t of overlayTemplates) {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.name;
    sel.appendChild(opt);
  }
  if (current && overlayTemplates.some((t) => t.id === current)) sel.value = current;
  else sel.value = "";
  syncOverlayTemplateName();
}

function syncOverlayTemplateName() {
  if (!els.overlayTplName || !els.overlayTplSelect) return;
  const id = els.overlayTplSelect.value;
  const t = overlayTemplates.find((row) => row.id === id);
  if (t) els.overlayTplName.value = t.name;
}

async function refreshOverlayTemplates(selectedId = "") {
  try {
    const data = await api("/v1/overlay/templates");
    overlayTemplates = Array.isArray(data.templates) ? data.templates : [];
  } catch {
    overlayTemplates = [];
  }
  fillOverlayTemplateSelect(selectedId);
}

function currentOverlayTemplatePayload() {
  const prefs = readOverlayFormPrefs();
  return {
    id: els.overlayTplSelect?.value || undefined,
    name: (els.overlayTplName?.value || "").trim(),
    ...prefs,
  };
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function overlayTplSlug(name) {
  return (
    String(name || "overlay")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "overlay"
  );
}

async function openOverlayModal() {
  if (!els.overlayModal) return;
  if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Loading…";
  els.overlayModal.hidden = false;
  document.body.style.overflow = "hidden";
  try {
    const data = await api("/v1/overlay/config");
    saveOverlayPrefs(data);
    fillOverlayForm(data);
    await refreshOverlayTemplates();
    if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "";
  } catch {
    fillOverlayForm();
    await refreshOverlayTemplates();
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = "Using local copy";
    }
  }
}

function closeOverlayModal() {
  if (!els.overlayModal || els.overlayModal.hidden) return;
  els.overlayModal.hidden = true;
  unlockBodyIfIdle();
}

fillOverlayForm();

els.overlayCustomBtn?.addEventListener("click", () => {
  closeSettingsModal();
  openOverlayModal().catch(() => {});
});
els.overlayModalClose?.addEventListener("click", closeOverlayModal);
els.overlaySaveBtn?.addEventListener("click", () => {
  applyOverlayForm().catch(() => {});
});
els.overlayTplSelect?.addEventListener("change", () => {
  syncOverlayTemplateName();
});
els.overlayTplSave?.addEventListener("click", async () => {
  const body = currentOverlayTemplatePayload();
  if (!body.name) {
    if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Name the template";
    els.overlayTplName?.focus();
    return;
  }
  try {
    await applyOverlayForm({ quiet: true });
    const res = await fetch("/v1/overlay/templates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, ...readOverlayFormPrefs() }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    overlayTemplates = data.templates || [];
    fillOverlayTemplateSelect(data.template?.id || "");
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = `Template saved · ${data.template?.name || body.name}`;
    }
  } catch (err) {
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = err.message || "Template save failed";
    }
  }
});
els.overlayTplLoad?.addEventListener("click", async () => {
  const id = els.overlayTplSelect?.value;
  if (!id) {
    if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Pick a template";
    return;
  }
  try {
    const res = await fetch(`/v1/overlay/templates/${encodeURIComponent(id)}/apply`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (data.overlay) {
      saveOverlayPrefs(data.overlay);
      fillOverlayForm(data.overlay);
    }
    overlayTemplates = data.templates || overlayTemplates;
    fillOverlayTemplateSelect(id);
    pingOverlayPeers();
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = `Loaded · ${data.template?.name || "template"}`;
    }
  } catch (err) {
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = err.message || "Load failed";
    }
  }
});
els.overlayTplDelete?.addEventListener("click", async () => {
  const id = els.overlayTplSelect?.value;
  if (!id) {
    if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Pick a template";
    return;
  }
  try {
    const res = await fetch(`/v1/overlay/templates/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    overlayTemplates = data.templates || [];
    fillOverlayTemplateSelect("");
    if (els.overlayTplName) els.overlayTplName.value = "";
    if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Template deleted";
  } catch (err) {
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = err.message || "Delete failed";
    }
  }
});
els.overlayTplExport?.addEventListener("click", async () => {
  const id = els.overlayTplSelect?.value;
  try {
    if (id) {
      const res = await fetch(`/v1/overlay/templates/${encodeURIComponent(id)}/export`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.statusText);
      downloadJson(`pulsetext-${overlayTplSlug(data.name)}.json`, data);
      if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Exported";
      return;
    }
    const prefs = readOverlayFormPrefs();
    const name = (els.overlayTplName?.value || "").trim() || "unsaved overlay";
    downloadJson(`pulsetext-${overlayTplSlug(name)}.json`, {
      kind: "pulsetext.overlay-template",
      v: 1,
      name,
      ...prefs,
    });
    if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Exported current look";
  } catch (err) {
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = err.message || "Export failed";
    }
  }
});
els.overlayTplImport?.addEventListener("click", () => {
  els.overlayTplFile?.click();
});
els.overlayTplFile?.addEventListener("change", async () => {
  const file = els.overlayTplFile?.files?.[0];
  if (els.overlayTplFile) els.overlayTplFile.value = "";
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    const res = await fetch("/v1/overlay/templates/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(raw),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    overlayTemplates = data.templates || [];
    const imported = data.imported || [];
    fillOverlayTemplateSelect(imported[0]?.id || "");
    if (imported.length === 1) {
      const apply = await fetch(
        `/v1/overlay/templates/${encodeURIComponent(imported[0].id)}/apply`,
        { method: "POST" },
      );
      const applied = await apply.json();
      if (!apply.ok) throw new Error(applied.error || apply.statusText);
      if (applied.overlay) {
        saveOverlayPrefs(applied.overlay);
        fillOverlayForm(applied.overlay);
      }
      pingOverlayPeers();
    }
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent =
        imported.length === 1
          ? `Imported · ${imported[0].name}`
          : `Imported ${imported.length} templates`;
    }
  } catch (err) {
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = err.message || "Import failed";
    }
  }
});
els.overlayTestBtn?.addEventListener("click", async () => {
  if (els.overlayTestBtn) els.overlayTestBtn.disabled = true;
  try {
    await applyOverlayForm({ quiet: true });
    const res = await fetch("/v1/overlay/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ holdSec: 12 }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    pingOverlayPeers("air");
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = "On overlay · ~12s";
    }
  } catch (err) {
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = err.message || "Test failed";
    }
  } finally {
    if (els.overlayTestBtn) els.overlayTestBtn.disabled = false;
  }
});
["overlayBg", "overlayPos", "overlaySpeak"].forEach((id) => {
  els[id]?.addEventListener("change", () => {
    applyOverlayForm({ quiet: true }).catch(() => {});
  });
});
els.overlayCopyUrl?.addEventListener("click", async () => {
  await applyOverlayForm({ quiet: true });
  const url = els.overlayUrlPreview?.value || "";
  try {
    await navigator.clipboard.writeText(url);
    if (els.overlayCustomStatus) els.overlayCustomStatus.textContent = "Copied";
  } catch {
    els.overlayUrlPreview?.select();
    if (els.overlayCustomStatus) {
      els.overlayCustomStatus.textContent = "Select & copy the URL";
    }
  }
});
els.openOverlayBtn?.addEventListener("click", openOverlayWindow);
els.overlayOpenCustom?.addEventListener("click", (e) => {
  applyOverlayForm({ quiet: true }).catch(() => {});
  openOverlayWindow(e);
});

let overlayBackdropArmed = false;
els.overlayModal?.addEventListener("pointerdown", (e) => {
  overlayBackdropArmed = e.target?.hasAttribute?.("data-overlay-dismiss") === true;
});
els.overlayModal?.addEventListener("pointerup", (e) => {
  const onBackdrop = e.target?.hasAttribute?.("data-overlay-dismiss") === true;
  if (overlayBackdropArmed && onBackdrop) closeOverlayModal();
  overlayBackdropArmed = false;
});
els.overlayModal?.addEventListener("pointercancel", () => {
  overlayBackdropArmed = false;
});

els.tagsBtn?.addEventListener("click", () => {
  closeSettingsModal();
  openTagsModal();
});
els.tagsModalClose?.addEventListener("click", closeTagsModal);

els.callerModalClose?.addEventListener("click", closeCallerModal);

// Close on backdrop only when press + release both land on the backdrop.
// Prevents closing while highlighting text that ends outside the panel.
let aiBackdropArmed = false;

let tagsBackdropArmed = false;
els.tagsModal?.addEventListener("pointerdown", (e) => {
  tagsBackdropArmed = e.target?.hasAttribute?.("data-tags-dismiss") === true;
});
els.tagsModal?.addEventListener("pointerup", (e) => {
  const onBackdrop = e.target?.hasAttribute?.("data-tags-dismiss") === true;
  if (tagsBackdropArmed && onBackdrop) closeTagsModal();
  tagsBackdropArmed = false;
});
els.tagsModal?.addEventListener("pointercancel", () => {
  tagsBackdropArmed = false;
});

let callerBackdropArmed = false;
els.callerModal?.addEventListener("pointerdown", (e) => {
  callerBackdropArmed = e.target?.hasAttribute?.("data-caller-dismiss") === true;
});
els.callerModal?.addEventListener("pointerup", (e) => {
  const onBackdrop = e.target?.hasAttribute?.("data-caller-dismiss") === true;
  if (callerBackdropArmed && onBackdrop) closeCallerModal();
  callerBackdropArmed = false;
});
els.callerModal?.addEventListener("pointercancel", () => {
  callerBackdropArmed = false;
});



Object.assign(window.__PT_DESK__, {
  pingOverlayCue,
  pingOverlayPeers,
  closeOverlayModal,
  openOverlayModal,
  openOverlayWindow,
  syncOverlayLinks,
  applyOverlayForm,
  loadOverlayPrefs,
  saveOverlayPrefs,
});
