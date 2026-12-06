import {
  speakBrowser,
  stopSpeech,
  isSpeaking,
  listVoices,
  setSpeechPrefs,
  getSpeechPrefs,
} from "./speech.js";

/** Filled after js/deskOverlay.js mounts. */
let pingOverlayCue = () => {};
let pingOverlayPeers = () => {};
let closeOverlayModal = () => {};
let openOverlayModal = async () => {};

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

const INBOX_SORT_KEY = "pulsetext.inboxSort";
const INBOX_SORTS = new Set(["newest", "oldest", "tip-desc", "tip-asc"]);

function readInboxSort() {
  const raw = localStorage.getItem(INBOX_SORT_KEY);
  if (raw && INBOX_SORTS.has(raw)) return raw;
  return "newest";
}

function writeInboxSort(value) {
  if (!INBOX_SORTS.has(value)) return;
  localStorage.setItem(INBOX_SORT_KEY, value);
}

function applyInboxSortPreference() {
  if (!els.inboxSort) return;
  els.inboxSort.value = readInboxSort();
}

function savePlayed() {
  localStorage.setItem("pulsetext.played", JSON.stringify([...state.played]));
}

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

function messageAmount(m) {
  const n = Number(m.amountUsd);
  return Number.isFinite(n) ? n : 0;
}

function syncFilterLabels() {
  if (els.filterTagVal) {
    const hit = state.tags.find((t) => t.id === state.filterTagId);
    els.filterTagVal.textContent = hit ? hit.name : "any";
  }
}

function isVerifiedMessage(m) {
  return (m?.paymentStatus || "verified") !== "not_verified";
}

