import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { path } from "./node-path.ts";

import type { RoleName } from "./agents.ts";
import { bestEffort } from "./best-effort.ts";
import { inheritedEnv } from "./env.ts";
import { onPath } from "./preflight.ts";

const INSTALL_TIMEOUT_MS = 180_000;
const INSTALL_FOLDER = ".vgzero";
const INSTALLED = `${INSTALL_FOLDER}/.agents/skills`;

/** The Vibedgames skills each role reads before it works. */
export const ROLE_SKILLS = {
  artist: ["asset-pipeline", "generate", "blender", "art-direction"],
  designer: [
    "game-design-doc",
    "game-playbook",
    "game-design-review",
    "game-balance",
    "onboarding",
    "level-design",
  ],
  engineer: ["game-playbook", "game-feel", "playtest"],
  feel: ["playtest", "game-review", "game-feel", "audio"],
  look: ["playtest", "game-review", "art-direction"],
  player: ["playtest", "game-review", "onboarding"],
  qa: ["playtest", "game-review", "game-balance"],
  shipper: ["ship-ready", "deploy"],
  skeptic: ["game-review", "playtest", "game-design-doc", "game-design-review"],
  sound: ["audio", "generate"],
  visual: ["game-review", "art-style", "art-direction", "cinematics", "game-ui"],
} satisfies Record<RoleName, string[]>;

const GAME_SKILLS = ["phaser", "threejs", "3d-action"];

const has = (dir: string, name: string) => existsSync(path.join(dir, name, "SKILL.md"));

const needed = [...new Set<string>([...Object.values(ROLE_SKILLS).flat(), ...GAME_SKILLS])];

const lacking = (dir: string) => needed.filter((name) => !has(dir, name));

interface VgCommand {
  command: string[];
  env: ReturnType<typeof inheritedEnv>;
}

const findVg = () =>
  ({
    command: onPath("vg") ? ["vg"] : ["npx", "--yes", "vibedgames"],
    env: inheritedEnv(),
  }) satisfies VgCommand;

const stopAll = (pid: number | undefined) => {
  bestEffort(() => {
    if (pid !== undefined && process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"], { stdio: "ignore" });
    } else if (pid !== undefined) {
      process.kill(-pid, "SIGKILL");
    }
  });
};

const install = async ({ command, env }: VgCommand, cwd: string) => {
  const { promise, resolve } = Promise.withResolvers<string | null>();
  const [bin = "vg", ...args] = command;
  let output = "";

  try {
    const child = spawn(bin, [...args, "init", "--skills", "--agent", "codex"], {
      cwd,
      detached: true,
      env,
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      output += "vg init took too long";
      stopAll(child.pid);
    }, INSTALL_TIMEOUT_MS);

    child.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf-8");
    });

    child.on("error", (error) => {
      clearTimeout(timer);
      resolve(error.message);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(code === 0 ? null : output.trim() || "vg init did not finish");
    });
  } catch (error) {
    resolve(error instanceof Error ? error.message : String(error));
  }

  return await promise;
};

/**
 * Installs the Vibedgames skills for a game, or updates them, by running `vg init --skills`,
 * which installs or updates `vg` too. They go in Zero's own folder there, so skills that belong to
 * the project are never touched. In this repository agents read `skills/` itself, and nothing is
 * installed. Once begun, an install runs to its end, so a stop cannot leave `vg` half updated.
 * Returns the folder to read from, which is relative because a game's folder can move when it
 * gets its name, or null when there are no skills at all after two tries.
 */
export const prepareSkills = async ({
  repoRoot,
  vg = findVg(),
  workspace,
}: {
  repoRoot: string | null;
  vg?: VgCommand;
  workspace: string;
}) => {
  const own = repoRoot === null ? "" : path.join(repoRoot, "skills");

  if (own !== "" && lacking(own).length === 0) {
    return { dir: own, problem: null };
  }

  const folder = path.join(workspace, INSTALL_FOLDER);
  const installed = path.join(workspace, INSTALLED);
  const isEmpty = () => lacking(installed).length === needed.length;

  let problem = await install(vg, folder);

  if (isEmpty()) {
    problem = await install(vg, folder);
  }

  if (isEmpty()) {
    return { dir: null, problem: problem ?? "vg installed no skills" };
  }

  const gone = lacking(installed);

  return {
    dir: INSTALLED,
    problem:
      problem ??
      (gone.length === 0
        ? null
        : `This version of Zero knows skills that are no longer there under these names: ${gone.join(", ")}. Update Zero.`),
  };
};

