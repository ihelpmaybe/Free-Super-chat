import { createHash } from "node:crypto";

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Money in/out snaps to cents. 1_000_000 micros = $1.00. */
export const MICROS_PER_USD = 1_000_000;
export const MICROS_PER_CENT = 10_000;

export function roundUsdMicrosToCents(micros: number): number {
  const n = Number(micros);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n / MICROS_PER_CENT) * MICROS_PER_CENT;
}

export function formatUsdMicros(micros: number): string {
  return (roundUsdMicrosToCents(micros) / MICROS_PER_USD).toFixed(2);
}
