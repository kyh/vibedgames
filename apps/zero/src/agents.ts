import { existsSync, readFileSync } from "node:fs";
import { path } from "./node-path.ts";
import { fileURLToPath } from "node:url";

/**
 * Filesystem-first agent definitions. Each subagent is a directory under
 * `apps/zero/agents/<role>/` holding an `AGENT.md` — a file's name and place
 * in the tree IS its definition. `charter.md` is the shared system prompt
 * prepended to every subagent. `orchestrator/` holds what the agent that runs
 * them is told, and its playbook. Editing the markdown (prompt or emoji)
 * re-defines a subagent with no code change (restart to pick it up). The
 * published bundle sits one level below the package root exactly like `src/`
 * does, and ships `agents/` beside it, so one relative path serves both. A
 * native build's `import.meta.url` is where it was compiled, so it finds
 * `agents/` beside its executable's own folder instead.
 */

export type RoleName =
  | "creative"
  | "visual"
  | "designer"
  | "engineer"
  | "artist"
  | "sound"
  | "skeptic"
  | "player"
  | "look"
  | "feel"
  | "qa"
  | "shipper";

/** The critics who judge a build together, and the parts each of them scores. */
export const CRITICS = {
  feel: ["feel", "sound"],
  look: ["look", "motion"],
  player: ["start", "core", "depth"],
  qa: ["fair", "stability"],
} as const satisfies Partial<Record<RoleName, readonly string[]>>;

export type CriticRole = keyof typeof CRITICS;

/** Whether a role judges builds. */
export const isCritic = (role: RoleName): role is CriticRole => role in CRITICS;

export interface Role {
  name: RoleName;
  emoji: string;
  /** The charter and the role's own instructions. A turn adds the skills to them. */
  system: string;
}

const besideSource = fileURLToPath(new URL("../agents", import.meta.url));

const agentsDir = existsSync(besideSource)
  ? besideSource
  : path.resolve(path.dirname(process.execPath), "../agents");

const packageRoot = path.dirname(agentsDir);
const samples = path.join(packageRoot, "samples.md");

/** The sample games' catalog, which the creative director reads. */
export const CATALOG = existsSync(samples)
  ? samples
  : path.resolve(packageRoot, "../../games/README.md");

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
  const critics = readAgentFile("critics.md").trim();

  const extra = (name: RoleName) => {
    if (name === "creative") {
      return `The sample catalog is at ${CATALOG}.`;
    }

    return isCritic(name)
      ? critics.replace("VERDICT_PARTS", CRITICS[name].map((part) => `--${part} 4`).join(" "))
      : "";
  };

  const build = (name: RoleName) => {
    const { meta, body } = parseAgentFile(readAgentFile(`${name}/AGENT.md`));

    const own = `${body}\n\n${extra(name)}`;

    return {
      emoji: meta.emoji ?? "🤖",
      name,
      system: `${charter}\n\n${own}`.trim(),
    };
  };

  return {
    artist: build("artist"),
    creative: build("creative"),
    designer: build("designer"),
    engineer: build("engineer"),
    feel: build("feel"),
    look: build("look"),
    player: build("player"),
    qa: build("qa"),
    shipper: build("shipper"),
    skeptic: build("skeptic"),
    sound: build("sound"),
    visual: build("visual"),
  } satisfies Record<RoleName, Role>;
};

/** The subagent roster, loaded from the filesystem-first definitions. */
export const ROLES: Record<RoleName, Role> = loadRoles();

/** What the orchestrator is told, and the order of work it starts from. */
export const ORCHESTRATOR = `${readAgentFile("orchestrator/AGENT.md").trim()}\n\n${readAgentFile("orchestrator/playbook.md").trim()}`;
