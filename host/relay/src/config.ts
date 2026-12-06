import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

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
  PORT: z.coerce.number().default(8790),
  HOST: z.string().default("0.0.0.0"),
  RELAY_TOKEN: z.string().min(16, "RELAY_TOKEN must be at least 16 chars"),
  DATABASE_PATH: z.string().default("./data/relay.sqlite"),
  PAYER_ORIGIN: z.string().optional().default(""),
});

export const env = envSchema.parse(process.env);
