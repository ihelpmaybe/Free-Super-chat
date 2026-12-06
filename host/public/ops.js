import {
  speakBrowser,
  stopSpeech,
  isSpeaking,
  listVoices,
  setSpeechPrefs,
  getSpeechPrefs,
} from "./speech.js";

/** Filled after desk peels mount. */
let pingOverlayCue = () => {};
let pingOverlayPeers = () => {};
let closeOverlayModal = () => {};
let openOverlayModal = async () => {};
let renderInbox = () => {};
let setTagVocab = () => {};
let openTagsModal = () => {};
let closeTagsModal = () => {};
let stopAir = async () => {};
let syncPlayButtons = () => {};
let saveOverlayPrefs = () => {};
let applyChainWatch = () => {};
let fillSettingsTreasury = () => {};
let fillSettingsPayer = () => {};
let fillSettingsTipRelay = () => {};
let applyTtsPrefs = () => {};
let applyTtsByo = () => {};
let openHowtoModal = () => {};
let closeHowtoModal = () => {};
let openSettingsModal = () => {};
let closeSettingsModal = () => {};
let openTtsModal = async () => {};
let closeTtsModal = () => {};
let openDeskDrawer = () => {};
let closeDeskDrawer = () => {};
let anyModalOpen = () => false;
let unlockBodyIfIdle = () => {};
let setStatusMessage = () => {};
let queueTtsSave = () => {};
let saveTtsPrefs = async () => {};
let loadTtsCatalog = async () => {};
let fillTtsVoices = async () => {};
let ttsFormPrefs = () => ({});
let syncTtsByoPanel = () => {};
let paintTtsReadouts = () => {};
let payerPublicUrl = () => "";
let payerMetaSnippet = () => "";
let payerIframeSnippet = () => "";
let copyText = async () => {};
let addPulseChainFromHowto = async () => {};
let ensurePulseChain = async () => {};