function listedMessages() {
  const tagId = state.filterTagId;
  let rows = state.messages.filter((m) =>
    state.inboxTab === "unverified" ? !isVerifiedMessage(m) : isVerifiedMessage(m),
  );
  if (tagId) {
    rows = rows.filter((m) => (m.tags || []).some((t) => t.id === tagId));
  }
  const sort = els.inboxSort?.value || "newest";
  rows.sort((a, b) => {
    if (sort === "tip-asc") return messageAmount(a) - messageAmount(b);
    if (sort === "tip-desc") return messageAmount(b) - messageAmount(a);
    if (sort === "oldest") return (a.createdAt || 0) - (b.createdAt || 0);
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
  return rows;
}

function paintFilterMeta(shown) {
  if (!els.filterMeta) return;
  const inTab = state.messages.filter((m) =>
    state.inboxTab === "unverified" ? !isVerifiedMessage(m) : isVerifiedMessage(m),
  ).length;
  if (!inTab) {
    els.filterMeta.textContent = "";
    return;
  }
  if (!state.filterTagId) {
    els.filterMeta.textContent = `${inTab} line${inTab === 1 ? "" : "s"}`;
    return;
  }
  els.filterMeta.textContent =
    shown === inTab
      ? `${shown} line${shown === 1 ? "" : "s"}`
      : `Showing ${shown} of ${inTab}`;
}

function tagChipStyle(color) {
  if (!color) return "";
  return ` style="--tag-color:${escapeHtml(color)}"`;
}

function lineTagsHtml(m) {
  if (!state.tags.length) {
    return `<div class="msg-tags"><span class="msg-tags-empty muted small">No tags yet</span></div>`;
  }
  const onById = new Map((m.tags || []).map((t) => [t.id, t]));
  const chips = state.tags
    .map((t) => {
      const assigned = onById.get(t.id);
      if (!assigned) {
        return `<button type="button" class="tag-chip is-off" data-spend-id="${escapeHtml(m.id)}" data-tag-id="${escapeHtml(t.id)}" title="Click to tag">${escapeHtml(t.name)}</button>`;
      }
      const ai = assigned.source === "ai" ? " is-ai" : "";
      return `<button type="button" class="tag-chip is-on${ai}" data-spend-id="${escapeHtml(m.id)}" data-tag-id="${escapeHtml(t.id)}" title="Selected — click to clear"${tagChipStyle(t.color)}>${escapeHtml(t.name)}</button>`;
    })
    .join("");
  return `<div class="msg-tags">${chips}</div>`;
}

function renderTagVocab() {
  if (!els.tagVocab) return;
  if (!state.tags.length) {
    els.tagVocab.innerHTML = `<p class="muted small">No tags yet — invent your own</p>`;
  } else {
    els.tagVocab.innerHTML = state.tags
      .map(
        (t) =>
          `<span class="tag-chip is-on tag-vocab-item"${tagChipStyle(t.color)}>
            <span>${escapeHtml(t.name)}</span>
            <button type="button" class="tag-del" data-tag-id="${escapeHtml(t.id)}" aria-label="Delete ${escapeHtml(t.name)}" title="Delete">×</button>
          </span>`,
      )
      .join("");
  }
  renderTagFilter();
}

function renderTagFilter() {
  if (!els.filterTagRow) return;
  const allOn = !state.filterTagId ? " is-on" : "";
  const chips = [
    `<button type="button" class="tag-filter-chip${allOn}" data-tag-id="">any</button>`,
    ...state.tags.map((t) => {
      const on = state.filterTagId === t.id ? " is-on" : "";
      return `<button type="button" class="tag-filter-chip${on}" data-tag-id="${escapeHtml(t.id)}"${tagChipStyle(t.color)}>${escapeHtml(t.name)}</button>`;
    }),
  ];
  els.filterTagRow.innerHTML = chips.join("");
}

function setTagVocab(tags) {
  state.tags = Array.isArray(tags) ? tags : [];
  if (state.filterTagId && !state.tags.some((t) => t.id === state.filterTagId)) {
    state.filterTagId = "";
  }
  renderTagVocab();
  syncFilterLabels();
  if (els.tagsBtn) {
    const n = state.tags.length;
    els.tagsBtn.textContent = n ? `Tags (${n})` : "Tags";
  }
}

function openTagsModal() {
  if (!els.tagsModal) return;
  state.tagAssignSpendId = null;
  els.tagsModal.hidden = false;
  document.body.style.overflow = "hidden";
  if (els.tagsModalTitle) els.tagsModalTitle.textContent = "Tags";
  if (els.tagsModalHint) {
    els.tagsModalHint.textContent =
      "Create tags here. On each line, tap a gray chip to select it.";
  }
  if (els.tagsModalStatus) els.tagsModalStatus.textContent = "";
  renderTagVocab();
  queueMicrotask(() => els.tagNameInput?.focus());
}

function closeTagsModal() {
  if (!els.tagsModal || els.tagsModal.hidden) return;
  els.tagsModal.hidden = true;
  state.tagAssignSpendId = null;
  unlockBodyIfIdle();
}

function mergeInboxTags(incoming) {
  if (!Array.isArray(incoming)) return;
  const byId = new Map(incoming.map((m) => [m.id, m]));
  for (const m of state.messages) {
    const next = byId.get(m.id);
    if (next) m.tags = next.tags || [];
  }
}

async function toggleLineTag(spendId, tagId) {
  if (state.tagBusy || !spendId || !tagId) return;
  state.tagBusy = true;
  try {
    const res = await fetch(`/v1/payee/inbox/${encodeURIComponent(spendId)}/tags`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tagId, toggle: true }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    const hit = state.messages.find((m) => m.id === spendId);
    if (hit) hit.tags = data.tags || [];
    if (data.added) {
      try {
        const inbox = await api("/v1/payee/inbox");
        if (inbox.tags) setTagVocab(inbox.tags);
        mergeInboxTags(inbox.messages);
      } catch {
        /* keep local tags */
      }
    }
    state.lastInboxIds = "";
    renderInbox();
  } catch (err) {
    const msg = err.message || "Could not update tags";
    if (els.tagsModalStatus && els.tagsModal && !els.tagsModal.hidden) {
      els.tagsModalStatus.textContent = msg;
    } else {
      alert(msg);
    }
  } finally {
    state.tagBusy = false;
  }
}

function inboxFingerprint(shown) {
  const list = shown || listedMessages();
  return [
    `tab:${state.inboxTab}`,
    `sort:${els.inboxSort?.value || "newest"}`,
    `tag:${state.filterTagId}`,
    `air:${state.onAirId || ""}`,
    ...list.map(
      (m) =>
        `${m.id}:${m.paymentStatus || "verified"}:${m.amountUsdMicros ?? m.amountUsd ?? ""}:${(m.tags || []).map((t) => `${t.id}:${t.source}`).join("|")}`,
    ),
  ].join(",");
}

function rememberInboxFingerprint(shown) {
  state.lastInboxIds = inboxFingerprint(shown);
}

function syncInboxTabUi() {
  const verified = state.inboxTab === "verified";
  const verifiedCount = state.messages.filter(isVerifiedMessage).length;
  const unverifiedCount = state.messages.length - verifiedCount;
  els.inboxTabVerified?.classList.toggle("is-on", verified);
  els.inboxTabUnverified?.classList.toggle("is-on", !verified);
  if (els.inboxTabVerified) els.inboxTabVerified.setAttribute("aria-selected", verified ? "true" : "false");
  if (els.inboxTabUnverified) {
    els.inboxTabUnverified.setAttribute("aria-selected", verified ? "false" : "true");
  }
  if (els.lineFilters) els.lineFilters.hidden = false;
  if (els.inboxTabHint) {
    els.inboxTabHint.textContent = verified
      ? "Checked on PulseChain — success, show wallet, amount, sender, and line commit."
      : "Waiting for PulseChain confirmation. Same card flips to VERIFIED / PAID when the tip clears.";
  }
  if (els.inboxVerifiedCount) {
    els.inboxVerifiedCount.textContent = String(verifiedCount);
  }
  if (els.inboxUnverifiedCount) {
    els.inboxUnverifiedCount.textContent = String(unverifiedCount);
  }
}

function paintInboxEmpty() {
  if (!els.inbox) return;
  if (els.inbox.querySelector(".msg")) return;
  if (!listedMessages().length) {
    els.inbox.innerHTML =
      state.inboxTab === "unverified"
        ? `<p class="muted">No unverified messages</p>`
        : `<p class="muted">No on-chain verified lines yet — waiting for callers…</p>`;
    return;
  }
  els.inbox.innerHTML = `<p class="muted">No lines with this tag.</p>`;
}

function renderInbox(messages) {
  if (Array.isArray(messages)) {
    state.messages = messages;
    syncFilterLabels();
  }

  syncInboxTabUi();

  const shown = listedMessages();
  paintFilterMeta(shown.length);

  const ids = inboxFingerprint(shown);
  if (ids === state.lastInboxIds) {
    syncPlayButtons();
    return;
  }
  state.lastInboxIds = ids;

  const inTab = state.messages.filter((m) =>
    state.inboxTab === "unverified" ? !isVerifiedMessage(m) : isVerifiedMessage(m),
  );
  if (!inTab.length) {
    els.inbox.innerHTML =
      state.inboxTab === "unverified"
        ? `<p class="muted">No unverified messages</p>`
        : `<p class="muted">No on-chain verified lines yet — waiting for callers…</p>`;
    return;
  }

  if (!shown.length) {
    els.inbox.innerHTML = `<p class="muted">No lines with this tag.</p>`;
    return;
  }

  els.inbox.innerHTML = shown
    .map((m) => {
      const played = state.played.has(m.id);
      const live = Boolean(state.onAirId && state.onAirId === m.id);
      const name = m.name || "Caller";
      const lineText = (m.text || "").trim();
      const tipOnly = Boolean(m.tipOnly) || !(m.text || "").trim();
      const spoken = tipOnly ? name : `${name}. ${lineText}`;
      const tagsHtml = lineTagsHtml(m);
      const paid = isVerifiedMessage(m);
      const statusHtml = paid
        ? `<span class="pay-status is-paid" title="Checked on PulseChain">VERIFIED / PAID</span>`
        : `<span class="pay-status is-not-paid" title="Not confirmed on PulseChain">NOT VERIFIED</span>`;
      return `<article class="msg${played ? " is-played" : ""}${live ? " is-on-air" : ""}${tipOnly ? " is-tip" : ""}${paid ? "" : " is-unverified"}" data-id="${escapeHtml(m.id)}" data-from="${escapeHtml(m.from || "")}" data-payment-status="${paid ? "verified" : "not_verified"}">
          <div class="msg-body">
            <header class="msg-head">
              <span class="caller-line">
                <button type="button" class="caller-name caller-profile-btn" data-from="${escapeHtml(m.from || "")}" title="Open customer profile">${escapeHtml(name)}</button>
                ${statusHtml}
                ${tipOnly ? `<span class="tip-pill">tip</span>` : ""}
              </span>
              <span class="msg-actions">
                <span class="msg-amount">$${m.amountUsd}</span>
                <button type="button" class="btn primary play-btn${live ? " is-stop" : ""}" data-id="${escapeHtml(m.id)}" data-spoken="${escapeHtml(spoken)}">
                  ${live ? "Stop" : played ? "Play again" : "Play on air"}
                </button>
                <button type="button" class="msg-archive" data-id="${escapeHtml(m.id)}" aria-label="Archive" title="Archive">×</button>
              </span>
            </header>
            <p class="msg-text">${tipOnly ? `<span class="muted">No message — tip only</span>` : escapeHtml(lineText)}</p>
            ${tagsHtml}
            <span class="msg-stamp">${when(m.createdAt)}${played ? " · played" : ""}</span>
          </div>
        </article>`;
    })
    .join("");
  syncPlayButtons();
}

function setInboxTab(tab) {
  const next = tab === "unverified" ? "unverified" : "verified";
  if (state.inboxTab === next) return;
  state.inboxTab = next;
  state.lastInboxIds = "";
  renderInbox();
}

function onLineFilterInput() {
  if (els.inboxSort) writeInboxSort(els.inboxSort.value);
  syncFilterLabels();
  state.lastInboxIds = "";
  renderInbox();
}

els.inboxSort?.addEventListener("change", onLineFilterInput);

applyInboxSortPreference();

els.inboxTabVerified?.addEventListener("click", () => setInboxTab("verified"));
els.inboxTabUnverified?.addEventListener("click", () => setInboxTab("unverified"));

els.filterTagRow?.addEventListener("click", (e) => {
  const btn = e.target.closest(".tag-filter-chip");
  if (!btn) return;
  state.filterTagId = btn.getAttribute("data-tag-id") || "";
  renderTagFilter();
  syncFilterLabels();
  state.lastInboxIds = "";
  renderInbox();
});

els.tagCreateForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.tagBusy) return;
  const name = (els.tagNameInput?.value || "").trim();
  if (!name) return;
  state.tagBusy = true;
  if (els.tagAddBtn) els.tagAddBtn.disabled = true;
  try {
    const res = await fetch("/v1/payee/tags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    setTagVocab(data.tags);
    if (els.tagNameInput) els.tagNameInput.value = "";
    state.lastInboxIds = "";
    renderInbox();
    if (els.tagsModalStatus) els.tagsModalStatus.textContent = `Added “${name}”`;
  } catch (err) {
    const msg = err.message || "Could not create tag";
    if (els.tagsModalStatus) els.tagsModalStatus.textContent = msg;
    else alert(msg);
  } finally {
    state.tagBusy = false;
    if (els.tagAddBtn) els.tagAddBtn.disabled = false;
  }
});

