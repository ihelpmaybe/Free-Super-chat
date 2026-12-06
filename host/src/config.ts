import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

/** Load .env into process.env if present (sync, best-effort). */
function hydrateDotEnv(): void {
  const envPath = resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  const raw = readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

hydrateDotEnv();

const envSchema = z.object({
  PORT: z.coerce.number().default(8787),
  HOST: z.string().default("127.0.0.1"),
  /** Public tip page + payer APIs only. 0 = off. */
  PAYER_PORT: z.coerce.number().default(8788),
  PAYER_HOST: z.string().default("127.0.0.1"),
  CHAIN_ID: z.coerce.number().default(369),
  RPC_URL: z.string().url().default("https://rpc.pulsechain.com"),
  TREASURY_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/)
    .default("0x0000000000000000000000000000000000000000"),
  ORACLE_MAX_AGE_SEC: z.coerce.number().int().positive().default(60),
  PULSEX_SUBGRAPH_URL: z
    .string()
    .url()
    .default("https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"),
  DATABASE_PATH: z.string().default("./data/pulsetext.sqlite"),
  /** Optional at-rest seal for inbox + API keys. Not a desk login. */
  OPS_SECRET: z.string().optional().default(""),
  /**
   * Public website origin(s) allowed to call payer APIs (comma-separated).
   * Empty = any origin. Hosts set this in /ops Settings after install.
   */
  PAYER_ORIGIN: z.string().optional().default(""),
  /** Local fake chain — no RPC. Off in production; 1 = wallet-free demo. */
  EMULATE_CHAIN: z
    .enum(["0", "1", "false", "true"])
    .default("0")
    .transform((v) => v === "1" || v === "true"),
});

export type Env = z.infer<typeof envSchema>;
const parsed = envSchema.parse(process.env);

/** Stable payee address used when emulation is on and treasury unset. */
export const EMU_TREASURY =
  "0x1111111111111111111111111111111111111111" as const;

export const env: Env = {
  ...parsed,
  TREASURY_ADDRESS:
    parsed.EMULATE_CHAIN &&
    parsed.TREASURY_ADDRESS.toLowerCase() ===
      "0x0000000000000000000000000000000000000000"
      ? EMU_TREASURY
      : parsed.TREASURY_ADDRESS,
};

/** Native PLS sentinel used in allowlist / deposits. */
export const NATIVE_PLS = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE" as const;

export type AllowlistedAsset = {
  address: `0x${string}`;
  symbol: string;
  decimals: number;
};

/**
 * Starting allowlist — liquid PulseChain assets.
 * Expand via admin later; never accept arbitrary tokens without liquidity checks.
 */
export const ALLOWLIST: AllowlistedAsset[] = [
  {
    address: NATIVE_PLS,
    symbol: "PLS",
    decimals: 18,
  },
  {
    // PulseX WPLS
    address: "0xA1077a294dDE1B09bB078844df40758a5D0f9a27",
    symbol: "WPLS",
    decimals: 18,
  },
  {
    // PulseX token (PLSX)
    address: "0x95B303987A60C71504D99Aa1b13B4DA07b0790ab",
    symbol: "PLSX",
    decimals: 18,
  },
  {
    // HEX on PulseChain (pHEX)
    address: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
    symbol: "HEX",
    decimals: 8,
  },
  {
    // Bridged USDC from Ethereum (bridge.pulsechain.com)
    address: "0x15D38573d2feeb82e7ad5187aB8c1D52810B1f07",
    symbol: "USDC",
    decimals: 6,
  },
];

export function getAsset(address: string): AllowlistedAsset | undefined {
  const normalized = address.toLowerCase();
  return ALLOWLIST.find((a) => a.address.toLowerCase() === normalized);
}
