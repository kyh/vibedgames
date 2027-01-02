#!/usr/bin/env node
import { plainOutputInPipes } from "./env.ts";

// WARNING: citty fixes its colour choice at import (even into a pipe); keep this before the dynamic import.
plainOutputInPipes();

const { runMain } = await import("citty");

for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EPIPE") {
      process.exit(0);
    }

    throw error;
  });
}

const { mainCommand } = await import("./main-command.ts");

const subcommand = process.argv.at(2);

if (
  subcommand !== undefined &&
  subcommand !== "" &&
  !["update", "init", "completions"].includes(subcommand)
) {
  const { maybeScheduleAutoUpdate } = await import("./lib/update.ts");
  maybeScheduleAutoUpdate();
}

const PLAYTEST_COMMANDS = ["canvas", "run", "scripted"];

if (subcommand === "playtest" && !PLAYTEST_COMMANDS.includes(process.argv.at(3) ?? "")) {
  const { runPlaytest } = await import("./commands/playtest.ts");
  runPlaytest(process.argv.slice(3));
}

const playtestTests =
  subcommand === "playtest" ? await import("./commands/playtest-tests.ts") : null;

const assetTools = subcommand === "asset" ? await import("./commands/asset-tools.ts") : null;

if (assetTools?.isAssetTool(process.argv.at(3)) === true) {
  await assetTools.runAssetTool(process.argv.slice(3));
} else if (playtestTests?.isPlaytestTest(process.argv.at(3)) === true) {
  await playtestTests.runPlaytestTest(process.argv.slice(3));
} else {
  await runMain(mainCommand);
}