/** What a role is told about its skills. `dir` is their folder, seen from `root`. */
export const skillsBrief = (role: RoleName, dir: string, root: string) => {
  const names: string[] = ROLE_SKILLS[role];
  const at = path.resolve(root, dir);
  const gone = names.filter((name) => !has(at, name));

  const renamed =
    gone.length === 0
      ? ""
      : `\nThese have another name now: ${gone.join(", ")}. Find the skills in that folder that cover the same ground, by their descriptions, and read those in full too.`;

  return `The Vibedgames skills are installed in ${dir}, one folder each. Before working, read these in full:
${names
  .flatMap((name) => (has(at, name) ? [`- ${path.join(dir, name, "SKILL.md")}`] : []))
  .join("\n")}${renamed}
The files a skill links to are beside its SKILL.md. That folder has more skills than these, for engines, art, audio, levels, multiplayer and more, so look through it for others that fit the task. The project's own skills still apply. Do not edit the skills: vg replaces them when it updates.
Also read the phaser or threejs skill for the chosen engine, for a 3D game 3d-action and the game-playbook skill's references/aaa-techniques.md, and any other skill that fits the task. Work the way the skills say.
Some skills carry finished, tested code in their \`modules/\`. Where one does what the game needs, copy that code into the game and adapt it. Write your own only where it cannot fit.
End your report with a line \`Skills used:\` naming each skill you applied and the file in the game where it shows. For each module you read and did not copy, say what did not fit. Give your verification evidence.`;
};

/**
 * What a role is told about its skills when a session goes on. A long session condenses what it
 * read, and the skill files are the first to go.
 */
export const skillsReminder = (role: RoleName, dir: string) =>
  `Your Vibedgames skills are in ${dir}. A long session loses what it read there. So before you work, open the one to three SKILL.md files again that matter most for this message, unless you still have them in front of you, and in full each one that is new to you. The rest you have read: don't go through them all again. Your role's own are ${ROLE_SKILLS[role].join(", ")}.`;

/** The names of the skills installed in `dir`. */
export const skillNames = (dir: string) =>
  (existsSync(dir) ? readdirSync(dir) : []).filter((name) => has(dir, name)).toSorted();

/** What the orchestrator is told about the skills, which it hands out with `--skills`. */
export const skillsCatalog = (dir: string, root: string) =>
  `The Vibedgames skills are in ${dir}, one folder each: ${skillNames(path.resolve(root, dir)).join(", ")}.`;

const GOAL_SKILLS = "Skills for this. Open each in full before you start, and work by it:";

/** The part of a goal that names the skills its thread has to open. */
export const goalSkillsNote = (names: readonly string[], dir: string) =>
  names.length === 0
    ? ""
    : `\n\n${GOAL_SKILLS}\n${names.map((name) => `- ${path.join(dir, name, "SKILL.md")}`).join("\n")}`;

/** The skills that a thread reads in its first turn: its role's, and those its goal names. */
export const skillsFor = (role: RoleName, goal: string) => {
  const named = goal.split(GOAL_SKILLS)[1] ?? "";

  const own: string[] = ROLE_SKILLS[role];

  return [
    ...new Set([
      ...own,
      ...[...named.matchAll(/(?<name>[\w-]+)[\\/]SKILL\.md/gu)].map(
        ({ groups }) => groups?.name ?? "",
      ),
    ]),
  ];
};

/** Those of `names` that no tool call of a turn opened, going by the calls' inputs. */
export const unreadSkills = (names: readonly string[], toolInputs: readonly string[]) => {
  const words = new Set(
    toolInputs
      .filter((input) => input.includes("SKILL.md"))
      .flatMap((input) => input.split(/[^\w-]+/u)),
  );

  return names.filter((name) => !words.has(name));
};
