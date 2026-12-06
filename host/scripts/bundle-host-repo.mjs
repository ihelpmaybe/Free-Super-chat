/**
 * Bundle desk + relay for a separate GitHub "back / host" repo.
 * Output: dist/host-repo/ + dist/pulsetext-host.zip
 *
 * Does NOT include: .env, data/, node_modules/, dist build artifacts, secrets.
 * Tip-page-only GitHub Pages files still live in your front repo
 * (use: npm run payer:pages).
 *
 * Usage: node scripts/bundle-host-repo.mjs
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "dist", "host-repo");
const zipPath = join(root, "dist", "pulsetext-host.zip");

/** Paths relative to repo root to ship in the host/back repo. */
const INCLUDE = [
  ".env.example",
  ".gitconfig",
  ".githooks",
  ".gitignore",
  "README.md",
  "infra",
  "package.json",
  "package-lock.json",
  "payer",
  "public",
  "relay",
  "scripts",
  "src",
  "test",
  "tsconfig.json",
];

const SKIP_DIR_NAMES = new Set(["node_modules", "data", "dist", ".git"]);
const SKIP_FILE_NAMES = new Set([".env"]);

function walkCopy(from, to) {
  cpSync(from, to, {
    recursive: true,
    filter: (src) => {
      const base = src.split(/[/\\]/).pop() || "";
      if (SKIP_DIR_NAMES.has(base)) return false;
      if (SKIP_FILE_NAMES.has(base)) return false;
      if (base.endsWith(".sqlite") || base.endsWith(".sqlite-wal")) return false;
      return true;
    },
  });
}

function assertNoSecrets(dir) {
  const bad = [];
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const name of readdirSync(cur)) {
      const p = join(cur, name);
      if (statSync(p).isDirectory()) {
        if (SKIP_DIR_NAMES.has(name)) continue;
        stack.push(p);
        continue;
      }
      if (!/\.(ts|js|mjs|md|html|css|json|example|yml|sh|gitignore)$/i.test(name)) {
        continue;
      }
      // This file contains the scanner patterns themselves.
      if (name === "bundle-host-repo.mjs") continue;
      const text = readFileSync(p, "utf8");
      const rel = relative(outDir, p).replace(/\\/g, "/");
      const sk = "sk-" + "[a-zA-Z0-9]{20,}";
      const ghp = "ghp_" + "[A-Za-z0-9]{20,}";
      if (new RegExp(`\\b(${sk}|${ghp}|github_pat_)`).test(text)) {
        bad.push(`${rel}: api key shape`);
      }
      if (/RELAY_TOKEN\s*=\s*['"]?[a-f0-9]{32,}/i.test(text)) {
        bad.push(`${rel}: filled RELAY_TOKEN`);
      }
      // Live show infra — not docs placeholders like 203.0.113.x / YOURUSER
      if (
        /77\.42\.\d+\.\d+/.test(text) ||
        /ihelpmaybe/i.test(text) ||
        /0xd3396ce4782a/i.test(text)
      ) {
        bad.push(`${rel}: live host identity`);
      }
    }
  }
  if (bad.length) {
    throw new Error(`host bundle privacy check failed:\n- ${bad.join("\n- ")}`);
  }
}

mkdirSync(join(root, "dist"), { recursive: true });
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

for (const rel of INCLUDE) {
  const from = join(root, rel);
  if (!existsSync(from)) {
    throw new Error(`missing ${rel}`);
  }
  walkCopy(from, join(outDir, rel));
}

const uploadReadme = `# PulseTEXT host stack (desk + tip relay)

Upload **everything in this folder** to your **backend / host** GitHub repo.

This is **not** the public tip page. Callers use your separate Pages repo
(\`npm run payer:pages\` from a full checkout, or your front repo).

## Do not upload

- \`.env\` / secrets
- \`data/\` / \`*.sqlite\`
- \`node_modules/\`

## After upload

\`\`\`bash
npm install
cp .env.example .env
npm run dev          # desk on :8787
# VPS tip relay: see relay/README.md
\`\`\`

## Wire to tip page (front repo)

1. Tip page \`config.js\`: \`window.__PULSETEXT_API__ = "https://YOUR-RELAY";\`
2. Desk Settings: Tip relay URL + token, Website origin = Pages origin
`;

writeFileSync(join(outDir, "UPLOAD.md"), uploadReadme);

assertNoSecrets(outDir);

rmSync(zipPath, { force: true });
if (process.platform === "win32") {
  const ps = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zipPath}' -Force`,
    ],
    { stdio: "inherit" },
  );
  if (ps.status !== 0) process.exit(ps.status ?? 1);
} else {
  const z = spawnSync("zip", ["-r", zipPath, "."], {
    cwd: outDir,
    stdio: "inherit",
  });
  if (z.status !== 0) process.exit(z.status ?? 1);
}

console.log(`host repo folder → ${outDir}`);
console.log(`host repo zip    → ${zipPath}`);
console.log("Upload the folder contents (or unzip) into your backend GitHub repo.");
