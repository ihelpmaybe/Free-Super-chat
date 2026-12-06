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

els.deskMenuBtn?.addEventListener("click", () => {
  if (els.deskDrawer && !els.deskDrawer.hidden) closeDeskDrawer();
  else openDeskDrawer();
});
els.deskDrawerClose?.addEventListener("click", closeDeskDrawer);
els.deskDrawer?.querySelector("[data-drawer-dismiss]")?.addEventListener("click", closeDeskDrawer);
els.settingsBtn?.addEventListener("click", () => openSettingsModal());
els.settingsModalClose?.addEventListener("click", closeSettingsModal);
els.howtoBtn?.addEventListener("click", () => {
  closeDeskDrawer();
  closeSettingsModal();
  openHowtoModal();
});
els.howtoBtnMenu?.addEventListener("click", () => {
  closeDeskDrawer();
  closeSettingsModal();
  openHowtoModal();
});
els.howtoBtnSettings?.addEventListener("click", () => {
  closeSettingsModal();
  openHowtoModal();
});
els.howtoModalClose?.addEventListener("click", closeHowtoModal);
els.howtoModal?.querySelector("[data-howto-dismiss]")?.addEventListener("click", closeHowtoModal);
els.howtoOpenSettings?.addEventListener("click", () => {
  closeHowtoModal();
  openSettingsModal();
});
els.addPulseChainBtn?.addEventListener("click", () => addPulseChainFromHowto());
els.ttsBtn?.addEventListener("click", () => {
  closeSettingsModal();
  openTtsModal().catch(() => {});
});
els.ttsModalClose?.addEventListener("click", closeTtsModal);
els.ttsEngine?.addEventListener("change", () => {
  syncTtsByoPanel();
  fillTtsVoices("").then(() => queueTtsSave("Engine updated")).catch(() => {});
});
els.ttsVoice?.addEventListener("change", () => {
  if (els.ttsVoiceId) els.ttsVoiceId.value = "";
  queueTtsSave("Voice updated");
});
function looksLikeNeuralId(id) {
  return /Neural$/i.test(String(id || "").trim());
}

els.ttsVoiceId?.addEventListener("input", () => {
  const id = (els.ttsVoiceId?.value || "").trim();
  if (id && els.ttsEngine?.value === "neural" && !looksLikeNeuralId(id)) {
    els.ttsEngine.value = "custom";
    syncTtsByoPanel();
  }
  setSpeechPrefs(ttsFormPrefs());
  queueTtsSave(id ? `Using voice ${id}` : "");
});
els.ttsVoiceId?.addEventListener("change", () => queueTtsSave("Voice updated"));

function ttsByoDefaults(provider) {
  if (provider === "elevenlabs") {
    return { baseUrl: "https://api.elevenlabs.io", model: "eleven_multilingual_v2" };
  }
  return { baseUrl: "https://api.openai.com/v1", model: "tts-1-hd" };
}

els.ttsByoProvider?.addEventListener("change", () => {
  const provider = els.ttsByoProvider.value;
  const defaults = ttsByoDefaults(provider);
  const curBase = (els.ttsByoBaseUrl?.value || "").trim();
  const curModel = (els.ttsByoModel?.value || "").trim();
  if (
    !curBase ||
    /openai\.com|elevenlabs\.io/i.test(curBase)
  ) {
    if (els.ttsByoBaseUrl) els.ttsByoBaseUrl.value = defaults.baseUrl;
  }
  if (!curModel || /tts-1|eleven_/i.test(curModel)) {
    if (els.ttsByoModel) els.ttsByoModel.value = defaults.model;
  }
});

