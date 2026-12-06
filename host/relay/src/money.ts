/** USD tip (micros) → minimum raw token amount at a spot price (ceil). */
export function usdMicrosToAmountRaw(
  tipUsdMicros: number,
  usdPerToken: number,
  decimals: number,
): bigint {
  const tip = Math.trunc(Number(tipUsdMicros));
  if (!Number.isFinite(tip) || tip <= 0) {
    throw new Error("tip must be positive");
  }
  if (!(usdPerToken > 0) || !Number.isFinite(usdPerToken)) {
    throw new Error("invalid spot price");
  }
  const priceMicrosPerToken = BigInt(Math.round(usdPerToken * 1_000_000));
  if (priceMicrosPerToken <= 0n) {
    throw new Error("spot price too small");
  }
  const scale = 10n ** BigInt(decimals);
  return (BigInt(tip) * scale + priceMicrosPerToken - 1n) / priceMicrosPerToken;
}

const MICROS_PER_USD = 1_000_000;
const MICROS_PER_CENT = 10_000;

export function formatUsdMicros(micros: number): string {
  const n = Number(micros);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  const cents = Math.round(n / MICROS_PER_CENT) * MICROS_PER_CENT;
  return (cents / MICROS_PER_USD).toFixed(2);
}