els.tagVocab?.addEventListener("click", async (e) => {
  const del = e.target.closest(".tag-del");
  if (!del) return;
  e.preventDefault();
  e.stopPropagation();
  if (state.tagBusy) return;
  const id = del.getAttribute("data-tag-id");
  if (!id) return;
  state.tagBusy = true;
  try {
    const res = await fetch(`/v1/payee/tags/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    setTagVocab(data.tags);
    for (const m of state.messages) {
      m.tags = (m.tags || []).filter((t) => t.id !== id);
    }
    state.lastInboxIds = "";
    renderInbox();
    if (els.tagsModalStatus) els.tagsModalStatus.textContent = "Tag deleted";
  } catch (err) {
    const msg = err.message || "Could not delete tag";
    if (els.tagsModalStatus) els.tagsModalStatus.textContent = msg;
    else alert(msg);
  } finally {
    state.tagBusy = false;
  }
});

els.inbox.addEventListener("click", async (e) => {
  const profileBtn = e.target.closest(".caller-profile-btn");
  if (profileBtn) {
    e.preventDefault();
    e.stopPropagation();
    const from = profileBtn.getAttribute("data-from");
    if (from) openCallerProfile(from);
    return;
  }

  const tagBtn = e.target.closest(".tag-chip[data-spend-id]");
  if (tagBtn) {
    e.preventDefault();
    e.stopPropagation();
    const spendId = tagBtn.getAttribute("data-spend-id");
    const tagId = tagBtn.getAttribute("data-tag-id");
    await toggleLineTag(spendId, tagId);
    return;
  }

  const archiveBtn = e.target.closest(".msg-archive");
  if (archiveBtn) {
    e.preventDefault();
    e.stopPropagation();
    const id = archiveBtn.getAttribute("data-id");
    if (!id) return;
    const card = archiveBtn.closest(".msg");
    try {
      const res = await fetch(`/v1/payee/inbox/${encodeURIComponent(id)}/archive`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.statusText);
      state.messages = state.messages.filter((m) => m.id !== id);
      state.played.delete(id);
      savePlayed();
      if (state.onAirId === id) await stopAir();
      rememberInboxFingerprint();
      paintFilterMeta(listedMessages().length);
      if (els.statSpends) {
        const n = Number(els.statSpends.textContent);
        if (Number.isFinite(n) && n > 0) els.statSpends.textContent = String(n - 1);
      }
      if (card) {
        card.classList.add("is-archiving");
        setTimeout(() => {
          card.remove();
          paintInboxEmpty();
        }, 220);
      } else {
        paintInboxEmpty();
      }
    } catch (err) {
      alert(err.message || "Could not archive");
    }
    return;
  }

  const btn = e.target.closest(".play-btn");
  if (!btn) return;
  const id = btn.getAttribute("data-id");
  const spoken = btn.getAttribute("data-spoken") || "";

  if (id && state.onAirId === id) {
    stopAir().catch(() => {});
    return;
  }

  // Overlay stays up while TTS runs; fallback hold is only a safety net.
  const AIR_HOLD_SEC = 90;
  const AIR_LINGER_MS = 500;
  if (id) {
    fetch(`/v1/payee/inbox/${encodeURIComponent(id)}/air`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ holdSec: AIR_HOLD_SEC }),
    }).catch(() => {});
    state.onAirId = id;
    syncPlayButtons();
    const line = (state.messages || []).find((m) => m.id === id);
    const now = Math.floor(Date.now() / 1000);
    pingOverlayCue({
      spendId: id,
      name: line?.name || "Caller",
      text: line?.text || "",
      amountUsd: line?.amountUsd || "",
      startedAt: now,
      until: now + AIR_HOLD_SEC,
    });
    pingOverlayPeers("air");
  }

  // One voice only: desk TTS, or overlay/OBS if Overlay TTS is on — never both.
  const airId = id;
  const overlaySpeaks = Boolean(
    els.overlaySpeak?.checked ?? loadOverlayPrefs().speak,
  );
  if (overlaySpeaks) {
    // Overlay speaks; clear air when the hold ends (no desk audio).
    window.setTimeout(() => {
      if (airId && state.onAirId === airId) stopAir().catch(() => {});
    }, AIR_HOLD_SEC * 1000);
  } else {
    speakBrowser(spoken, setSpeechPrefs(ttsFormPrefs()))
      .then(async () => {
        if (airId && state.onAirId !== airId) return;
        await new Promise((r) => setTimeout(r, AIR_LINGER_MS));
        if (airId && state.onAirId !== airId) return;
        if (airId) await stopAir();
      })
      .catch((err) => {
        alert(err.message || "Could not play");
      });
  }

  if (id) {
    state.played.add(id);
    savePlayed();
    const card = btn.closest(".msg");
    if (card) {
      card.classList.add("is-played");
      const stamp = card.querySelector(".msg-stamp");
      if (stamp && !stamp.textContent.includes("played")) {
        stamp.textContent = `${stamp.textContent} · played`;
      }
    }
    syncPlayButtons();
  }
});

function haltTts() {
  stopSpeech();
}

function playLabel(id) {
  if (state.onAirId && state.onAirId === id) return "Stop";
  if (state.played.has(id)) return "Play again";
  return "Play on air";
}

function syncPlayButtons() {
  document.querySelectorAll(".msg[data-id]").forEach((card) => {
    const id = card.getAttribute("data-id");
    const live = Boolean(id && state.onAirId === id);
    card.classList.toggle("is-on-air", live);
    const btn = card.querySelector(".play-btn");
    if (!btn) return;
    btn.classList.toggle("is-stop", live);
    btn.textContent = playLabel(id);
  });
}

async function stopAir() {
  haltTts();
  state.onAirId = null;
  syncPlayButtons();
  pingOverlayCue(null);
  pingOverlayPeers("air");
  try {
    await fetch("/v1/payee/air/clear", { method: "POST" });
  } catch {
    /* overlay poll will catch up */
  }
  pingOverlayPeers("air");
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

function applyChainWatch(watch, emulate) {
  const enabled = Boolean(watch?.enabled);
  if (els.chainWatchToggle && document.activeElement !== els.chainWatchToggle) {
    els.chainWatchToggle.checked = enabled;
  }
  if (els.chainWatchBtn) {
    els.chainWatchBtn.classList.toggle("is-live", enabled);
    els.chainWatchBtn.disabled = false;
    if (!enabled) els.chainWatchBtn.textContent = "Watch PulseChain";
    else if (watch.lastError) els.chainWatchBtn.textContent = "Watch error";
    else els.chainWatchBtn.textContent = "Watching";
  }
  if (els.chainWatchHint) {
    if (!enabled) els.chainWatchHint.textContent = "Off";
    else if (watch.lastError) els.chainWatchHint.textContent = watch.lastError;
    else if (watch.watching && watch.headBlock) {
      els.chainWatchHint.textContent = `On · block ${Number(watch.headBlock).toLocaleString()}`;
    } else els.chainWatchHint.textContent = "On";
  }
  if (els.chainWatchLine) {
    if (!enabled) {
      els.chainWatchLine.textContent = "Chain watch off — tap Watch PulseChain";
    } else if (watch.lastError) {
      els.chainWatchLine.textContent = `Chain watch · ${watch.lastError}`;
    } else if (watch.watching && watch.headBlock) {
      const head = Number(watch.headBlock).toLocaleString();
      const scanned = watch.scannedBlock
        ? ` · synced ${Number(watch.scannedBlock).toLocaleString()}`
        : "";
      els.chainWatchLine.textContent = `Watching PulseChain · block ${head}${scanned}`;
    } else if (emulate) {
      els.chainWatchLine.textContent = "Chain watch on · waiting for a live show wallet";
    } else {
      els.chainWatchLine.textContent = "Chain watch starting…";
    }
  }
}

async function setChainWatchEnabled(on) {
  if (els.chainWatchBtn) {
    els.chainWatchBtn.disabled = true;
    els.chainWatchBtn.textContent = on ? "Starting…" : "Stopping…";
  }
  if (els.chainWatchHint) els.chainWatchHint.textContent = on ? "Starting…" : "Off";
  try {
    const res = await fetch("/v1/settings/chain-watch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: on }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    applyChainWatch(data.chainWatch || { enabled: data.chainWatchEnabled }, false);
  } catch (err) {
    if (els.chainWatchToggle) els.chainWatchToggle.checked = !on;
    if (els.chainWatchBtn) {
      els.chainWatchBtn.disabled = false;
      els.chainWatchBtn.textContent = on ? "Watch PulseChain" : "Watching";
    }
    if (els.chainWatchHint) els.chainWatchHint.textContent = err.message || "Failed";
    if (els.chainWatchLine) els.chainWatchLine.textContent = err.message || "Watch failed";
  }
}

els.chainWatchBtn?.addEventListener("click", () => {
  const on = !els.chainWatchBtn.classList.contains("is-live");
  setChainWatchEnabled(on);
});

els.chainWatchToggle?.addEventListener("change", () => {
  setChainWatchEnabled(Boolean(els.chainWatchToggle.checked));
});


function anyModalOpen() {
  return (
    (els.tagsModal && !els.tagsModal.hidden) ||
    (els.callerModal && !els.callerModal.hidden) ||
    (els.overlayModal && !els.overlayModal.hidden) ||
    (els.ttsModal && !els.ttsModal.hidden) ||
    (els.settingsModal && !els.settingsModal.hidden) ||
    (els.howtoModal && !els.howtoModal.hidden) ||
    (els.deskDrawer && !els.deskDrawer.hidden)
  );
}

const PULSECHAIN_ADD = {
  chainId: "0x171",
  chainName: "PulseChain",
  nativeCurrency: { name: "Pulse", symbol: "PLS", decimals: 18 },
  rpcUrls: ["https://rpc.pulsechain.com"],
  blockExplorerUrls: ["https://scan.pulsechain.com"],
};

const INTERNET_MONEY_URL = "https://internetmoney.io/";
const NO_WALLET_MSG =
  "No wallet found. Get Internet Money, then come back.";

const PULSECHAIN_PLACES = [
  { label: "Bridge", href: "https://bridge.pulsechain.com/" },
  { label: "PulseX", href: "https://app.pulsex.com/" },
  { label: "ChangeNOW", href: "https://changenow.io/currencies/pulse" },
  {
    label: "Getting started",
    href: "https://go.pulsechain.wiki/getting-started/getting-started",
  },
];
const NEED_PULSECHAIN_MSG =
  "Need PulseChain / PLS? Pick a place below, then come back.";

function appendLinkedPlaces(el, places) {
  places.forEach((p, i) => {
    if (i) el.append(document.createTextNode(" · "));
    const a = document.createElement("a");
    a.href = p.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = p.label;
    el.append(a);
  });
}

function setStatusMessage(el, message) {
  if (!el) return;
  const msg = String(message ?? "");
  if (/no wallet found/i.test(msg) && /internet money/i.test(msg)) {
    el.replaceChildren();
    el.append(document.createTextNode("No wallet found. Get "));
    const a = document.createElement("a");
    a.href = INTERNET_MONEY_URL;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "Internet Money";
    el.append(a);
    el.append(document.createTextNode(", then come back."));
    return;
  }
  if (
    /need pulsechain/i.test(msg) ||
    /need pls/i.test(msg) ||
    /could not add pulsechain/i.test(msg) ||
    /unrecognized chain|unknown chain|not added|4902/i.test(msg)
  ) {
    el.replaceChildren();
    el.append(document.createTextNode("Need PulseChain / PLS? "));
    appendLinkedPlaces(el, PULSECHAIN_PLACES);
    el.append(document.createTextNode(" — then come back."));
    return;
  }
  el.textContent = msg;
}

async function ensurePulseChain() {
  const eth = window.ethereum;
  if (!eth) throw new Error(NO_WALLET_MSG);
  const chainId = await eth.request({ method: "eth_chainId" });
  if (parseInt(chainId, 16) === 369) return;
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: PULSECHAIN_ADD.chainId }],
    });
  } catch (err) {
    const missing =
      err?.code === 4902 ||
      /unrecognized|not added|unknown chain/i.test(String(err?.message || ""));
    if (!missing) {
      const rejected =
        err?.code === 4001 ||
        /reject|denied|cancel/i.test(String(err?.message || ""));
      throw new Error(
        rejected
          ? NEED_PULSECHAIN_MSG
          : err?.message || NEED_PULSECHAIN_MSG,
      );
    }
    try {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [PULSECHAIN_ADD],
      });
    } catch (addErr) {
      throw new Error(addErr?.message || NEED_PULSECHAIN_MSG);
    }
  }
}

async function addPulseChainFromHowto() {
  const status = els.addPulseChainStatus;
  setStatusMessage(status, "Check your wallet…");
  try {
    if (!window.ethereum) {
      throw new Error(NO_WALLET_MSG);
    }
    try {
      await window.ethereum.request({ method: "eth_requestAccounts" });
    } catch {
      /* some wallets allow add-chain without unlocking first */
    }
    await ensurePulseChain();
    setStatusMessage(status, "PulseChain is in your wallet");
  } catch (err) {
    setStatusMessage(status, err?.message || NEED_PULSECHAIN_MSG);
  }
}

function openHowtoModal() {
  if (!els.howtoModal) return;
  els.howtoModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeHowtoModal() {
  if (!els.howtoModal || els.howtoModal.hidden) return;
  els.howtoModal.hidden = true;
  unlockBodyIfIdle();
}

function fillSettingsTreasury(force = false) {
  if (!els.settingsTreasury || !state.treasury) return;
  if (!force && document.activeElement === els.settingsTreasury) return;
  els.settingsTreasury.value = state.treasury;
}

function payerPublicUrl() {
  return (els.settingsPayerUrl?.value || "").trim().replace(/\/+$/, "");
}

function fillSettingsPayer(settings, force = false) {
  const payer = settings?.payer || {};
  if (els.settingsPayerUrl && (force || document.activeElement !== els.settingsPayerUrl)) {
    els.settingsPayerUrl.value = payer.publicUrl || "";
  }
  if (els.settingsPayerOrigin && (force || document.activeElement !== els.settingsPayerOrigin)) {
    els.settingsPayerOrigin.value = payer.origin || "";
  }
}

function fillSettingsTipRelay(settings, force = false) {
  const tipRelay = settings?.tipRelay || {};
  if (
    els.settingsTipRelayUrl &&
    (force || document.activeElement !== els.settingsTipRelayUrl)
  ) {
    els.settingsTipRelayUrl.value = tipRelay.url || "";
  }
  if (els.settingsTipRelayToken && force) {
    els.settingsTipRelayToken.value = "";
    els.settingsTipRelayToken.placeholder = tipRelay.tokenSet
      ? "•••• saved (leave blank to keep)"
      : "paste token";
  }
  if (els.settingsTipRelayStatus) {
    if (tipRelay.configured) {
      const st = tipRelay.status || {};
      if (st.lastError) {
        els.settingsTipRelayStatus.textContent = `Needs attention · ${st.lastError}`;
      } else if (st.lastOkAt) {
        els.settingsTipRelayStatus.textContent =
          `On · desk pulls from VPS · last sync ${when(st.lastOkAt)}`;
      } else {
        els.settingsTipRelayStatus.textContent =
          "Connecting · desk is checking the VPS relay";
      }
    } else if (tipRelay.url || tipRelay.tokenSet) {
      els.settingsTipRelayStatus.textContent = "Need both URL and token";
    } else {
      els.settingsTipRelayStatus.textContent = "";
    }
  }
}

function payerMetaSnippet(url) {
  return `<meta name="pulsetext-api" content="${url}" />`;
}

function payerIframeSnippet(url) {
  return `<iframe src="${url}/" title="PulseTEXT" style="width:100%;min-height:720px;border:0"></iframe>`;
}

async function copyText(label, text) {
  if (!text) throw new Error("Save a public tip URL first");
  await navigator.clipboard.writeText(text);
  if (els.settingsPayerStatus) els.settingsPayerStatus.textContent = `Copied · ${label}`;
  if (els.settingsPayerSnippet) {
    els.settingsPayerSnippet.hidden = false;
    els.settingsPayerSnippet.textContent = text;
  }
}

/** @type {{ engines?: any[], voices?: { neural?: any[], custom?: any[] }, byo?: any } | null} */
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

function openSettingsModal() {
  if (!els.settingsModal) return;
  closeDeskDrawer();
  els.settingsModal.hidden = false;
  document.body.style.overflow = "hidden";
  fillSettingsTreasury(true);
  if (els.settingsTreasuryStatus) els.settingsTreasuryStatus.textContent = "";
  if (els.settingsPayerStatus) els.settingsPayerStatus.textContent = "";
  if (els.settingsTipRelayStatus) {
    /* keep last paint until refresh fills */
  }
  api("/v1/settings")
    .then((settings) => {
      fillSettingsPayer(settings, true);
      fillSettingsTipRelay(settings, true);
    })
    .catch(() => {});
}

function openDeskDrawer() {
  if (!els.deskDrawer) return;
  els.deskDrawer.hidden = false;
  els.deskMenuBtn?.setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
  requestAnimationFrame(() => els.deskDrawer?.classList.add("is-open"));
}

function closeDeskDrawer() {
  if (!els.deskDrawer || els.deskDrawer.hidden) return;
  els.deskDrawer.classList.remove("is-open");
  els.deskMenuBtn?.setAttribute("aria-expanded", "false");
  window.setTimeout(() => {
    if (!els.deskDrawer || els.deskDrawer.classList.contains("is-open")) return;
    els.deskDrawer.hidden = true;
    unlockBodyIfIdle();
  }, 200);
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

function closeSettingsModal() {
  if (!els.settingsModal || els.settingsModal.hidden) return;
  els.settingsModal.hidden = true;
  unlockBodyIfIdle();
}

function unlockBodyIfIdle() {
  if (!anyModalOpen()) document.body.style.overflow = "";
}


// Overlay + settings/TTS click wiring live in js/deskOverlay.js (god-file peel).
window.__PT_DESK__ = {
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
};
await import("./js/deskOverlay.js");
pingOverlayCue = window.__PT_DESK__.pingOverlayCue || pingOverlayCue;
pingOverlayPeers = window.__PT_DESK__.pingOverlayPeers || pingOverlayPeers;
closeOverlayModal = window.__PT_DESK__.closeOverlayModal || closeOverlayModal;
openOverlayModal = window.__PT_DESK__.openOverlayModal || openOverlayModal;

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
