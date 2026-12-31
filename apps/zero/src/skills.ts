import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { path } from "./node-path.ts";

import type { RoleName } from "./agents.ts";
import { bestEffort } from "./best-effort.ts";
import { inheritedEnv } from "./env.ts";

const INSTALL_TIMEOUT_MS = 180_000;
const INSTALL_FOLDER = ".vgzero";
const INSTALLED = `${INSTALL_FOLDER}/.agents/skills`;

/** The Vibedgames skills each role reads before it works. */
export const ROLE_SKILLS = {
  artist: ["prepare-assets", "generate", "use-blender", "direct-look"],
  creative: ["make-game", "critique-design", "playtest"],
  designer: ["write-design-doc", "balance-game", "design-onboarding", "design-levels"],
  engineer: ["tune-feel", "animate-sprites", "make-vfx", "playtest"],
  feel: ["playtest", "tune-feel", "make-audio"],
  look: ["playtest", "review-game", "direct-look"],
  player: ["playtest", "design-onboarding", "critique-design"],
  qa: ["playtest", "review-game", "balance-game"],
  shipper: ["make-ship-ready", "deploy"],
  skeptic: ["critique-design", "make-game"],
  sound: ["make-audio", "generate"],
  visual: ["direct-look", "direct-shots", "design-ui", "prepare-assets"],
} satisfies Record<RoleName, string[]>;

const complete = (dir: string) =>
  Object.values(ROLE_SKILLS).every((names) =>
    names.every((name) => existsSync(path.join(dir, name, "SKILL.md"))),
  );

interface VgCommand {
  command: string[];
  env: ReturnType<typeof inheritedEnv>;
}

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
 * which updates `vg` too. They go in Zero's own folder there, so skills that belong to
 * the project are never touched. In this repository agents read `skills/` itself, and nothing is
 * installed. Once begun, an install runs to its end, so a stop cannot leave `vg` half updated.
 * Returns the folder to read from, which is relative because a game's folder can move when it
 * gets its name.
 */
export const prepareSkills = async ({
  repoRoot,
  vg = { command: ["vg"], env: inheritedEnv() },
  workspace,
}: {
  repoRoot: string | null;
  vg?: VgCommand;
  workspace: string;
}) => {
  const own = repoRoot === null ? "" : path.join(repoRoot, "skills");

  if (own !== "" && complete(own)) {
    return { dir: own, problem: null };
  }

  const problem = await install(vg, path.join(workspace, INSTALL_FOLDER));

  if (complete(path.join(workspace, INSTALLED))) {
    return { dir: INSTALLED, problem };
  }

  return { dir: null, problem: problem ?? "vg installed no complete set of skills" };
};

/** What a role is told about its skills, given their folder if there is one. */
export const skillsBrief = (role: RoleName, dir: string | null) => {
  const names = ROLE_SKILLS[role];

  const record = `Also read the use-phaser or use-threejs skill for the chosen engine, for a 3D game make-3d-action and the make-game skill's references/aaa-techniques.md, and any other skill that fits the task. Work the way the skills say. End your report with a line \`Skills used:\` naming each skill you applied and what you did because of it, and give your verification evidence.`;

  if (dir === null) {
    return `Before working, read these Vibedgames skills in full: ${names.join(", ")}. Read each one through the Vibedgames plugin or MCP skills tool if connected, or with \`vg skills <name>\`. Read the files a skill links to with \`vg skills <name> --file <path>\`. If one cannot be read, say so in your report.
${record}`;
  }

  return `The Vibedgames skills are installed in ${dir}, one folder each. Before working, read these in full:
${names.map((name) => `- ${path.join(dir, name, "SKILL.md")}`).join("\n")}
The files a skill links to are beside its SKILL.md. That folder has more skills than these, for engines, art, audio, levels, multiplayer and more, so look through it for others that fit the task. The project's own skills still apply. Do not edit the skills: vg replaces them when it updates.
${record}`;
};

/** The assigned skills that no tool call of a turn opened, going by the calls' inputs. */
export const unreadSkills = (role: RoleName, toolInputs: string[]) => {
  const reads = toolInputs.filter((input) => input.includes("SKILL.md"));

  return ROLE_SKILLS[role].filter((name) => !reads.some((input) => input.includes(name)));
};
