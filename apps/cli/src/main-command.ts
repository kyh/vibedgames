import { defineCommand } from "citty";

import { PACKAGE_VERSION } from "./lib/package-root.ts";

const lazy =
  <M, K extends keyof M>(load: () => Promise<M>, key: K) =>
  async () => {
    const module = await load();

    return module[key];
  };

/** The whole `vg` command tree; `index.ts` runs it, and `surface-parity.test.ts` holds it to the MCP tools. */
export const mainCommand = defineCommand({
  meta: {
    description:
      "Vibedgames CLI: build, make assets for, playtest and deploy games. Made for coding agents: data commands take --json or --field <path>, messages go to stderr, exit 0 ok, 1 failed, 2 bad usage. Each MCP tool is named for its command (`vg generate image` = generate_image).",
    name: "vg",
    version: PACKAGE_VERSION,
  },
  subCommands: {
    blender: lazy(async () => await import("./commands/blender.ts"), "blenderCommand"),
    job: lazy(async () => await import("./commands/generate.ts"), "jobCommand"),
    animation: lazy(async () => await import("./commands/animation.ts"), "animationCommand"),
    asset: lazy(async () => await import("./commands/asset.ts"), "assetCommand"),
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
          canvas: lazy(
            async () => await import("./commands/playtest-tests.ts"),
            "playtestCanvasCommand",
          ),
          run: lazy(async () => await import("./commands/playtest-run.ts"), "playtestRunCommand"),
          scripted: lazy(
            async () => await import("./commands/playtest-tests.ts"),
            "playtestScriptedCommand",
          ),
        },
      });
    },
    references: lazy(async () => await import("./commands/references.ts"), "referencesCommand"),
    report: lazy(async () => await import("./commands/report.ts"), "reportCommand"),
    skills: lazy(async () => await import("./commands/skills.ts"), "skillsCommand"),
    update: lazy(async () => await import("./commands/update.ts"), "updateCommand"),
    whoami: lazy(async () => await import("./commands/whoami.ts"), "whoamiCommand"),
  },
});
