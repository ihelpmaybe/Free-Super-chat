import type { RelayPendingItem } from "./importTip.js";

export type RelayHeartbeatBody = {
  treasury: string;
  treasuryReady: boolean;
  chainId: number;
  oracle: string;
  quoteTtlSec?: number;
  assets: Array<{
    address: string;
    symbol: string;
    decimals: number;
    native: boolean;
    usdPerToken: number | null;
    priceSource: string;
    priceAsOf: number | null;
  }>;
};

function authHeaders(token: string): Record<string, string> {
  return {
    "content-type": "application/json",
    authorization: `Bearer ${token}`,
  };
}

function normalizeBase(url: string): string {
  return url.replace(/\/+$/, "");
}

function relayHttpError(
  operation: string,
  status: number,
  detail: string | undefined,
): Error {
  if (status === 401 || status === 403) {
    return new Error(
      "Relay token rejected — paste the token from this VPS into Ops Settings.",
    );
  }
  if (status === 404) {
    return new Error(
      "Relay endpoint not found — check the relay URL and deploy the current relay code.",
    );
  }
  if (status >= 500) {
    return new Error(
      `Relay ${operation} failed (HTTP ${status}) — check the relay service on the VPS.`,
    );
  }
  return new Error(detail || `Relay ${operation} failed (HTTP ${status})`);
}

/** Make Node fetch failures useful to the host without exposing the relay token. */
export function describeRelayError(error: unknown): string {
  const err = error instanceof Error ? error : new Error(String(error));
  const cause = err.cause as { code?: string } | undefined;
  const code = cause?.code || "";
  const message = err.message.toLowerCase();

  if (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    message.includes("timed out") ||
    message.includes("aborted")
  ) {
    return "Relay timed out — check the URL, HTTPS, and VPS firewall.";
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return "Relay DNS could not be found — check the relay URL.";
  }
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EHOSTUNREACH") {
    return "Relay cannot be reached — check the VPS, Caddy, and firewall.";
  }
  if (
    code.startsWith("CERT_") ||
    message.includes("certificate") ||
    message.includes("tls")
  ) {
    return "Relay HTTPS certificate failed — check Caddy and the relay domain.";
  }
  if (message === "fetch failed") {
    return "Relay cannot be reached — check the saved URL and VPS HTTPS.";
  }
  return err.message;
}

export async function pushHeartbeat(
  baseUrl: string,
  token: string,
  body: RelayHeartbeatBody,
): Promise<{ updatedAt: number }> {
  const res = await fetch(`${normalizeBase(baseUrl)}/v1/host/heartbeat`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    updatedAt?: number;
  };
  if (!res.ok) {
    throw relayHttpError("heartbeat", res.status, data.error);
  }
  return { updatedAt: Number(data.updatedAt || 0) };
}

export async function pullPending(
  baseUrl: string,
  token: string,
  limit = 50,
): Promise<RelayPendingItem[]> {
  const res = await fetch(
    `${normalizeBase(baseUrl)}/v1/host/pending?limit=${limit}`,
    {
      headers: authHeaders(token),
      signal: AbortSignal.timeout(15_000),
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    items?: RelayPendingItem[];
  };
  if (!res.ok) {
    throw relayHttpError("pending pull", res.status, data.error);
  }
  return (data.items || []).filter((i) => i?.txHash && i?.relayTipId);
}

export async function ackPending(
  baseUrl: string,
  token: string,
  ids: string[],
): Promise<number> {
  if (!ids.length) return 0;
  const res = await fetch(`${normalizeBase(baseUrl)}/v1/host/ack`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ ids }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    acked?: number;
  };
  if (!res.ok) {
    throw relayHttpError("acknowledgement", res.status, data.error);
  }
  return Number(data.acked || 0);
}
