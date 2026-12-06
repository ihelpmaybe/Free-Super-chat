/**
 * Must run before any src imports — config/db read env at module load.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "pulsetext-mf-"));
process.env.EMULATE_CHAIN = "1";
process.env.DATABASE_PATH = join(dir, "test.sqlite");
process.env.OPS_SECRET = "test-ops-secret-message-first";
process.env.TREASURY_ADDRESS = "0x1111111111111111111111111111111111111111";
