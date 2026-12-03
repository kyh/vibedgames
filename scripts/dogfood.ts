import { spawnSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

const run = (cmd: string, args: string[], cwd = ROOT) => {
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit" });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

console.log("→ building vg CLI");

run("pnpm", ["--filter", "vibedgames", "build"]);

console.log("→ linking vg globally (points at apps/cli/dist)");

run("npm", ["link"], path.join(ROOT, "apps/cli"));

run("node", [path.join(ROOT, "scripts/skills-sync.ts")]);

const which = spawnSync("sh", ["-c", "command -v vg"], { encoding: "utf-8" });
const vgPath = which.stdout?.trim();

console.log();

console.log("✓ done.");

console.log(`  vg → ${vgPath || "not on PATH — run it as 'node apps/cli/dist/index.js'"}`);

console.log();

console.log("Edits to skills/* and apps/cli/src/* are live (rebuild CLI with 'pnpm dev:cli').");
