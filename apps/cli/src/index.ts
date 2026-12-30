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

const group = process.argv.at(2);
const operation = process.argv.at(3);

if ((group === "generate" || group === "asset") && operation === "status") {
  process.argv[2] = "job";
} else if (
  group === "asset" &&
  operation !== undefined &&
  ["add-animations", "bake", "fbx-to-glb", "low-poly", "render", "repaint"].includes(operation)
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
  await runMain(mainCommand);
}
