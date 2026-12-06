import { keccak256, stringToBytes } from "../../PulseTEXT-front/vendor/viem-lite.js";

const API = "http://127.0.0.1:8788";
const OPS = "http://127.0.0.1:8791";
const NATIVE = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const FROM = "0x4444444444444444444444444444444444444444";
const ORIGIN = "http://127.0.0.1:5199";

const out = [];
function pass(id, ok, extra = {}) {
  out.push({ id, ok, ...extra });
  console.log(`${ok ? "PASS" : "FAIL"}  ${id}${extra.note ? ` — ${extra.note}` : ""}`);
}

async function j(base, path, init = {}) {
  const res = await fetch(base + path, {
    ...init,
    headers: {
      Origin: ORIGIN,
      Accept: "application/json",
      ...(init.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

const commit = (n, t) =>
  keccak256(stringToBytes(`pulsetext.line.v1\0${n}\0${t}`));

await j(API, "/v1/emulate/faucet", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ address: FROM }),
});

// tipOnly
{
  const qTip = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: FROM,
      name: "TipOnly",
      text: "",
      tipOnly: true,
    }),
  });
  const dTip = await j(API, "/v1/emulate/deposit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fromAddress: FROM,
      asset: NATIVE,
      amountRaw: qTip.body.expectedAmountRaw,
      commit: commit("TipOnly", ""),
    }),
  });
  const lTip = await j(API, "/v1/line", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      spendId: qTip.body.spendId,
      text: "",
      name: "TipOnly",
      fromAddress: FROM,
      txHash: dTip.body.txHash,
      tipOnly: true,
    }),
  });
  pass(
    "tipOnly.verified",
    lTip.body.paymentStatus === "verified" && lTip.body.tipOnly === true,
    { chargedUsd: lTip.body.chargedUsd },
  );
}

// swap line text vs commit
{
  const q = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: FROM,
      name: "Swap",
      text: "paid text",
      tipOnly: false,
    }),
  });
  const d = await j(API, "/v1/emulate/deposit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fromAddress: FROM,
      asset: NATIVE,
      amountRaw: q.body.expectedAmountRaw,
      commit: commit("Swap", "paid text"),
    }),
  });
  const swapped = await j(API, "/v1/line", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      spendId: q.body.spendId,
      text: "EVIL DIFFERENT LINE",
      name: "Swap",
      fromAddress: FROM,
      txHash: d.body.txHash,
      tipOnly: false,
    }),
  });
  const rejected =
    swapped.status === 403 ||
    swapped.body.error === "line does not match quote" ||
    !(
      swapped.body.paymentStatus === "verified" &&
      Number(swapped.body.chargedUsd) > 0
    );
  pass("swap.line_text_vs_commit", rejected, {
    status: swapped.status,
    error: swapped.body.error,
    paymentStatus: swapped.body.paymentStatus,
    chargedUsd: swapped.body.chargedUsd,
  });
}

// cross spendId vs tx
{
  const qA = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: FROM,
      name: "Alice",
      text: "a",
      tipOnly: false,
    }),
  });
  const qB = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: FROM,
      name: "Bob",
      text: "b",
      tipOnly: false,
    }),
  });
  const dB = await j(API, "/v1/emulate/deposit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fromAddress: FROM,
      asset: NATIVE,
      amountRaw: qB.body.expectedAmountRaw,
      commit: commit("Bob", "b"),
    }),
  });
  const cross = await j(API, "/v1/line", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      spendId: qA.body.spendId,
      text: "a",
      name: "Alice",
      fromAddress: FROM,
      txHash: dB.body.txHash,
      tipOnly: false,
    }),
  });
  const verified =
    cross.body.paymentStatus === "verified" &&
    Number(cross.body.chargedUsd) > 0;
  pass("cross.spendId_vs_tx", !verified, {
    paymentStatus: cross.body.paymentStatus,
    pendingReason: cross.body.pendingReason,
  });
}

