import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { path } from "./node-path.ts";

import type { RoleName } from "./agents.ts";
import { inheritedEnv } from "./env.ts";

const INSTALL_TIMEOUT_MS = 180_000;
const GAME_SKILLS = ".agents/skills";

/** The Vibedgames skills each role reads before it works. */
export const ROLE_SKILLS = {
  artist: ["asset-pipeline", "generate", "blender"],
  creative: ["game-playbook", "design-lenses", "playtest"],
  designer: ["game-playbook", "game-balance", "onboarding", "level-design"],
  director: ["finish-it", "design-lenses", "production"],
  engineer: ["game-feel", "animation", "vfx", "playtest"],
  qa: ["playtest", "onboarding", "game-feel", "game-review"],
  shipper: ["ship-ready", "deploy"],
  visual: ["cinematography", "game-ui", "asset-pipeline"],
} satisfies Record<RoleName, string[]>;

const complete = (dir: string) =>
  Object.values(ROLE_SKILLS).every((names) =>
    names.every((name) => existsSync(path.join(dir, name, "SKILL.md"))),
  );

const install = async (vg: string, workspace: string, signal: AbortSignal | undefined) => {
  const { promise, resolve } = Promise.withResolvers<string | null>();
  let output = "";

  try {
    const child = spawn(vg, ["init", "--skills", "--agent", "codex,claude-code"], {
      cwd: workspace,
      env: inheritedEnv(),
      signal,
      stdio: ["ignore", "ignore", "pipe"],
      timeout: INSTALL_TIMEOUT_MS,
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf-8");
    });

    child.on("error", (error) => {
      resolve(error.message);
    });

    child.on("close", (code) => {
      resolve(code === 0 ? null : output.trim() || "vg init did not finish");
    });
  } catch (error) {
    resolve(error instanceof Error ? error.message : String(error));
  }

  return await promise;
};

/**
 * Installs the Vibedgames skills in the game's folder, or updates them, by running `vg init
 * --skills`, which updates `vg` too. Codex and Claude Code both find them there. In this
 * repository agents read `skills/` itself, so nothing is installed. Returns the folder to read
 * from, which is relative because a game's folder can move when it gets its name.
 */
export const prepareSkills = async ({
  repoRoot,
  signal,
  vg = "vg",
  workspace,
}: {
  repoRoot: string | null;
  signal?: AbortSignal;
  vg?: string;
  workspace: string;
}) => {
  const own = repoRoot === null ? "" : path.join(repoRoot, "skills");

  if (own !== "" && complete(own)) {
    return { dir: own, problem: null };
  }

  const problem = await install(vg, workspace, signal);

  if (complete(path.join(workspace, GAME_SKILLS))) {
    return { dir: GAME_SKILLS, problem };
  }

  return { dir: null, problem: problem ?? "vg installed no complete set of skills" };
};

/** What a role is told about its skills, given their folder if there is one. */
export const skillsBrief = (role: RoleName, dir: string | null) => {
  const names = ROLE_SKILLS[role];

  const record =
    "Also read the phaser or threejs skill for the chosen engine, and any other skill that fits the task. Work the way the skills say. End your journal entry with a line `Skills used:` naming each skill you applied and what you did because of it, and give your verification evidence.";

  if (dir === null) {
    return `Before working, read these Vibedgames skills in full: ${names.join(", ")}. Read each one through the Vibedgames plugin or MCP skills tool if connected, or with \`vg skills <name>\`. Read the files a skill links to with \`vg skills <name> --file <path>\`. If one cannot be read, say so in the journal.
${record}`;
  }

  return `The Vibedgames skills are installed in ${dir}, one folder each. Before working, read these in full:
${names.map((name) => `- ${path.join(dir, name, "SKILL.md")}`).join("\n")}
The files a skill links to are beside its SKILL.md. Do not edit the skills: vg replaces them when it updates.
${record}`;
};

/** The assigned skills that no tool call of a turn opened, going by the calls' inputs. */
export const unreadSkills = (role: RoleName, toolInputs: string[]) => {
  const reads = toolInputs.filter((input) => input.includes("SKILL.md"));

  return ROLE_SKILLS[role].filter((name) => !reads.some((input) => input.includes(name)));
};
