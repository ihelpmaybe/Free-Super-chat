import type { Hex } from "viem";
import { keccak256, toBytes } from "viem";
import { NATIVE_PLS, env } from "../config.js";
import { chainEmulator } from "../chain/emulator.js";
import { pulseClient } from "../chain/rpc.js";

/** keccak256(utf8 "pulsetext.line.v1\0name\0text") — baked into the payment tx. */
export function lineCommitHex(name: string, text: string): Hex {
  const n = String(name ?? "").trim();
  const t = String(text ?? "").trim();
  return keccak256(toBytes(`pulsetext.line.v1\0${n}\0${t}`));
}

const TRANSFER_SELECTOR = "a9059cbb";

export function commitFromTxInput(
  input: string | undefined | null,
  kind: "native" | "erc20",
): Hex | null {
  const hex = (input || "0x").toLowerCase().replace(/^0x/, "");
  if (kind === "native") {
    if (hex.length === 64) return `0x${hex}`;
    return null;
  }
  // transfer(address,uint256) = 4+32+32 bytes, plus 32-byte commit
  if (hex.length === 200 && hex.startsWith(TRANSFER_SELECTOR)) {
    return `0x${hex.slice(-64)}`;
  }
  return null;
}

export async function readPaymentCommit(input: {
  txHash: `0x${string}`;
  asset: string;
}): Promise<Hex | null> {
  if (env.EMULATE_CHAIN) {
    return chainEmulator.getTx(input.txHash)?.commit ?? null;
  }
  const tx = await pulseClient.getTransaction({ hash: input.txHash });
  const kind =
    input.asset.toLowerCase() === NATIVE_PLS.toLowerCase() ? "native" : "erc20";
  return commitFromTxInput(tx.input, kind);
}

export async function assertLineMatchesPayment(input: {
  txHash: string;
  asset: string;
  name: string;
  text: string;
}): Promise<void> {
  const expected = lineCommitHex(input.name, input.text);
  const found = await readPaymentCommit({
    txHash: input.txHash as `0x${string}`,
    asset: input.asset,
  });
  if (!found || found.toLowerCase() !== expected.toLowerCase()) {
    throw new Error("line does not match payment");
  }
}
