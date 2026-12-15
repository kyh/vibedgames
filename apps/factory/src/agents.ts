import { existsSync, readFileSync } from "node:fs";
import { path } from "./node-path.ts";
import { fileURLToPath } from "node:url";

const skills = {
  artist: ["asset-pipeline", "generate", "media-workflow"],
  creative: ["game-playbook", "design-lenses", "playtest"],
  designer: ["game-playbook", "game-balance", "onboarding", "level-design"],
  director: ["finish-it", "design-lenses", "production"],
  engineer: ["game-feel", "animation", "vfx", "playtest"],
  qa: ["playtest", "onboarding", "game-feel", "game-review"],
  shipper: ["ship-ready", "deploy"],
  visual: ["cinematography", "game-ui", "asset-pipeline"],
} satisfies Record<RoleName, string[]>;

/**
 * Filesystem-first agent definitions. Each subagent is a directory under
 * `apps/factory/agents/<role>/` holding an `AGENT.md` — a file's name and place
 * in the tree IS its definition. `charter.md` is the shared system prompt
 * prepended to every subagent. Editing the markdown (prompt or emoji)
 * re-defines a subagent with no code change (restart to pick it up). The
 * published bundle sits one level below the package root exactly like `src/`
 * does, and ships `agents/` beside it, so one relative path serves both. A
 * native build's `import.meta.url` is where it was compiled, so it finds
 * `agents/` beside its executable's own folder instead.
 */

export type RoleName =
  | "creative"
  | "visual"
  | "director"
  | "designer"
  | "engineer"
  | "artist"
  | "qa"
  | "shipper";

export interface Role {
  name: RoleName;
  emoji: string;
  /** Appended to Claude Code's system prompt for every invocation in this role. */
  system: string;
}

const besideSource = fileURLToPath(new URL("../agents", import.meta.url));

const agentsDir = existsSync(besideSource)
  ? besideSource
  : path.resolve(path.dirname(process.execPath), "../agents");

const packageRoot = path.dirname(agentsDir);
const samples = path.join(packageRoot, "samples.md");

const catalog = readFileSync(
  existsSync(samples) ? samples : path.resolve(packageRoot, "../../games/README.md"),
  "utf-8",
);

const readAgentFile = (relativePath: string) =>
  readFileSync(path.join(agentsDir, relativePath), "utf-8");

interface FrontMatter {
  emoji?: string;
}

const parseAgentFile = (raw: string) => {
  const normalized = raw.replace(/^﻿/u, "");
  const match = /^---\r?\n(?<front>[\s\S]*?)\r?\n---\r?\n?(?<rest>[\s\S]*)$/u.exec(normalized);

  if (!match?.groups) {
    return { body: normalized.trim(), meta: {} };
  }

  const { front = "", rest = "" } = match.groups;

  const meta: FrontMatter = {};

  for (const line of front.split(/\r?\n/u)) {
    const kv = /^(?<key>[A-Za-z][\w-]*)\s*:\s*(?<value>.*)$/u.exec(line.trim());
    const value = kv?.groups?.value?.trim();

    if (kv?.groups?.key === "emoji" && value !== undefined && value !== "") {
      meta.emoji = value;
    }
  }

  return { body: rest.trim(), meta };
};

const loadRoles = () => {
  const charter = readAgentFile("charter.md").trim();

  const build = (name: RoleName) => {
    const { meta, body } = parseAgentFile(readAgentFile(`${name}/AGENT.md`));

    return {
      emoji: meta.emoji ?? "🤖",
      name,
      system: `${charter}\n\n${body}

Before working, read and follow these Vibedgames skills:
${skills[name].map((skill) => `skill://${skill}/SKILL.md`).join(", ")}.
Use the connected Vibedgames plugin or MCP resources if available. The MCP skills tool accepts a name. Reuse skills already visible to this runner, including existing project or home .agents/skills entries. If unavailable, run vg skills <name> for each missing skill. Read linked files via skill://<name>/<path> or vg skills <name> --file <path>. Do not install or copy skills. If a required skill is unavailable, report the failure.
Use the phaser or threejs skill for the chosen engine and additional skills when relevant. Record skills applied and verification evidence in the journal.
${name === "creative" ? catalog : ""}`,
    };
  };

  return {
    artist: build("artist"),
    creative: build("creative"),
    designer: build("designer"),
    director: build("director"),
    engineer: build("engineer"),
    qa: build("qa"),
    shipper: build("shipper"),
    visual: build("visual"),
  } satisfies Record<RoleName, Role>;
};

/** The subagent roster, loaded from the filesystem-first definitions. */
export const ROLES: Record<RoleName, Role> = loadRoles();
