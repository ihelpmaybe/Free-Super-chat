/** Desk TTS preferences and speak controls. */
const {
  els,
  state,
  api,
  speakBrowser,
  setSpeechPrefs,
  getSpeechPrefs,
  listVoices,
  unlockBodyIfIdle,
  anyModalOpen,
  setStatusMessage,
  closeDeskDrawer,
  closeSettingsModal,
} = window.__PT_DESK__;

let ttsCatalog = null;

async function loadTtsCatalog(force = false) {
  if (ttsCatalog && !force) return ttsCatalog;
  try {
    ttsCatalog = await api("/v1/tts/voices");
  } catch {
    ttsCatalog = {
      engines: [
        { id: "neural", label: "Neural (Microsoft)", available: true },
        { id: "custom", label: "Bring your own", available: false },
        { id: "browser", label: "Browser (device)", available: true },
      ],
      voices: { neural: [], custom: [] },
      byo: null,
    };
  }
  return ttsCatalog;
}

function ttsFormPrefs() {
  const pasted = (els.ttsVoiceId?.value || "").trim();
  return {
    engine: (els.ttsEngine?.value || "neural").trim(),
    voice: pasted || (els.ttsVoice?.value || "").trim(),
    rate: Number(els.ttsRate?.value || 1),
    pitch: Number(els.ttsPitch?.value || 1),
    volume: Number(els.ttsVolume?.value || 1),
  };
}

function syncTtsByoPanel() {
  const engine = (els.ttsEngine?.value || "").trim();
  if (els.ttsByoPanel) els.ttsByoPanel.hidden = engine !== "custom";
  if (els.ttsPitchRow) els.ttsPitchRow.hidden = engine !== "neural";
}

function applyTtsByo(byo) {
  if (!byo) return;
  if (els.ttsByoProvider) els.ttsByoProvider.value = byo.provider || "openai";
  if (els.ttsByoBaseUrl) els.ttsByoBaseUrl.value = byo.baseUrl || "";
  if (els.ttsByoModel) els.ttsByoModel.value = byo.model || "";
  if (els.ttsByoKey) {
    els.ttsByoKey.value = "";
    els.ttsByoKey.placeholder = byo.apiKeySet
      ? `Keep current (${byo.apiKeyHint || "••••"})`
      : byo.provider === "elevenlabs"
        ? "xi-…"
        : "sk-…";
  }
  if (els.ttsByoKeyStatus) {
    els.ttsByoKeyStatus.textContent = byo.apiKeySet
      ? `Key set ${byo.apiKeyHint || ""} · TTS key`
      : "No key yet";
  }
}

function paintTtsReadouts(prefs) {
  if (els.ttsRateVal) els.ttsRateVal.textContent = `${Number(prefs.rate).toFixed(2)}×`;
  if (els.ttsPitchVal) els.ttsPitchVal.textContent = Number(prefs.pitch).toFixed(2);
  if (els.ttsVolVal) {
    els.ttsVolVal.textContent = `${Math.round(Number(prefs.volume) * 100)}%`;
  }
}

function applyTtsPrefs(raw) {
  const incoming = raw || getSpeechPrefs();
  const prefs = setSpeechPrefs(
    incoming.engine === "openai" ? { ...incoming, engine: "custom" } : incoming,
  );
  if (els.ttsEngine) els.ttsEngine.value = prefs.engine || "neural";
  if (els.ttsRate) els.ttsRate.value = String(prefs.rate);
  if (els.ttsPitch) els.ttsPitch.value = String(prefs.pitch);
  if (els.ttsVolume) els.ttsVolume.value = String(prefs.volume);
  if (els.ttsVoiceId && document.activeElement !== els.ttsVoiceId) {
    const listed = Boolean(els.ttsVoice && [...els.ttsVoice.options].some((o) => o.value === prefs.voice));
    els.ttsVoiceId.value = listed ? "" : prefs.voice && prefs.engine === "custom" ? prefs.voice : "";
  }
  paintTtsReadouts(prefs);
  syncTtsByoPanel();
  return prefs;
}

