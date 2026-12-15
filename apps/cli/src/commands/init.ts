import path from "node:path";

import { defineCommand } from "citty";
import { consola } from "consola";

import {
  detectPackageManager,
  globalInstallArgs,
  globalInstallCommand,
  PKG_NAME,
} from "../lib/package-manager.ts";
import { isMissingCommand, run } from "../lib/run.ts";
import {
  DEFAULT_AGENTS,
  parseAgents,
  settleSync,
  syncSkills,
  targetFor,
} from "../lib/skills-install.ts";
import type { InstallReport } from "../lib/skills-install.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

const description =
  "Install or update vg. Use --skills for local copies of the game-building skills.";

const initArgs = {
  agent: {
    alias: "a",
    required: false,
    description:
      "Comma-separated target agents (default: Claude Code, Cursor and Codex). Skills live once in .agents/skills/, which Codex, Cursor and most agents read directly; Claude Code and agents with a skills dir of their own get a symlink per skill. Pass '*' for every supported agent.",
    type: "string",
  },
  skills: {
    default: false,
    description:
      "Install local skills for offline use. --agent and --global also request a local install.",
    type: "boolean",
  },
  global: {
    alias: "g",
    default: false,
    description: "Install to your home directory instead of the project",
    type: "boolean",
  },
} as const;

/** One summary for `vg init` and `vg update`. */
export const reportSkills = (report: InstallReport) => {
  const where = path.relative(process.cwd(), report.dir) || report.dir;
  consola.success(
    `Installed ${report.installed.length} Vibedgames skills into ${where} for ${report.agents.join(", ")}`,
  );

  if (report.removed.length > 0) {
    consola.info(`Removed skills dropped upstream: ${report.removed.join(", ")}`);
  }

  for (const agent of report.copiedFor) {
    consola.info(
      `Symlinks aren't available here, so ${agent} got copies of the skills; vg init --skills and vg update refresh them.`,
    );
  }
};

export const initCommand = defineCommand({
  args: initArgs,
  meta: { description, name: "init" },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, initArgs);

    const local = args.skills || args.global || args.agent !== undefined;
    const agents = args.agent === undefined ? DEFAULT_AGENTS : parseAgents(args.agent);
    const manager = detectPackageManager(import.meta.filename);

    consola.start(
      local
        ? "Installing/updating Vibedgames skills and the vg CLI..."
        : "Installing/updating the vg CLI...",
    );

    const [skills, cli] = await Promise.all([
      local ? settleSync(syncSkills(targetFor(args.global ? "global" : "project"), agents)) : null,
      run(manager, globalInstallArgs(manager)),
    ]);

    if (skills?.ok === true) {
      reportSkills(skills.value);
    }

    if (cli.code === 0) {
      consola.success(`Installed/updated ${PKG_NAME} globally with ${manager}`);
    } else {
      if (cli.output.trim() && !isMissingCommand(cli)) {
        consola.warn(cli.output.trim());
      }

      consola.warn(
        isMissingCommand(cli)
          ? `Couldn't find ${manager} to update the vg CLI. Update manually: ${globalInstallCommand(manager)}`
          : `Couldn't install the vg CLI globally (${manager} exit ${cli.code}). Install manually: ${globalInstallCommand(manager)}`,
      );
    }

    if (skills === null) {
      if (cli.code !== 0) {
        throw new Error("Could not install the vg CLI.");
      }

      consola.info(
        "Use the Vibedgames plugin, MCP or vg skills <name>. For offline access, run vg init --skills.",
      );

      return;
    }

    if (!skills.ok) {
      throw new Error(`Couldn't install the skills: ${skills.message}`);
    }
  },
});
