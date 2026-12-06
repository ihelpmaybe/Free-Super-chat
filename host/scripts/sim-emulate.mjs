import { keccak256, toBytes } from "viem";
import { writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:8788";
const DESK = "http://127.0.0.1:8787";
const PAYER = "0x2222222222222222222222222222222222222222";
const NAME = "SimCaller";
const TEXT = "simulation tip hello show";
const TIP = 3_000_000;
const log = [];

function commit(name, text) {
  return keccak256(
    toBytes(`pulsetext.line.v1\0${name.trim()}\0${text.trim()}`),
  );
}

async function api(base, path, init) {
  const res = await fetch(base + path, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${path} ${res.status} ${JSON.stringify(body)}`);
  }
  return body;
}

try {
  const health = await api(BASE, "/health");
  log.push({ step: 1, health: { emulate: health.emulate, treasury: health.treasury } });

  const assets = await api(BASE, "/v1/assets");
  const pls = assets.assets.find((a) => a.native) || assets.assets[0];
  log.push({ step: 2, asset: { symbol: pls.symbol, address: pls.address } });

  await api(BASE, "/v1/emulate/faucet", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: PAYER }),
  });
  log.push({ step: 3, faucet: "ok" });

  const quote = await api(BASE, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: TIP,
      asset: pls.address,
      fromAddress: PAYER,
      name: NAME,
      text: TEXT,
    }),
  });
  log.push({
    step: 4,
    quote: {
      spendId: quote.spendId,
      expectedAmountRaw: quote.expectedAmountRaw,
      tipUsd: quote.tipUsd,
    },
  });

  const paid = await api(BASE, "/v1/emulate/deposit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fromAddress: PAYER,
      asset: quote.expectedAsset,
      amountRaw: quote.expectedAmountRaw,
      commit: commit(NAME, TEXT),
    }),
  });
  log.push({
    step: 5,
    paid: { txHash: paid.txHash, creditUsd: paid.creditUsd },
  });

  const line = await api(BASE, "/v1/line", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      spendId: quote.spendId,
      fromAddress: PAYER,
      txHash: paid.txHash,
      name: NAME,
      text: TEXT,
    }),
  });
  log.push({
    step: 6,
    line: {
      spendId: line.spendId,
      paymentStatus: line.paymentStatus,
      chargedUsd: line.chargedUsd,
      pendingReason: line.pendingReason ?? null,
    },
  });

  const inbox = await api(DESK, "/v1/payee/inbox");
  const hit = (inbox.messages || []).find((m) => m.id === quote.spendId);
  log.push({
    step: 7,
    opsCard: hit
      ? {
          id: hit.id,
          paymentStatus: hit.paymentStatus,
          name: hit.name,
          text: hit.text,
          amountUsd: hit.amountUsd,
        }
      : null,
  });

  const verified = (inbox.messages || []).filter(
    (m) => m.paymentStatus !== "not_verified",
  ).length;
  const unverified = (inbox.messages || []).filter(
    (m) => m.paymentStatus === "not_verified",
  ).length;
  log.push({ step: 8, counts: { verified, not_verified: unverified } });
  log.push({ ok: true });
} catch (err) {
  log.push({ ok: false, error: err instanceof Error ? err.message : String(err) });
}

writeFileSync("data/sim-result.json", JSON.stringify(log, null, 2));
console.log(JSON.stringify(log, null, 2));