async function fillTtsVoices(selected) {
  if (!els.ttsVoice) return;
  const catalog = await loadTtsCatalog();
  const engine = (els.ttsEngine?.value || getSpeechPrefs().engine || "neural").trim();
  syncTtsByoPanel();
  const pasted = (els.ttsVoiceId?.value || "").trim();
  const want =
    selected ?? (pasted || els.ttsVoice?.value || getSpeechPrefs().voice);
  const opts = [];
  if (engine === "browser") {
    opts.push(`<option value="">Auto (best available)</option>`);
    let voices = [];
    try {
      voices = await listVoices();
    } catch {
      voices = [];
    }
    for (const v of voices) {
      const label = `${v.name} · ${v.lang}${v.localService ? "" : " · online"}`;
      opts.push(
        `<option value="${escapeHtml(v.name)}">${escapeHtml(label)}</option>`,
      );
    }
    if (want && !voices.some((v) => v.name === want)) {
      opts.push(
        `<option value="${escapeHtml(want)}">${escapeHtml(want)} · not on this device</option>`,
      );
    }
    els.ttsVoice.innerHTML = opts.join("");
    els.ttsVoice.value = want || "";
    return;
  }
  const list =
    engine === "custom" ? catalog.voices?.custom || [] : catalog.voices?.neural || [];
  if (engine === "custom" && !list.length) {
    opts.push(`<option value="">Import or paste a voice id</option>`);
  }
  for (const v of list) {
    opts.push(
      `<option value="${escapeHtml(v.id)}">${escapeHtml(v.label || v.id)}</option>`,
    );
  }
  if (want && !list.some((v) => v.id === want)) {
    opts.push(
      `<option value="${escapeHtml(want)}">${escapeHtml(want)}</option>`,
    );
  }
  els.ttsVoice.innerHTML = opts.join("");
  const fallback = engine === "custom" ? list[0]?.id || "" : "en-US-AriaNeural";
  els.ttsVoice.value = list.some((v) => v.id === want) ? want : want || fallback;
  if (!els.ttsVoice.value && list[0]) els.ttsVoice.value = list[0].id;
}

let ttsSaveTimer = 0;
function queueTtsSave(status) {
  const prefs = setSpeechPrefs(ttsFormPrefs());
  paintTtsReadouts(prefs);
  if (els.ttsStatus && status) els.ttsStatus.textContent = status;
  clearTimeout(ttsSaveTimer);
  ttsSaveTimer = window.setTimeout(() => {
    saveTtsPrefs().catch(() => {});
  }, 400);
}

async function saveTtsPrefs() {
  const prefs = setSpeechPrefs(ttsFormPrefs());
  paintTtsReadouts(prefs);
  if (els.ttsStatus) els.ttsStatus.textContent = "Saving…";
  try {
    const res = await fetch("/v1/settings/tts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(prefs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (els.ttsStatus) els.ttsStatus.textContent = "Saved · desk + overlay";
    return data.tts || prefs;
  } catch (err) {
    if (els.ttsStatus) els.ttsStatus.textContent = err.message || "Save failed";
    throw err;
  }
}

async function openTtsModal() {
  if (!els.ttsModal) return;
  els.ttsModal.hidden = false;
  document.body.style.overflow = "hidden";
  if (els.ttsStatus) els.ttsStatus.textContent = "";
  try {
    const [settings, catalog] = await Promise.all([
      api("/v1/settings"),
      loadTtsCatalog(true),
    ]);
    applyTtsByo(settings.ttsByo || catalog.byo);
    applyTtsPrefs(settings.tts || getSpeechPrefs());
    await fillTtsVoices(getSpeechPrefs().voice);
  } catch {
    applyTtsPrefs(getSpeechPrefs());
    fillTtsVoices(getSpeechPrefs().voice).catch(() => {});
  }
}

function closeTtsModal() {
  if (!els.ttsModal || els.ttsModal.hidden) return;
  stopSpeech();
  els.ttsModal.hidden = true;
  unlockBodyIfIdle();
}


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


Object.assign(window.__PT_DESK__, {
  loadTtsCatalog,
  fillTtsVoices,
  ttsFormPrefs,
  syncTtsByoPanel,
  applyTtsByo,
  paintTtsReadouts,
  applyTtsPrefs,
  queueTtsSave,
  saveTtsPrefs,
  openTtsModal,
  closeTtsModal,
});
