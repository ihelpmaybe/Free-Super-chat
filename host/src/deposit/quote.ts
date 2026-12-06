import { getAsset, env } from "../config.js";
import {
  assertFresh,
  getSpotUsd,
  usdMicrosToAmountRaw,
} from "../pricing/oracle.js";
import { formatUsdMicros, sha256Hex } from "../pricing/tts.js";
import { createQuotedSpend } from "../ledger/service.js";

/** How long a freshly issued quote remains the preferred pay amount. */
export const QUOTE_TTL_SEC = 300;

export type PaymentQuote = {
  spendId: string;
  expectedAsset: string;
  expectedAmountRaw: string;
  quotedAt: number;
  quoteExpiresAt: number;
  tipUsdMicros: number;
  tipUsd: string;
  symbol: string;
  decimals: number;
  priceUsdPerToken: number;
  priceSource: string;
};

/**
 * Server-side tip quote: freeze required base-unit amount from current oracle price.
 * Caller must pay expectedAmountRaw (or more); later price moves do not rewrite the quote.
 */
export async function issuePaymentQuote(input: {
  tipUsdMicros: number;
  asset: `0x${string}`;
  fromAddress: `0x${string}`;
  name: string;
  text: string;
}): Promise<PaymentQuote> {
  const tip = Math.trunc(Number(input.tipUsdMicros));
  if (!Number.isFinite(tip) || tip <= 0) {
    throw new Error("Enter a dollar tip");
  }
  const meta = getAsset(input.asset);
  if (!meta) throw new Error("asset not allowlisted");

  const spot = await getSpotUsd(meta.address, {
    requireLive: !env.EMULATE_CHAIN,
  });
  if (spot.source === "pulsex") assertFresh(spot.asOf);

  const amountRaw = usdMicrosToAmountRaw(tip, spot.usdPerToken, meta.decimals);
  if (amountRaw <= 0n) throw new Error("tip too small for this coin");

  const quotedAt = Math.floor(Date.now() / 1000);
  const quoteExpiresAt = quotedAt + QUOTE_TTL_SEC;
  const text = String(input.text ?? "").trim();
  const name = String(input.name ?? "").trim() || "Caller";

  const { spendId } = createQuotedSpend({
    fromAddress: input.fromAddress,
    name,
    text,
    textSha256: sha256Hex(text),
    expectedAsset: meta.address,
    expectedAmountRaw: amountRaw.toString(),
    quotedAt,
    quoteExpiresAt,
  });

  return {
    spendId,
    expectedAsset: meta.address.toLowerCase(),
    expectedAmountRaw: amountRaw.toString(),
    quotedAt,
    quoteExpiresAt,
    tipUsdMicros: tip,
    tipUsd: formatUsdMicros(tip),
    symbol: meta.symbol,
    decimals: meta.decimals,
    priceUsdPerToken: spot.usdPerToken,
    priceSource: spot.source,
  };
}
