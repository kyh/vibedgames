#!/usr/bin/env node
import { plainOutputInPipes } from "./env.ts";
import { PACKAGE_VERSION } from "./lib/package-root.ts";

// WARNING: citty fixes its colour choice at import (even into a pipe); keep this before the dynamic import.
plainOutputInPipes();

const { defineCommand, runMain } = await import("citty");

for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EPIPE") {
      process.exit(0);
    }

    throw error;
  });
}

const lazy =
  <M, K extends keyof M>(load: () => Promise<M>, key: K) =>
  async () => {
    const module = await load();

    return module[key];
  };

const main = defineCommand({
  meta: {
    description:
      "Vibedgames CLI: build, make assets for, playtest and deploy browser games. Made for coding agents: data commands take --json or --field <path>, messages go to stderr, exit 0 ok, 1 failed, 2 bad usage. Each MCP tool is named for its command (`vg generate image` = generate_image).",
    name: "vg",
    version: PACKAGE_VERSION,
  },
  subCommands: {
    blender: lazy(async () => await import("./commands/blender.ts"), "blenderCommand"),
    job: lazy(async () => await import("./commands/generate.ts"), "jobCommand"),
    animation: lazy(async () => await import("./commands/animation.ts"), "animationCommand"),
    asset: lazy(async () => await import("./commands/asset.ts"), "assetCommand"),
    check: lazy(async () => await import("./commands/check.ts"), "checkCommand"),
    completions: lazy(async () => await import("./commands/completions.ts"), "completionsCommand"),
    config: lazy(async () => await import("./commands/config.ts"), "configCommand"),
    credits: lazy(async () => await import("./commands/credits.ts"), "creditsCommand"),
    deploy: lazy(async () => await import("./commands/deploy.ts"), "deployCommand"),
    distribute: lazy(async () => await import("./commands/distribute.ts"), "distributeCommand"),
    fork: lazy(async () => await import("./commands/fork.ts"), "forkCommand"),
    games: lazy(async () => await import("./commands/games.ts"), "gamesCommand"),
    generate: lazy(async () => await import("./commands/generate.ts"), "generateCommand"),
    init: lazy(async () => await import("./commands/init.ts"), "initCommand"),
    login: lazy(async () => await import("./commands/login.ts"), "loginCommand"),
    logout: lazy(async () => await import("./commands/logout.ts"), "logoutCommand"),
    new: lazy(async () => await import("./commands/new.ts"), "newCommand"),
    playtest: async () => {
      const { playtestCommand } = await import("./commands/playtest.ts");

      return defineCommand({
        meta: playtestCommand.meta,
        subCommands: {
          run: lazy(async () => await import("./commands/playtest-run.ts"), "playtestRunCommand"),
        },
      });
    },
    skills: lazy(async () => await import("./commands/skills.ts"), "skillsCommand"),
    update: lazy(async () => await import("./commands/update.ts"), "updateCommand"),
    whoami: lazy(async () => await import("./commands/whoami.ts"), "whoamiCommand"),
  },
});

const group = process.argv.at(2);
const operation = process.argv.at(3);

if ((group === "generate" || group === "asset") && operation === "status") {
  process.argv[2] = "job";
} else if (
  group === "asset" &&
  operation !== undefined &&
  ["add-animations", "bake", "fbx-to-glb", "render"].includes(operation)
) {
  process.argv[2] = "blender";

  if (operation === "fbx-to-glb") {
    process.argv[3] = "export";
  }
}

const subcommand = process.argv.at(2);

if (
  subcommand !== undefined &&
  subcommand !== "" &&
  !["update", "init", "completions"].includes(subcommand)
) {
  const { maybeScheduleAutoUpdate } = await import("./lib/update.ts");
  maybeScheduleAutoUpdate();
}

if (subcommand === "playtest" && process.argv.at(3) !== "run") {
  const { runPlaytest } = await import("./commands/playtest.ts");
  runPlaytest(process.argv.slice(3));
}

const assetTools = subcommand === "asset" ? await import("./commands/asset-tools.ts") : null;

if (assetTools?.isAssetTool(process.argv.at(3)) === true) {
  await assetTools.runAssetTool(process.argv.slice(3));
} else if (subcommand === "check") {
  const { runCheck } = await import("./commands/check.ts");
  await runCheck(process.argv.slice(3));
} else {
  await runMain(main);
}