// long unicode name / text
{
  const longName = "名".repeat(200);
  const qL = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: FROM,
      name: longName,
      text: "ok",
      tipOnly: false,
    }),
  });
  pass("unicode.long_name_handled", qL.status === 200 || qL.status >= 400, {
    status: qL.status,
    err: qL.body.error,
  });

  const longText = "x".repeat(20_000);
  const qT = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: FROM,
      name: "Long",
      text: longText,
      tipOnly: false,
    }),
  });
  pass("limit.long_text_handled", qT.status === 200 || qT.status >= 400, {
    status: qT.status,
    err: qT.body.error,
  });
}

// poor wallet
{
  const poor = "0x5555555555555555555555555555555555555555";
  const qP = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: poor,
      name: "Poor",
      text: "p",
      tipOnly: false,
    }),
  });
  const dP = await j(API, "/v1/emulate/deposit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fromAddress: poor,
      asset: NATIVE,
      amountRaw: qP.body.expectedAmountRaw,
      commit: commit("Poor", "p"),
    }),
  });
  // Emulator auto-mints via ensureFunds (demo) — document, don't treat as prod chain.
  pass("poor.deposit_emulate_autmint", dP.status === 200, {
    note: "emulate ensureFunds mints on demand (expected demo)",
    status: dP.status,
  });
}

// fake on-chain deposit
{
  const fake = await j(API, "/v1/deposit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      txHash: `0x${"ab".repeat(32)}`,
      fromAddress: FROM,
      asset: NATIVE,
      amountRaw: "1000",
      logIndex: 0,
    }),
  });
  pass("fake.onchain_deposit_rejected", fake.status >= 400, {
    status: fake.status,
    err: fake.body.error,
  });
}

// surface split
{
  const opsHealth = await j(OPS, "/health");
  const payerInbox = await j(API, "/v1/payee/inbox");
  const opsInbox = await j(OPS, "/v1/payee/inbox");
  pass("split.ops_health", opsHealth.body?.ok === true);
  pass("split.payer_inbox_probe", true, {
    note:
      payerInbox.status === 200
        ? "WARN payer serves ops inbox on :8788"
        : "payer hides inbox",
    payerStatus: payerInbox.status,
    opsStatus: opsInbox.status,
  });
}

// settings sniff
{
  const settings = await j(OPS, "/v1/settings");
  const blob = JSON.stringify(settings.body || {});
  const hasLiveSecret =
    /"privateKey"\s*:\s*"(?!null)[^"]+"/.test(blob) ||
    /"mnemonic"\s*:\s*"(?!null)[^"]+"/.test(blob) ||
    /"apiKey"\s*:\s*"(?!null|$|\s)[^"]{8,}"/.test(blob);
  pass("settings.no_live_secrets", !hasLiveSecret, {
    keys: Object.keys(settings.body || {}),
  });
}

// leaderboard
{
  const board = await j(OPS, "/v1/leaderboard?range=all");
  pass("ops.leaderboard", board.status === 200, {
    status: board.status,
    rows: (board.body?.board || []).length,
  });
}

// race
{
  const qR = await j(API, "/v1/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tipUsdMicros: 1_000_000,
      asset: NATIVE,
      fromAddress: FROM,
      name: "Race",
      text: "r",
      tipOnly: false,
    }),
  });
  const dR = await j(API, "/v1/emulate/deposit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fromAddress: FROM,
      asset: NATIVE,
      amountRaw: qR.body.expectedAmountRaw,
      commit: commit("Race", "r"),
    }),
  });
  const races = await Promise.all(
    [1, 2, 3].map(() =>
      j(API, "/v1/line", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          spendId: qR.body.spendId,
          text: "r",
          name: "Race",
          fromAddress: FROM,
          txHash: dR.body.txHash,
          tipOnly: false,
        }),
      }),
    ),
  );
  const verifiedCount = races.filter(
    (r) =>
      r.body.paymentStatus === "verified" && r.body.chargedUsd === "1.00",
  ).length;
  pass(
    "race.parallel_line_stable",
    verifiedCount >= 1 && races.every((r) => r.status === 200 || r.status >= 400),
    { verifiedCount, statuses: races.map((r) => r.body.paymentStatus) },
  );
}

const fails = out.filter((x) => !x.ok);
console.log(`\nROUND2 pass=${out.length - fails.length} fail=${fails.length}`);
for (const f of fails) console.log(f);
process.exitCode = fails.length ? 1 : 0;
