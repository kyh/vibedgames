import { defineCommand } from "citty";
import { consola } from "consola";

import { loadProjectChromium } from "../checks/project-playwright.ts";
import type { RawRun } from "../lib/raw-tools.ts";
import { chooseWhere, parseWhere, takeFlag } from "../lib/where.ts";

type PlaytestTest = "canvas" | "scripted";

const fail = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

const DESCRIPTIONS = {
  canvas:
    "Open a build and fail on a blank canvas or an uncaught page error. Runs with the project's Playwright when present, else on Vibedgames' servers against the build (`--build`, dist/ by default); `--where` forces one.",
  scripted:
    "Play a fixed sweep of inputs and report whether the game moved and progressed. Needs the diagnostics contract (see the playtest skill). `--where cloud` plays the built game (`--build`, dist/ by default) on Vibedgames' servers instead of a browser here.",
} satisfies Record<PlaytestTest, string>;

const loadTest: (name: PlaytestTest) => Promise<{ run: RawRun }> = async (name) =>
  name === "canvas"
    ? await import("../checks/canvas.ts")
    : await import("../checks/scripted-playtest.ts");

const canRunHere = async (name: PlaytestTest) =>
  name === "scripted" || (await loadProjectChromium()) !== null;

const runTest = async (name: PlaytestTest, argv: readonly string[]) => {
  const where = takeFlag(argv, "--where");
  const build = takeFlag(where.rest, "--build");
  const asked = parseWhere(where.value, fail);
  const wantsHelp = argv.includes("--help") || argv.includes("-h");

  if (wantsHelp) {
    console.log(`${DESCRIPTIONS[name]}\n`);
  }

  if (
    wantsHelp ||
    chooseWhere(asked, await canRunHere(name), "playwright in the project", fail) === "local"
  ) {
    const { run } = await loadTest(name);
    await run([...build.rest]);

    return;
  }

  const { runGameInCloud } = await import("./game-cloud.ts");
  await runGameInCloud(name, build.rest, build.value);
};

export const isPlaytestTest = (name: string | undefined): name is PlaytestTest =>
  name === "canvas" || name === "scripted";

/**
 * Runs `vg playtest canvas` or `vg playtest scripted` with its raw arguments. index.ts calls it
 * before citty parses anything, so the test's own `--help` reaches it.
 */
export const runPlaytestTest = async (argv: readonly string[]) => {
  const [name, ...rest] = argv;

  if (isPlaytestTest(name)) {
    await runTest(name, rest);
  }
};

const testCommand = (name: PlaytestTest) =>
  defineCommand({
    meta: { description: DESCRIPTIONS[name], name },
    run: async ({ rawArgs }) => {
      await runTest(name, rawArgs);
    },
  });

export const playtestCanvasCommand = testCommand("canvas");

export const playtestScriptedCommand = testCommand("scripted");
