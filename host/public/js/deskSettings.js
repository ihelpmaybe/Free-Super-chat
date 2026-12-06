/** Settings / TTS / howto / chain watch — peeled from ops.js */
const {
  els,
  state,
  api,
  speakBrowser,
  setSpeechPrefs,
  getSpeechPrefs,
  listVoices,
  isSpeaking,
  haltTts,
} = window.__PT_DESK__;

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

function closeSettingsModal() {
  if (!els.settingsModal || els.settingsModal.hidden) return;
  els.settingsModal.hidden = true;
  unlockBodyIfIdle();
}

function unlockBodyIfIdle() {
  if (!anyModalOpen()) document.body.style.overflow = "";
}



/* Click wiring moved from deskOverlay */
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


Object.assign(window.__PT_DESK__, {
  applyChainWatch,
  setChainWatchEnabled,
  anyModalOpen,
  unlockBodyIfIdle,
  setStatusMessage,
  openSettingsModal,
  closeSettingsModal,
  openHowtoModal,
  closeHowtoModal,
  openDeskDrawer,
  closeDeskDrawer,
  fillSettingsTreasury,
  fillSettingsPayer,
  fillSettingsTipRelay,
  payerPublicUrl,
  payerMetaSnippet,
  payerIframeSnippet,
  copyText,
  addPulseChainFromHowto,
  ensurePulseChain,
});
