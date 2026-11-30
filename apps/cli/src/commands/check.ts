import { defineCommand } from "citty";

import { rawTool, runRawTool } from "../lib/raw-tools.js";
import type { RawTool } from "../lib/raw-tools.js";

/**
 * Every `vg check` tool: headless checks a skill runs against a build. The
 * canvas and net checks drive the game project's own Playwright.
 */
export const CHECK_TOOLS = {
  canvas: {
    description: "Fail on a blank canvas or uncaught page error (needs playwright in the project).",
    load: rawTool(async () => await import("../checks/canvas.js")),
  },
  net: {
    description:
      "Measure multiplayer smoothness across simulated clients (needs playwright in the project).",
    load: rawTool(async () => await import("../checks/net.js")),
  },
  "scripted-playtest": {
    description: "Drive a fixed input sweep through vg playtest and report progression.",
    load: rawTool(async () => await import("../checks/scripted-playtest.js")),
  },
} satisfies Record<string, RawTool>;

/** Run `vg check <tool> …` with the tool's raw arguments. */
export const runCheck = async (argv: readonly string[]) => {
  await runRawTool("check", CHECK_TOOLS, argv);
};

export const checkCommand = defineCommand({
  meta: {
    description:
      "Headless checks for a build: canvas, net, scripted-playtest (`vg check --help` lists them). All arguments pass through to the check.",
    name: "check",
  },
  run: async ({ rawArgs }) => {
    await runCheck(rawArgs);
  },
});
