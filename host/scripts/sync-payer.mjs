import { copyFileSync, existsSync, mkdirSync, cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "payer");
mkdirSync(dest, { recursive: true });

const files = [
  "index.html",
  "app.js",
  "speech.js",
  "styles.css",
  "board.html",
  "board.js",
];

for (const name of files) {
  copyFileSync(join(root, "public", name), join(dest, name));
}

mkdirSync(join(dest, "js"), { recursive: true });
copyFileSync(
  join(root, "public", "js", "payerChain.js"),
  join(dest, "js", "payerChain.js"),
);

const stylesSrc = join(root, "public", "styles");
const stylesDest = join(dest, "styles");
if (existsSync(stylesSrc)) {
  cpSync(stylesSrc, stylesDest, { recursive: true });
}

const configSrc = join(root, "public", "config.js");
const configDest = join(dest, "config.js");
if (!existsSync(configDest)) {
  copyFileSync(configSrc, configDest);
}

console.log(`payer/ synced · ${files.length} files (config.js kept if present)`);
