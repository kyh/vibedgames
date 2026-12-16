import { defineCommand } from "citty";
import { consola } from "consola";

import { HOSTED_CHECKS } from "@repo/contract/asset/recipe-schema";

import { loadProjectChromium } from "../checks/project-playwright.ts";
import { rawTool, runRawTool } from "../lib/raw-tools.ts";
import type { RawTool } from "../lib/raw-tools.ts";
import { chooseWhere, parseWhere, takeFlag } from "../lib/where.ts";

/**
 * Every `vg check` tool: headless checks a skill runs against a build. The
 * canvas and net checks drive the game project's own Playwright; canvas falls
 * back to Vibedgames' servers without it.
 */
export const CHECK_TOOLS = {
  canvas: {
    description:
      "Fail on a blank canvas or uncaught page error. Runs with the project's Playwright when present, else on Vibedgames' servers against the build.",
    load: rawTool(async () => await import("../checks/canvas.ts")),
  },
  net: {
    description:
      "Measure the latency and jitter two lagged, lossy clients see of each other (needs playwright in the project).",
    load: rawTool(async () => await import("../checks/net.ts")),
  },
  "scripted-playtest": {
    description: "Drive a fixed input sweep through vg playtest and report progression.",
    load: rawTool(async () => await import("../checks/scripted-playtest.ts")),
  },
} satisfies Record<string, RawTool>;

const fail = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

const hostedCheck = (name: string | undefined) => HOSTED_CHECKS.find((check) => check === name);

const canRunHere = async (name: string | undefined) =>
  name !== "canvas" || (await loadProjectChromium()) !== null;

/**
 * Run `vg check <tool> …` with the tool's raw arguments: here, or with `--where cloud` (or a
 * canvas check with no Playwright here) on Vibedgames' servers against the built game in
 * `--build` (dist/ by default).
 */
export const runCheck = async (argv: readonly string[]) => {
  const [name, ...args] = argv;
  const where = takeFlag(args, "--where");
  const build = takeFlag(where.rest, "--build");
  const asked = parseWhere(where.value, fail);
  const check = hostedCheck(name);

  const local = async () => {
    await runRawTool("check", CHECK_TOOLS, [name ?? "", ...build.rest]);
  };

  if (check === undefined || args.includes("--help") || args.includes("-h")) {
    if (asked === "cloud") {
      fail(`vg check ${name ?? ""} only runs on this machine.`);
    }

    await local();

    return;
  }

  if (chooseWhere(asked, await canRunHere(check), "playwright in the project", fail) === "local") {
    await local();

    return;
  }

  const { runGameInCloud } = await import("./game-cloud.ts");
  await runGameInCloud({ check, recipe: "check" }, build.rest, build.value);
};

export const checkCommand = defineCommand({
  meta: {
    description:
      "Headless checks for a build: canvas, net, scripted-playtest (`vg check --help` lists them). All arguments pass through to the check. `--where cloud` runs canvas or scripted-playtest on Vibedgames' servers against the build in `--build` (dist/ by default); canvas goes there by itself when the project has no Playwright.",
    name: "check",
  },
  run: async ({ rawArgs }) => {
    await runCheck(rawArgs);
  },
});
