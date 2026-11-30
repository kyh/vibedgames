import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { CLAUDE_SKILLS_LEFT_OUT } from "../apps/web/src/lib/claude-skills.ts";
import { checkSkillRefs, reportSkillRefs } from "./check-skill-refs.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.join(ROOT, "plugins", "vibedgames");
const OPENAI_MANIFESTS = new Set(["mcp.json", "plugin.json"]);

const [outArg] = process.argv.slice(2);

if (outArg === undefined) {
  console.error("Usage: node scripts/build-claude-plugin.ts <out-dir>");
  process.exit(2);
}

const out = path.resolve(outArg);
const dest = path.join(out, "plugins", "vibedgames-claude");
const leftOut = new Set(CLAUDE_SKILLS_LEFT_OUT);

const keep = (file: string) => {
  const [top = "", second = ""] = path.relative(SOURCE, file).split(path.sep);

  if (OPENAI_MANIFESTS.has(top)) {
    return false;
  }

  return !(top === "skills" && leftOut.has(second));
};

rmSync(dest, { force: true, recursive: true });

cpSync(SOURCE, dest, { filter: keep, recursive: true });

const manifestPath = path.join(dest, ".claude-plugin", "plugin.json");

writeFileSync(
  manifestPath,
  `${JSON.stringify(
    Object.assign(JSON.parse(readFileSync(manifestPath, "utf-8")), {
      description:
        "Seed your coding agent with a game studio: design, scaffold, make game art and 3D models, add multiplayer, tune feel, and ship browser games with the vg CLI.",
      keywords: [
        "game-development",
        "browser-games",
        "phaser",
        "threejs",
        "multiplayer",
        "pixel-art",
        "sprites",
        "game-design",
        "deploy",
      ],
    }),
    null,
    2,
  )}\n`,
);

writeFileSync(
  path.join(dest, ".mcp.json"),
  `${JSON.stringify(
    { mcpServers: { vibedgames: { type: "http", url: "https://www.vibedgames.com/mcp/claude" } } },
    null,
    2,
  )}\n`,
);

mkdirSync(out, { recursive: true });

const report = checkSkillRefs(out);

if (report.issues.length > 0) {
  reportSkillRefs(report, out);
  process.exit(1);
}

console.log(`Wrote ${path.relative(process.cwd(), dest)}`);