async function saveTtsByo(clear = false) {
  if (els.ttsByoKeyStatus) els.ttsByoKeyStatus.textContent = clear ? "Clearing…" : "Saving…";
  try {
    const res = await fetch("/v1/settings/tts/byo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        provider: els.ttsByoProvider?.value || "openai",
        baseUrl: (els.ttsByoBaseUrl?.value || "").trim(),
        model: (els.ttsByoModel?.value || "").trim(),
        apiKey: clear ? undefined : (els.ttsByoKey?.value || "").trim() || undefined,
        clearApiKey: clear,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (els.ttsByoKey) els.ttsByoKey.value = "";
    applyTtsByo(data.ttsByo);
    ttsCatalog = null;
    await loadTtsCatalog(true);
    await fillTtsVoices();
    if (els.ttsStatus) els.ttsStatus.textContent = clear ? "TTS key cleared" : "TTS key saved";
    if (!clear && (els.ttsEngine?.value === "custom" || !els.ttsEngine?.value)) {
      if (els.ttsEngine) els.ttsEngine.value = "custom";
      queueTtsSave("Using your TTS");
    }
    return true;
  } catch (err) {
    if (els.ttsByoKeyStatus) els.ttsByoKeyStatus.textContent = err.message || "Save failed";
    if (els.ttsStatus) els.ttsStatus.textContent = err.message || "TTS key failed";
    return false;
  }
}

els.ttsByoSaveBtn?.addEventListener("click", () => saveTtsByo(false));
els.ttsByoClearBtn?.addEventListener("click", () => saveTtsByo(true));

els.ttsImportAccountBtn?.addEventListener("click", async () => {
  if (els.ttsStatus) els.ttsStatus.textContent = "Importing voices…";
  try {
    const saved = await saveTtsByo(false);
    if (!saved) return;
    const res = await fetch("/v1/tts/voices/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source: "provider" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    ttsCatalog = null;
    applyTtsByo(data.ttsByo);
    await loadTtsCatalog(true);
    await fillTtsVoices(data.voices?.[0]?.id);
    if (els.ttsStatus) els.ttsStatus.textContent = `Imported ${data.imported} voices`;
    queueTtsSave("");
  } catch (err) {
    if (els.ttsStatus) els.ttsStatus.textContent = err.message || "Import failed";
  }
});

els.ttsImportJsonBtn?.addEventListener("click", () => els.ttsImportFile?.click());
els.ttsImportFile?.addEventListener("change", async () => {
  const file = els.ttsImportFile?.files?.[0];
  if (!file) return;
  els.ttsImportFile.value = "";
  try {
    const json = JSON.parse(await file.text());
    if (els.ttsStatus) els.ttsStatus.textContent = "Importing JSON…";
    const res = await fetch("/v1/tts/voices/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source: "json", voices: json }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    ttsCatalog = null;
    applyTtsByo(data.ttsByo);
    await loadTtsCatalog(true);
    await fillTtsVoices(data.voices?.[0]?.id);
    if (els.ttsStatus) els.ttsStatus.textContent = `Imported ${data.imported} voices`;
    queueTtsSave("");
  } catch (err) {
    if (els.ttsStatus) els.ttsStatus.textContent = err.message || "JSON import failed";
  }
});

els.ttsExportJsonBtn?.addEventListener("click", async () => {
  try {
    const catalog = await loadTtsCatalog(true);
    const voices = catalog.voices?.custom || catalog.byo?.voices || [];
    downloadJson("pulsetext-tts-voices.json", {
      kind: "pulsetext.tts-voices",
      provider: catalog.byo?.provider || els.ttsByoProvider?.value || "openai",
      voices,
    });
    if (els.ttsStatus) els.ttsStatus.textContent = `Exported ${voices.length} voices`;
  } catch (err) {
    if (els.ttsStatus) els.ttsStatus.textContent = err.message || "Export failed";
  }
});
els.ttsRate?.addEventListener("input", () => queueTtsSave(""));
els.ttsPitch?.addEventListener("input", () => queueTtsSave(""));
els.ttsVolume?.addEventListener("input", () => queueTtsSave(""));
els.ttsSaveBtn?.addEventListener("click", () => {
  saveTtsPrefs().catch(() => {});
});
els.ttsPreviewBtn?.addEventListener("click", () => {
  const prefs = setSpeechPrefs(ttsFormPrefs());
  paintTtsReadouts(prefs);
  if (els.ttsStatus) els.ttsStatus.textContent = "Playing preview…";
  speakBrowser("PulseTEXT. This is the on-air voice.", prefs)
    .then(() => {
      if (els.ttsStatus) els.ttsStatus.textContent = "Preview";
    })
    .catch((err) => {
      if (els.ttsStatus) els.ttsStatus.textContent = err.message || "Preview failed";
    });
});
if (window.speechSynthesis) {
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    if (els.ttsModal && !els.ttsModal.hidden) {
      fillTtsVoices().catch(() => {});
    }
  });
}

els.settingsPayerSave?.addEventListener("click", async () => {
  if (els.settingsPayerStatus) els.settingsPayerStatus.textContent = "Saving…";
  try {
    const res = await fetch("/v1/settings/payer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        publicUrl: (els.settingsPayerUrl?.value || "").trim(),
        origin: (els.settingsPayerOrigin?.value || "").trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    fillSettingsPayer({ payer: data.payer }, true);
    if (els.settingsPayerStatus) {
      els.settingsPayerStatus.textContent = data.payer?.publicUrl
        ? "Saved · callers use this URL"
        : "Saved · set a public tip URL when you expose 8788";
    }
  } catch (err) {
    if (els.settingsPayerStatus) {
      els.settingsPayerStatus.textContent = err.message || "Save failed";
    }
  }
});
els.settingsPayerCopyMeta?.addEventListener("click", () => {
  copyText("meta tag", payerMetaSnippet(payerPublicUrl())).catch((err) => {
    if (els.settingsPayerStatus) els.settingsPayerStatus.textContent = err.message || "Copy failed";
  });
});
els.settingsPayerCopyIframe?.addEventListener("click", () => {
  copyText("iframe", payerIframeSnippet(payerPublicUrl())).catch((err) => {
    if (els.settingsPayerStatus) els.settingsPayerStatus.textContent = err.message || "Copy failed";
  });
});
els.settingsTipRelaySave?.addEventListener("click", async () => {
  if (els.settingsTipRelayStatus) els.settingsTipRelayStatus.textContent = "Saving…";
  try {
    const body = {
      url: (els.settingsTipRelayUrl?.value || "").trim(),
    };
    const token = (els.settingsTipRelayToken?.value || "").trim();
    if (token) body.token = token;
    const res = await fetch("/v1/settings/tip-relay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    fillSettingsTipRelay(data, true);
    if (els.settingsTipRelayStatus) {
      els.settingsTipRelayStatus.textContent = data.tipRelay?.configured
        ? "Saved · desk pulls tips from your VPS (local :8788 off while relay is on)"
        : "Saved · add URL + token to enable";
    }
  } catch (err) {
    if (els.settingsTipRelayStatus) {
      els.settingsTipRelayStatus.textContent = err.message || "Save failed";
    }
  }
});
els.settingsTipRelayClear?.addEventListener("click", async () => {
  if (els.settingsTipRelayStatus) els.settingsTipRelayStatus.textContent = "Clearing…";
  try {
    const res = await fetch("/v1/settings/tip-relay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clear: true }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (els.settingsTipRelayUrl) els.settingsTipRelayUrl.value = "";
    if (els.settingsTipRelayToken) els.settingsTipRelayToken.value = "";
    fillSettingsTipRelay(data, true);
    if (els.settingsTipRelayStatus) {
      els.settingsTipRelayStatus.textContent = "Cleared · local payer port can serve tips again";
    }
  } catch (err) {
    if (els.settingsTipRelayStatus) {
      els.settingsTipRelayStatus.textContent = err.message || "Clear failed";
    }
  }
});
els.settingsTreasurySave?.addEventListener("click", async () => {
  const address = (els.settingsTreasury?.value || "").trim();
  if (els.settingsTreasuryStatus) els.settingsTreasuryStatus.textContent = "Saving…";
  try {
    const res = await fetch("/v1/settings/treasury", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    state.treasury = data.treasury || address;
    fillSettingsTreasury(true);
    if (els.settingsTreasuryStatus) {
      els.settingsTreasuryStatus.textContent = "Saved · callers pay this wallet";
    }
  } catch (err) {
    if (els.settingsTreasuryStatus) {
      els.settingsTreasuryStatus.textContent = err.message || "Save failed";
    }
  }
});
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

let ttsBackdropArmed = false;
els.ttsModal?.addEventListener("pointerdown", (e) => {
  ttsBackdropArmed = e.target?.hasAttribute?.("data-tts-dismiss") === true;
});
els.ttsModal?.addEventListener("pointerup", (e) => {
  const onBackdrop = e.target?.hasAttribute?.("data-tts-dismiss") === true;
  if (ttsBackdropArmed && onBackdrop) closeTtsModal();
  ttsBackdropArmed = false;
});
els.ttsModal?.addEventListener("pointercancel", () => {
  ttsBackdropArmed = false;
});

let settingsBackdropArmed = false;
els.settingsModal?.addEventListener("pointerdown", (e) => {
  settingsBackdropArmed = e.target?.hasAttribute?.("data-settings-dismiss") === true;
});
els.settingsModal?.addEventListener("pointerup", (e) => {
  const onBackdrop = e.target?.hasAttribute?.("data-settings-dismiss") === true;
  if (settingsBackdropArmed && onBackdrop) closeSettingsModal();
  settingsBackdropArmed = false;
});
els.settingsModal?.addEventListener("pointercancel", () => {
  settingsBackdropArmed = false;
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
});