const els = {
  payeeMatch: document.getElementById("payeeMatch"),
  chainWatchLine: document.getElementById("chainWatchLine"),
  paidInLine: document.getElementById("paidInLine"),
  statAccounts: document.getElementById("statAccounts"),
  statSpends: document.getElementById("statSpends"),
  statSpent: document.getElementById("statSpent"),
  statUnauth: document.getElementById("statUnauth"),
  orphanLine: document.getElementById("orphanLine"),
  depositRows: document.getElementById("depositRows"),
  inbox: document.getElementById("inbox"),
  inboxSort: document.getElementById("inboxSort"),
  inboxTabVerified: document.getElementById("inboxTabVerified"),
  inboxTabUnverified: document.getElementById("inboxTabUnverified"),
  inboxVerifiedCount: document.getElementById("inboxVerifiedCount"),
  inboxUnverifiedCount: document.getElementById("inboxUnverifiedCount"),
  inboxTabHint: document.getElementById("inboxTabHint"),
  lineFilters: document.getElementById("lineFilters"),
  filterMeta: document.getElementById("filterMeta"),
  filterTagRow: document.getElementById("filterTagRow"),
  filterTagVal: document.getElementById("filterTagVal"),
  tagsBtn: document.getElementById("tagsBtn"),
  howtoBtnSettings: document.getElementById("howtoBtnSettings"),
  howtoBtn: document.getElementById("howtoBtn"),
  howtoBtnMenu: document.getElementById("howtoBtnMenu"),
  howtoModal: document.getElementById("howtoModal"),
  howtoModalClose: document.getElementById("howtoModalClose"),
  howtoOpenSettings: document.getElementById("howtoOpenSettings"),
  addPulseChainBtn: document.getElementById("addPulseChainBtn"),
  addPulseChainStatus: document.getElementById("addPulseChainStatus"),
  deskMenuBtn: document.getElementById("deskMenuBtn"),
  deskDrawer: document.getElementById("deskDrawer"),
  deskDrawerClose: document.getElementById("deskDrawerClose"),
  settingsBtn: document.getElementById("settingsBtn"),
  settingsModal: document.getElementById("settingsModal"),
  settingsModalClose: document.getElementById("settingsModalClose"),
  settingsTreasury: document.getElementById("settingsTreasury"),
  settingsTreasurySave: document.getElementById("settingsTreasurySave"),
  settingsTreasuryStatus: document.getElementById("settingsTreasuryStatus"),
  settingsPayerUrl: document.getElementById("settingsPayerUrl"),
  settingsPayerOrigin: document.getElementById("settingsPayerOrigin"),
  settingsPayerSave: document.getElementById("settingsPayerSave"),
  settingsPayerCopyMeta: document.getElementById("settingsPayerCopyMeta"),
  settingsPayerCopyIframe: document.getElementById("settingsPayerCopyIframe"),
  settingsPayerStatus: document.getElementById("settingsPayerStatus"),
  settingsPayerSnippet: document.getElementById("settingsPayerSnippet"),
  settingsTipRelayUrl: document.getElementById("settingsTipRelayUrl"),
  settingsTipRelayToken: document.getElementById("settingsTipRelayToken"),
  settingsTipRelaySave: document.getElementById("settingsTipRelaySave"),
  settingsTipRelayClear: document.getElementById("settingsTipRelayClear"),
  settingsTipRelayStatus: document.getElementById("settingsTipRelayStatus"),
  chainWatchBtn: document.getElementById("chainWatchBtn"),
  chainWatchToggle: document.getElementById("chainWatchToggle"),
  chainWatchHint: document.getElementById("chainWatchHint"),
  ttsBtn: document.getElementById("ttsBtn"),
  ttsModal: document.getElementById("ttsModal"),
  ttsModalClose: document.getElementById("ttsModalClose"),
  ttsEngine: document.getElementById("ttsEngine"),
  ttsVoice: document.getElementById("ttsVoice"),
  ttsVoiceId: document.getElementById("ttsVoiceId"),
  ttsByoPanel: document.getElementById("ttsByoPanel"),
  ttsByoProvider: document.getElementById("ttsByoProvider"),
  ttsByoBaseUrl: document.getElementById("ttsByoBaseUrl"),
  ttsByoModel: document.getElementById("ttsByoModel"),
  ttsByoKey: document.getElementById("ttsByoKey"),
  ttsByoKeyStatus: document.getElementById("ttsByoKeyStatus"),
  ttsByoSaveBtn: document.getElementById("ttsByoSaveBtn"),
  ttsByoClearBtn: document.getElementById("ttsByoClearBtn"),
  ttsImportAccountBtn: document.getElementById("ttsImportAccountBtn"),
  ttsImportJsonBtn: document.getElementById("ttsImportJsonBtn"),
  ttsExportJsonBtn: document.getElementById("ttsExportJsonBtn"),
  ttsImportFile: document.getElementById("ttsImportFile"),
  ttsRate: document.getElementById("ttsRate"),
  ttsPitch: document.getElementById("ttsPitch"),
  ttsVolume: document.getElementById("ttsVolume"),
  ttsRateVal: document.getElementById("ttsRateVal"),
  ttsPitchRow: document.getElementById("ttsPitchRow"),
  ttsPitchVal: document.getElementById("ttsPitchVal"),
  ttsVolVal: document.getElementById("ttsVolVal"),
  ttsPreviewBtn: document.getElementById("ttsPreviewBtn"),
  ttsSaveBtn: document.getElementById("ttsSaveBtn"),
  ttsStatus: document.getElementById("ttsStatus"),
  openOverlayBtn: document.getElementById("openOverlayBtn"),
  overlayCustomBtn: document.getElementById("overlayCustomBtn"),
  overlayModal: document.getElementById("overlayModal"),
  overlayModalClose: document.getElementById("overlayModalClose"),
  overlayBg: document.getElementById("overlayBg"),
  overlayPos: document.getElementById("overlayPos"),
  overlaySpeak: document.getElementById("overlaySpeak"),
  overlayHtml: document.getElementById("overlayHtml"),
  overlayCss: document.getElementById("overlayCss"),
  overlayUrlPreview: document.getElementById("overlayUrlPreview"),
  overlayOpenCustom: document.getElementById("overlayOpenCustom"),
  overlayCopyUrl: document.getElementById("overlayCopyUrl"),
  overlaySaveBtn: document.getElementById("overlaySaveBtn"),
  overlayTestBtn: document.getElementById("overlayTestBtn"),
  overlayTplSelect: document.getElementById("overlayTplSelect"),
  overlayTplName: document.getElementById("overlayTplName"),
  overlayTplSave: document.getElementById("overlayTplSave"),
  overlayTplLoad: document.getElementById("overlayTplLoad"),
  overlayTplDelete: document.getElementById("overlayTplDelete"),
  overlayTplExport: document.getElementById("overlayTplExport"),
  overlayTplImport: document.getElementById("overlayTplImport"),
  overlayTplFile: document.getElementById("overlayTplFile"),
  overlayCustomStatus: document.getElementById("overlayCustomStatus"),
  tagsModal: document.getElementById("tagsModal"),
  tagsModalClose: document.getElementById("tagsModalClose"),
  tagsModalTitle: document.getElementById("tagsModalTitle"),
  tagsModalHint: document.getElementById("tagsModalHint"),
  tagsModalStatus: document.getElementById("tagsModalStatus"),
  tagCreateForm: document.getElementById("tagCreateForm"),
  tagNameInput: document.getElementById("tagNameInput"),
  tagAddBtn: document.getElementById("tagAddBtn"),
  tagVocab: document.getElementById("tagVocab"),
  callerModal: document.getElementById("callerModal"),
  callerModalClose: document.getElementById("callerModalClose"),
  callerModalTitle: document.getElementById("callerModalTitle"),
  callerModalWallet: document.getElementById("callerModalWallet"),
  callerModalLines: document.getElementById("callerModalLines"),
  callerModalSpent: document.getElementById("callerModalSpent"),
  callerModalLast: document.getElementById("callerModalLast"),
  callerModalAkas: document.getElementById("callerModalAkas"),
  refreshPayeeBtn: document.getElementById("refreshPayeeBtn"),
  liveDot: document.getElementById("liveDot"),
};

