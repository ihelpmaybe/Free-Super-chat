/** Inbox + tags + air — peeled from ops.js */
const {
  els,
  state,
  api,
  escapeHtml,
  when,
  openCallerProfile,
  unlockBodyIfIdle,
  speakBrowser,
  setSpeechPrefs,
  ttsFormPrefs,
} = window.__PT_DESK__;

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
    window.__PT_DESK__.pingOverlayCue?.({
      spendId: id,
      name: line?.name || "Caller",
      text: line?.text || "",
      amountUsd: line?.amountUsd || "",
      startedAt: now,
      until: now + AIR_HOLD_SEC,
    });
    window.__PT_DESK__.pingOverlayPeers?.("air");
  }

  // One voice only: desk TTS, or overlay/OBS if Overlay TTS is on — never both.
  const airId = id;
  const overlaySpeaks = Boolean(
    els.overlaySpeak?.checked ?? (window.__PT_DESK__.loadOverlayPrefs?.() || {}).speak,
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
  window.__PT_DESK__.haltTts?.();
  state.onAirId = null;
  syncPlayButtons();
  window.__PT_DESK__.pingOverlayCue?.(null);
  window.__PT_DESK__.pingOverlayPeers?.("air");
  try {
    await fetch("/v1/payee/air/clear", { method: "POST" });
  } catch {
    /* overlay poll will catch up */
  }
  window.__PT_DESK__.pingOverlayPeers?.("air");
}


Object.assign(window.__PT_DESK__, {
  savePlayed,
  setTagVocab,
  openTagsModal,
  closeTagsModal,
  renderInbox,
  syncPlayButtons,
  stopAir,
  rememberInboxFingerprint,
  listedMessages,
});
