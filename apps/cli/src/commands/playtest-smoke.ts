import { defineCommand } from "citty";
import { consola } from "consola";

import { loadProjectChromium } from "../checks/project-playwright.ts";
import { chooseWhere, parseWhere, takeFlag } from "../lib/where.ts";

const DESCRIPTION =
  "Open a build and fail on a blank canvas or an uncaught page error. Runs with the project's Playwright when present, else on Vibedgames' servers against the build (`--build`, dist/ by default); `--where` forces one.";

const fail = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

/**
 * Runs `vg playtest smoke` with its raw arguments. index.ts calls it before citty parses anything,
 * so the check's own `--help` reaches it.
 */
export const runPlaytestSmoke = async (argv: readonly string[]) => {
  const where = takeFlag(argv, "--where");
  const build = takeFlag(where.rest, "--build");
  const asked = parseWhere(where.value, fail);
  const wantsHelp = argv.includes("--help") || argv.includes("-h");

  if (wantsHelp) {
    console.log(`${DESCRIPTION}\n`);
  }

  if (
    wantsHelp ||
    chooseWhere(
      asked,
      (await loadProjectChromium()) !== null,
      "playwright in the project",
      fail,
    ) === "local"
  ) {
    const { run } = await import("../checks/smoke.ts");
    await run([...build.rest]);

    return;
  }

  const { runGameInCloud } = await import("./game-cloud.ts");
  await runGameInCloud("smoke", build.rest, build.value);
};

export const playtestSmokeCommand = defineCommand({
  meta: { description: DESCRIPTION, name: "smoke" },
  run: async ({ rawArgs }) => {
    await runPlaytestSmoke(rawArgs);
  },
});
