import { defineCommand } from "citty";
import { consola } from "consola";

import {
  detectPackageManager,
  globalInstallArgs,
  globalInstallCommand,
} from "../lib/package-manager.ts";
import type { PackageManager } from "../lib/package-manager.ts";
import { PACKAGE_VERSION } from "../lib/package-root.ts";
import { isMissingCommand, run } from "../lib/run.ts";
import { findInstall, settleSync, syncSkills } from "../lib/skills-install.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { fetchLatestVersion, isNewerVersion } from "../lib/update.ts";
import { reportSkills } from "./init.ts";

const updateInstalledSkills = async (global: boolean) => {
  const found = findInstall(global ? ["global"] : ["project", "global"]);

  return found ? await syncSkills(found.target, found.agents) : null;
};

const autoUpdate = async (manager: PackageManager, global: boolean) => {
  const latest = await fetchLatestVersion("vibedgames");

  if (latest !== null && isNewerVersion(latest, PACKAGE_VERSION)) {
    await Promise.all([
      run(manager, globalInstallArgs(manager)),
      settleSync(updateInstalledSkills(global)),
    ]);
  }
};

const updateArgs = {
  auto: {
    default: false,
    description:
      "(internal) silent background mode: only update when the registry has a newer version",
    type: "boolean",
  },
  global: {
    alias: "g",
    default: false,
    description: "Update skills installed in the user directory instead of the project",
    type: "boolean",
  },
} as const;

export const updateCommand = defineCommand({
  args: updateArgs,
  meta: {
    description:
      "Update the vg CLI and any installed skills (daily version check; `vg config set update.auto false` stops that).",
    name: "update",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, updateArgs);

    const manager = detectPackageManager(import.meta.filename);

    if (args.auto) {
      await autoUpdate(manager, args.global);

      return;
    }

    consola.start("Updating the vg CLI and any installed Vibedgames skills...");

    const [cli, skills] = await Promise.all([
      run(manager, globalInstallArgs(manager)),
      settleSync(updateInstalledSkills(args.global)),
    ]);

    if (cli.code === 0) {
      consola.success(`vg CLI updated to latest with ${manager}`);
    } else {
      if (cli.output.trim() && !isMissingCommand(cli)) {
        consola.warn(cli.output.trim());
      }

      consola.warn(
        isMissingCommand(cli)
          ? `Couldn't find ${manager} to update the vg CLI. Update manually: ${globalInstallCommand(manager)}`
          : `Couldn't update the vg CLI (${manager} exit ${cli.code}). Update manually: ${globalInstallCommand(manager)}`,
      );
    }

    if (!skills.ok) {
      consola.warn(`Couldn't update the skills: ${skills.message}`);
    } else if (skills.value) {
      reportSkills(skills.value);
    } else {
      consola.info("Skills are available through the Vibedgames plugin, MCP or vg skills <name>.");
    }

    if (cli.code !== 0 && !skills.ok) {
      throw new Error("update failed for both the CLI and skills");
    }
  },
});
