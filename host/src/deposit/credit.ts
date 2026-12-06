import { env, getAsset } from "../config.js";
import { chainEmulator } from "../chain/emulator.js";
import { creditDeposit, getDepositByTxHash } from "../ledger/service.js";
import { assertFresh, getSpotUsd, rawToUsdMicros } from "../pricing/oracle.js";
import { discoverPaymentOnchain, verifyDepositOnchain } from "./verify.js";

export type SubmitDepositInput = {
  txHash: `0x${string}`;
  logIndex?: number;
  fromAddress: `0x${string}`;
  asset: `0x${string}`;
  amountRaw: string; // decimal string of wei/units
  /**
   * @deprecated Ignored on live PulseChain — every deposit is verified on-chain.
   * Kept for call-site compatibility (watcher / discover).
   */
  verified?: boolean;
};

/**
 * Record a tip only after it is confirmed on PulseChain (live mode).
 * Demo/emulate may skip RPC; production never trusts a skip flag.
 */
export async function submitDeposit(input: SubmitDepositInput) {
  let fromAddress = input.fromAddress;
  let assetAddr = input.asset;
  let amountRaw = BigInt(input.amountRaw);
  let logIndex = input.logIndex ?? 0;

  if (amountRaw <= 0n) {
    throw new Error("amount must be positive");
  }

  if (!env.EMULATE_CHAIN) {
    const checked = await verifyDepositOnchain({
      txHash: input.txHash,
      logIndex: input.logIndex,
      fromAddress,
      asset: assetAddr,
      amountRaw,
    });
    fromAddress = checked.fromAddress;
    assetAddr = checked.asset;
    amountRaw = checked.amountRaw;
    logIndex = checked.logIndex;
  }

  const asset = getAsset(assetAddr);
  if (!asset) {
    throw new Error("asset not allowlisted");
  }

  const spot = await getSpotUsd(asset.address, { requireLive: !env.EMULATE_CHAIN });
  if (spot.source === "pulsex") assertFresh(spot.asOf);

  const creditUsdMicros = rawToUsdMicros(amountRaw, asset.decimals, spot.usdPerToken);
  if (creditUsdMicros <= 0) {
    throw new Error("amount too small to value");
  }

  const result = creditDeposit({
    txHash: input.txHash,
    logIndex,
    fromAddress,
    asset: asset.address,
    amountRaw,
    creditUsdMicros,
    priceUsdPerToken: String(spot.usdPerToken),
  });

  return {
    ...result,
    asset: asset.symbol,
    priceUsdPerToken: spot.usdPerToken,
    priceSource: spot.source,
  };
}

/**
 * Ensure this tip is on record — live mode always re-checks PulseChain.
 * An existing DB row is never treated as verified until verifyDepositOnchain succeeds.
 */
export async function ensureDepositFromTx(input: {
  txHash: `0x${string}`;
  fromAddress: `0x${string}`;
}) {
  const existing = getDepositByTxHash(input.txHash);
  if (existing) {
    if (!env.EMULATE_CHAIN) {
      await verifyDepositOnchain({
        txHash: input.txHash,
        logIndex: existing.logIndex,
        fromAddress: existing.fromAddress as `0x${string}`,
        asset: existing.asset as `0x${string}`,
        amountRaw: BigInt(existing.amountRaw),
      });
    }
    return existing;
  }

  if (env.EMULATE_CHAIN) {
    const tx = chainEmulator.getTx(input.txHash);
    if (!tx) throw new Error("payment not found");
    if (tx.from.toLowerCase() !== input.fromAddress.toLowerCase()) {
      throw new Error("wallet does not match payment");
    }
    await submitDeposit({
      txHash: tx.hash,
      logIndex: tx.logIndex,
      fromAddress: tx.from,
      asset: tx.asset,
      amountRaw: tx.amountRaw.toString(),
      verified: true,
    });
    const credited = getDepositByTxHash(input.txHash);
    if (!credited) throw new Error("payment not found");
    return credited;
  }

  const found = await discoverPaymentOnchain({
    txHash: input.txHash,
    fromAddress: input.fromAddress,
  });
  await submitDeposit({
    txHash: found.txHash,
    logIndex: found.logIndex,
    fromAddress: found.fromAddress,
    asset: found.asset,
    amountRaw: found.amountRaw.toString(),
    verified: true,
  });
  const credited = getDepositByTxHash(input.txHash);
  if (!credited) throw new Error("payment not found");
  return credited;
}
