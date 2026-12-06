import { createHash, randomBytes } from "node:crypto";
import type { Address, Hex } from "viem";
import { NATIVE_PLS, getAsset } from "../config.js";

export type EmulatedTx = {
  hash: Hex;
  from: Address;
  to: Address;
  asset: Address;
  amountRaw: bigint;
  logIndex: number;
  blockNumber: number;
  timestamp: number;
  /** keccak line commit baked into the fake payment. */
  commit?: Hex;
};

/**
 * In-process PulseChain stand-in for local dual-UI demos.
 * Tracks token balances + fake transfer receipts. No RPC.
 */
class ChainEmulator {
  private balances = new Map<string, bigint>();
  private txs = new Map<string, EmulatedTx>();
  private blockNumber = 1_000_000;

  private key(address: string, asset: string): string {
    return `${address.toLowerCase()}:${asset.toLowerCase()}`;
  }

  getBalance(address: Address, asset: Address): bigint {
    return this.balances.get(this.key(address, asset)) ?? 0n;
  }

  /** Seed a demo wallet with spendable allowlisted assets. */
  faucet(address: Address): Record<string, string> {
    const grants: Record<string, string> = {};
    const seeds: { asset: Address; amount: bigint; symbol: string }[] = [
      { asset: NATIVE_PLS, amount: 10_000_000n * 10n ** 18n, symbol: "PLS" }, // 10M PLS
      {
        asset: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
        amount: 50_000n * 10n ** 8n,
        symbol: "HEX",
      },
      {
        asset: "0x15D38573d2feeb82e7ad5187aB8c1D52810B1f07",
        amount: 100_000n * 10n ** 6n,
        symbol: "USDC",
      },
      {
        asset: "0xA1077a294dDE1B09bB078844df40758a5D0f9a27",
        amount: 10_000_000n * 10n ** 18n,
        symbol: "WPLS",
      },
      {
        asset: "0x95B303987A60C71504D99Aa1b13B4DA07b0790ab",
        amount: 10_000_000n * 10n ** 18n,
        symbol: "PLSX",
      },
    ];
    for (const s of seeds) {
      const key = this.key(address, s.asset);
      const current = this.balances.get(key) ?? 0n;
      // Additive top-up so later deposits still work
      const next = current >= s.amount ? current : s.amount;
      this.balances.set(key, next);
      grants[s.symbol] = next.toString();
    }
    return grants;
  }

  /** Mint whatever is missing so `amountRaw` can transfer (demo only). */
  ensureFunds(address: Address, asset: Address, amountRaw: bigint): void {
    const key = this.key(address, asset);
    const current = this.balances.get(key) ?? 0n;
    if (current >= amountRaw) return;
    this.balances.set(key, amountRaw * 2n);
  }

  transfer(params: {
    from: Address;
    to: Address;
    asset: Address;
    amountRaw: bigint;
    commit?: Hex;
  }): EmulatedTx {
    if (!getAsset(params.asset)) {
      throw new Error("asset not allowlisted");
    }
    if (params.amountRaw <= 0n) {
      throw new Error("amount must be positive");
    }

    this.ensureFunds(params.from, params.asset, params.amountRaw);
    const fromBal = this.getBalance(params.from, params.asset);

    this.balances.set(this.key(params.from, params.asset), fromBal - params.amountRaw);
    const toBal = this.getBalance(params.to, params.asset);
    this.balances.set(this.key(params.to, params.asset), toBal + params.amountRaw);

    this.blockNumber += 1;
    const hash = (`0x${createHash("sha256")
      .update(randomBytes(32))
      .digest("hex")}`) as Hex;

    const tx: EmulatedTx = {
      hash,
      from: params.from.toLowerCase() as Address,
      to: params.to.toLowerCase() as Address,
      asset: params.asset.toLowerCase() as Address,
      amountRaw: params.amountRaw,
      logIndex: 0,
      blockNumber: this.blockNumber,
      timestamp: Math.floor(Date.now() / 1000),
      commit: params.commit,
    };
    this.txs.set(hash.toLowerCase(), tx);
    return tx;
  }

  getTx(hash: string): EmulatedTx | undefined {
    return this.txs.get(hash.toLowerCase());
  }

  snapshot(address: Address) {
    const out: { asset: string; symbol: string; balanceRaw: string }[] = [];
    for (const [k, bal] of this.balances) {
      if (!k.startsWith(address.toLowerCase() + ":")) continue;
      const asset = k.split(":")[1]!;
      const meta = getAsset(asset);
      out.push({
        asset,
        symbol: meta?.symbol ?? "???",
        balanceRaw: bal.toString(),
      });
    }
    return out;
  }
}

export const chainEmulator = new ChainEmulator();
