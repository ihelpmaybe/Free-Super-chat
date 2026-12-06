/** PulseChain wallet helpers — peeled from app.js */

export const PULSECHAIN = {
  id: 369,
  name: "PulseChain",
  nativeCurrency: { name: "Pulse", symbol: "PLS", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.pulsechain.com"] } },
};

export const PULSECHAIN_ADD = {
  chainId: "0x171",
  chainName: "PulseChain",
  nativeCurrency: { name: "Pulse", symbol: "PLS", decimals: 18 },
  rpcUrls: ["https://rpc.pulsechain.com"],
  blockExplorerUrls: ["https://scan.pulsechain.com"],
};

export const INTERNET_MONEY_URL = "https://internetmoney.io/";
export const NO_WALLET_MSG =
  "No wallet found. Get Internet Money, then come back.";

/** Where callers can get onto PulseChain / pick up PLS. */
export const PULSECHAIN_PLACES = [
  { label: "Bridge", href: "https://bridge.pulsechain.com/" },
  { label: "PulseX", href: "https://app.pulsex.com/" },
  { label: "ChangeNOW", href: "https://changenow.io/currencies/pulse" },
  {
    label: "Getting started",
    href: "https://go.pulsechain.wiki/getting-started/getting-started",
  },
];
export const NEED_PULSECHAIN_MSG =
  "Need PulseChain / PLS? Pick a place below, then come back.";

export function appendLinkedPlaces(el, places) {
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

/** Status text; turns wallet / PulseChain help into real links. */
export function setStatusMessage(el, message) {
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

export async function ensurePulseChain() {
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
        rejected ? NEED_PULSECHAIN_MSG : err?.message || NEED_PULSECHAIN_MSG,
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