/** @type {{ assets: any[], messages: any[], inboxTab: "verified" | "unverified", tags: any[], filterTagId: string, tagAssignSpendId: string | null, tagBusy: boolean, lastInboxIds: string, lastDepositFp: string, played: Set<string>, onAirId: string | null, treasury: string }} */
const state = {
  assets: [],
  messages: [],
  inboxTab: "verified",
  tags: [],
  filterTagId: "",
  tagAssignSpendId: null,
  tagBusy: false,
  lastInboxIds: "",
  lastDepositFp: "",
  played: new Set(JSON.parse(localStorage.getItem("pulsetext.played") || "[]")),
  onAirId: null,
  treasury: "",
};


function short(addr) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function when(sec) {
  return new Date(sec * 1000).toLocaleString();
}

async function api(path) {
  const res = await fetch(path);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || res.statusText);
  return json;
}

function assetSymbol(address) {
  const hit = state.assets.find((a) => a.address.toLowerCase() === address.toLowerCase());
  return hit?.symbol ?? short(address);
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function openCallerProfile(address) {
  if (!els.callerModal || !address) return;
  els.callerModal.hidden = false;
  document.body.style.overflow = "hidden";
  if (els.callerModalTitle) els.callerModalTitle.textContent = "Caller";
  if (els.callerModalWallet) els.callerModalWallet.textContent = address;
  if (els.callerModalLines) els.callerModalLines.textContent = "…";
  if (els.callerModalSpent) els.callerModalSpent.textContent = "…";
  if (els.callerModalLast) els.callerModalLast.textContent = "…";
  if (els.callerModalAkas) {
    els.callerModalAkas.innerHTML = `<p class="muted">Loading…</p>`;
  }
  try {
    const data = await api(`/v1/payee/callers/${encodeURIComponent(address)}`);
    if (els.callerModalTitle) {
      els.callerModalTitle.textContent = data.name || "Caller";
    }
    if (els.callerModalWallet) {
      els.callerModalWallet.textContent = data.address;
    }
    if (els.callerModalLines) {
      els.callerModalLines.textContent = String(data.lines ?? 0);
    }
    if (els.callerModalSpent) {
      els.callerModalSpent.textContent = `$${data.spentUsd ?? "0"}`;
    }
    if (els.callerModalLast) {
      els.callerModalLast.textContent = data.lastAt ? when(data.lastAt) : "—";
    }
    if (els.callerModalAkas) {
      const akas = Array.isArray(data.akas) ? data.akas : [];
      if (!akas.length) {
        els.callerModalAkas.innerHTML = `<p class="muted">No names yet</p>`;
      } else {
        els.callerModalAkas.innerHTML = akas
          .map(
            (a) =>
              `<div class="caller-aka-row">
                <span class="caller-aka-name">${escapeHtml(a.name)}</span>
                <span class="meta">${a.count}× · ${when(a.lastAt)}</span>
              </div>`,
          )
          .join("");
      }
    }
  } catch (err) {
    if (els.callerModalAkas) {
      els.callerModalAkas.innerHTML = `<p class="muted">${escapeHtml(err.message || "Could not load profile")}</p>`;
    }
  }
}

function closeCallerModal() {
  if (!els.callerModal || els.callerModal.hidden) return;
  els.callerModal.hidden = true;
  unlockBodyIfIdle();
}


function haltTts() {
  stopSpeech();
}


async function refreshPayee() {
  const [health, assets, data, inbox, settings] = await Promise.all([
    api("/health"),
    api("/v1/assets"),
    api("/v1/payee/overview"),
    api("/v1/payee/inbox"),
    api("/v1/settings"),
  ]);
  state.assets = assets.assets;
  els.paidInLine.textContent = `$${data.grossCreditedUsd}`;
  els.statAccounts.textContent = String(data.callerCount ?? data.accountCount);
  els.statSpends.textContent = String(data.inboxCount ?? data.spendCount);
  els.statSpent.textContent = `$${data.grossSpentUsd}`;
  if (els.statUnauth) {
    const n = Number(data.pendingInboxCount ?? 0);
    els.statUnauth.textContent = String(n);
    els.statUnauth.classList.toggle("is-alert", n > 0);
  }
  if (els.orphanLine) {
    const orphans = Number(data.orphanSpendCount || 0);
    els.orphanLine.hidden = orphans <= 0;
    els.orphanLine.textContent = orphans
      ? `${orphans} inbox line${orphans === 1 ? "" : "s"} have no matching tip`
      : "";
  }
  state.treasury = data.treasury || assets.treasury || health.treasury || "";
  fillSettingsTreasury();
  fillSettingsPayer(settings);
  fillSettingsTipRelay(settings);
  els.payeeMatch.textContent = health.emulate
    ? "Demo mode — tips are simulated"
    : "Callers pay the wallet in Settings";

  const watch = data.chainWatch || settings.chainWatch || health.chainWatch || {};
  applyChainWatch(watch, health.emulate);

  if (els.liveDot) {
    if (watch.enabled && watch.lastError) els.liveDot.textContent = "● watch";
    else if (watch.enabled && watch.watching) els.liveDot.textContent = "● live";
    else els.liveDot.textContent = health.emulate ? "● demo" : "● live";
  }

  setSpeechPrefs(settings.tts || settings.overlay?.tts || {});
  if (settings.overlay) {
    saveOverlayPrefs(settings.overlay);
    if (els.overlaySpeak) els.overlaySpeak.checked = Boolean(settings.overlay.speak);
  }
  if (els.ttsModal && !els.ttsModal.hidden) {
    applyTtsPrefs(settings.tts || getSpeechPrefs());
    applyTtsByo(settings.ttsByo);
  }
  if (inbox.tags) setTagVocab(inbox.tags);
  if ("air" in inbox) {
    state.onAirId = inbox.air?.spendId || null;
  }
  renderInbox(inbox.messages);

  const depFp = (data.recentDeposits || [])
    .map((d) => `${d.txHash || d.id || ""}:${d.creditUsd || ""}`)
    .join("|");
  if (depFp !== state.lastDepositFp) {
    state.lastDepositFp = depFp;
    els.depositRows.innerHTML = data.recentDeposits.length
      ? data.recentDeposits
          .map(
            (d) => `<tr>
            <td>${when(d.createdAt)}</td>
            <td class="mono">${short(d.fromAddress)}</td>
            <td>${assetSymbol(d.asset)}</td>
            <td>$${d.creditUsd}</td>
          </tr>`,
          )
          .join("")
      : `<tr><td colspan="4" class="muted">No tips yet</td></tr>`;
  }
}


// Desk peels (god-file split).
window.__PT_DESK__ = {
  els,
  state,
  api,
  escapeHtml,
  when,
  short,
  assetSymbol,
  haltTts,
  isSpeaking,
  stopSpeech,
  setSpeechPrefs,
  getSpeechPrefs,
  listVoices,
  speakBrowser,
  closeCallerModal,
  openCallerProfile,
};
await import("./js/deskSettings.js");
await import("./js/deskTts.js");
applyTtsPrefs = window.__PT_DESK__.applyTtsPrefs || applyTtsPrefs;
applyTtsByo = window.__PT_DESK__.applyTtsByo || applyTtsByo;
queueTtsSave = window.__PT_DESK__.queueTtsSave || queueTtsSave;
saveTtsPrefs = window.__PT_DESK__.saveTtsPrefs || saveTtsPrefs;
loadTtsCatalog = window.__PT_DESK__.loadTtsCatalog || loadTtsCatalog;
fillTtsVoices = window.__PT_DESK__.fillTtsVoices || fillTtsVoices;
ttsFormPrefs = window.__PT_DESK__.ttsFormPrefs || ttsFormPrefs;
syncTtsByoPanel = window.__PT_DESK__.syncTtsByoPanel || syncTtsByoPanel;
paintTtsReadouts = window.__PT_DESK__.paintTtsReadouts || paintTtsReadouts;
openTtsModal = window.__PT_DESK__.openTtsModal || openTtsModal;
closeTtsModal = window.__PT_DESK__.closeTtsModal || closeTtsModal;

const S = window.__PT_DESK__;
applyChainWatch = S.applyChainWatch || applyChainWatch;
fillSettingsTreasury = S.fillSettingsTreasury || fillSettingsTreasury;
fillSettingsPayer = S.fillSettingsPayer || fillSettingsPayer;
fillSettingsTipRelay = S.fillSettingsTipRelay || fillSettingsTipRelay;
openHowtoModal = S.openHowtoModal || openHowtoModal;
closeHowtoModal = S.closeHowtoModal || closeHowtoModal;
openSettingsModal = S.openSettingsModal || openSettingsModal;
closeSettingsModal = S.closeSettingsModal || closeSettingsModal;
openDeskDrawer = S.openDeskDrawer || openDeskDrawer;
closeDeskDrawer = S.closeDeskDrawer || closeDeskDrawer;
anyModalOpen = S.anyModalOpen || anyModalOpen;
unlockBodyIfIdle = S.unlockBodyIfIdle || unlockBodyIfIdle;
setStatusMessage = S.setStatusMessage || setStatusMessage;
payerPublicUrl = S.payerPublicUrl || payerPublicUrl;
payerMetaSnippet = S.payerMetaSnippet || payerMetaSnippet;
payerIframeSnippet = S.payerIframeSnippet || payerIframeSnippet;
copyText = S.copyText || copyText;
addPulseChainFromHowto = S.addPulseChainFromHowto || addPulseChainFromHowto;
ensurePulseChain = S.ensurePulseChain || ensurePulseChain;
await import("./js/deskInbox.js");
renderInbox = window.__PT_DESK__.renderInbox || renderInbox;
setTagVocab = window.__PT_DESK__.setTagVocab || setTagVocab;
openTagsModal = window.__PT_DESK__.openTagsModal || openTagsModal;
closeTagsModal = window.__PT_DESK__.closeTagsModal || closeTagsModal;
stopAir = window.__PT_DESK__.stopAir || stopAir;
syncPlayButtons = window.__PT_DESK__.syncPlayButtons || syncPlayButtons;
await import("./js/deskOverlay.js");
pingOverlayCue = window.__PT_DESK__.pingOverlayCue || pingOverlayCue;
pingOverlayPeers = window.__PT_DESK__.pingOverlayPeers || pingOverlayPeers;
closeOverlayModal = window.__PT_DESK__.closeOverlayModal || closeOverlayModal;
openOverlayModal = window.__PT_DESK__.openOverlayModal || openOverlayModal;
saveOverlayPrefs = window.__PT_DESK__.saveOverlayPrefs || saveOverlayPrefs;

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (els.overlayModal && !els.overlayModal.hidden) {
      e.preventDefault();
      closeOverlayModal();
      return;
    }
    if (els.howtoModal && !els.howtoModal.hidden) {
      e.preventDefault();
      closeHowtoModal();
      return;
    }
    if (els.callerModal && !els.callerModal.hidden) {
      e.preventDefault();
      closeCallerModal();
      return;
    }
    if (els.tagsModal && !els.tagsModal.hidden) {
      e.preventDefault();
      closeTagsModal();
      return;
    }
    if (els.ttsModal && !els.ttsModal.hidden) {
      e.preventDefault();
      closeTtsModal();
      return;
    }
    if (els.settingsModal && !els.settingsModal.hidden) {
      e.preventDefault();
      closeSettingsModal();
      return;
    }
    if (els.deskDrawer && !els.deskDrawer.hidden) {
      e.preventDefault();
      closeDeskDrawer();
      return;
    }
    if (isSpeaking()) {
      e.preventDefault();
      haltTts();
    }
    return;
  }
  // Space / S stops TTS when not typing in a field
  if (
    (e.key === "s" || e.key === "S") &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName) &&
    !e.target?.isContentEditable
  ) {
    if (isSpeaking()) {
      e.preventDefault();
      haltTts();
    }
  }
});

els.refreshPayeeBtn.addEventListener("click", () => {
  closeDeskDrawer();
  refreshPayee().catch((e) => {
    els.payeeMatch.textContent = e.message;
  });
});

refreshPayee().catch((e) => {
  els.payeeMatch.textContent = e.message;
});

setInterval(() => {
  refreshPayee().catch(() => {});
}, 2000);
