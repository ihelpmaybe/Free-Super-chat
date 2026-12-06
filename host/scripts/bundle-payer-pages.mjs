/**
 * Bundle tip UI for GitHub Pages (static only — no desk, no secrets).
 * Output: dist/payer-pages/ + dist/pulsetext-payer-pages.zip
 *
 * Usage: node scripts/bundle-payer-pages.mjs
 * Optional: PULSETEXT_API=https://tips.yourdomain.com node scripts/bundle-payer-pages.mjs
 */
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "payer");
const outDir = join(root, "dist", "payer-pages");
const zipPath = join(root, "dist", "pulsetext-payer-pages.zip");

const FILES = [
  "index.html",
  "app.js",
  "speech.js",
  "styles.css",
  "board.html",
  "board.js",
];

function assertClean(text, file) {
  const hits = [];
  if (/@gmail\.|@outlook\.|@hotmail\.|@yahoo\.|users\.noreply\.github\.com/i.test(text)) {
    hits.push("personal identity");
  }
  if (/sk-[a-zA-Z0-9]{10,}/.test(text)) hits.push("api key shape");
  if (/RELAY_TOKEN\s*=\s*['\"]?[^\s'\"]{8,}/.test(text)) hits.push("relay token");
  // Real-looking EOAs (exclude native sentinel / all-same nibble demos)
  const addrs = text.match(/0x[a-fA-F0-9]{40}/g) || [];
  for (const a of addrs) {
    const low = a.toLowerCase();
    if (low === "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee") continue;
    if (/^0x([0-9a-f])\1{39}$/i.test(a)) continue; // 0x1111… demo
    if (/^0xe{40}$/i.test(a.replace(/^0x/i, "0x"))) continue;
    hits.push(`address ${a}`);
  }
  if (hits.length) {
    throw new Error(`${file} failed privacy check: ${hits.join(", ")}`);
  }
}

mkdirSync(join(root, "dist"), { recursive: true });
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

for (const name of FILES) {
  const from = join(src, name);
  if (!existsSync(from)) throw new Error(`missing ${name} — run npm run payer:sync first`);
  const raw = readFileSync(from, "utf8");
  assertClean(raw, name);
  copyFileSync(from, join(outDir, name));
}

const api = String(process.env.PULSETEXT_API || "")
  .trim()
  .replace(/\/+$/, "");
if (api && !/^https:\/\//i.test(api)) {
  throw new Error("PULSETEXT_API must be an https:// origin (no path required)");
}

const config = `// GitHub Pages / static host: REQUIRED — your VPS tip relay HTTPS origin.
// Example: "https://tips.yourdomain.com"
// Never put a wallet, secret, or personal URL here.
window.__PULSETEXT_API__ = ${JSON.stringify(api)};
`;
assertClean(config, "config.js");
writeFileSync(join(outDir, "config.js"), config);

const readme = `# PulseTEXT tip page (GitHub Pages)

Static tip UI only. No Ops desk. No wallets or secrets in this folder.

## Deploy

1. Upload **everything in this folder** to a public GitHub repo root.
2. Settings → Pages → Deploy from branch → \`main\` / \`/(root)\`.
3. Edit \`config.js\`:

\`\`\`js
window.__PULSETEXT_API__ = "https://tips.yourdomain.com";
\`\`\`

That must be **your VPS tip relay** HTTPS origin (\`/v1/assets\`, \`/v1/quote\`, \`/v1/line\`). See \`relay/README.md\` in the main PulseTEXT repo.

4. Stream PC desk → Settings:
   - Tip relay URL + token (same as the VPS)
   - Website origin = \`https://YOURUSER.github.io\`

Never put \`:8787\` (Ops) on the public internet.
`;
writeFileSync(join(outDir, "README.md"), readme);

// Zip via PowerShell on Windows, zip on unix
rmSync(zipPath, { force: true });
if (process.platform === "win32") {
  const ps = `Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zipPath}' -Force`;
  const r = spawnSync("powershell", ["-NoProfile", "-Command", ps], {
    encoding: "utf8",
  });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error("zip failed");
  }
} else {
  const r = spawnSync("zip", ["-r", "-q", zipPath, "."], {
    cwd: outDir,
    encoding: "utf8",
  });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error("zip failed");
  }
}

console.log(`payer Pages bundle → ${outDir}`);
console.log(`zip → ${zipPath}`);
console.log(
  api
    ? `config.js API → ${api}`
    : "config.js API empty — set PULSETEXT_API=… or edit config.js after unzip",
);
