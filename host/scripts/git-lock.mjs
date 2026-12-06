import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

if (!existsSync(join(root, ".git"))) {
  process.exit(0);
}

function git(args) {
  execFileSync("git", args, { cwd: root, stdio: "inherit" });
}

git(["config", "--local", "include.path", "../.gitconfig"]);
git(["config", "--local", "core.hooksPath", ".githooks"]);
git(["config", "--local", "user.useConfigOnly", "true"]);

console.log("PulseTEXT git lock on · local identity only · personal email blocked");
