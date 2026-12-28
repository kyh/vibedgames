import { writeFileSync } from "node:fs";
import { defineCommand } from "citty";
import { consola } from "consola";
import { agentBrowserSession } from "../env.ts";
import { GameBrowser } from "../lib/playtest/browser.ts";
import { isJsonObject, isJsonString } from "../lib/types.ts";
import { ensureAgentBrowser, projectSessionId } from "./playtest.ts";

const usage =
  "Open ?viewer=1&ui=0 with vg playtest open, then vg animation list | guidance | test --all | inspect|analyze|capture|baseline|compare <character> <clip> [--views Front,Side] [--output sheet.jpg] [--json]";

const expressions = new Map([
  ["list", "lab.list()"],
  ["guidance", "lab.guidance()"],
  ["test", "lab.testAll()"],
  ["inspect", "lab.state()"],
  ["analyze", "lab.analyze()"],
  ["baseline", "await lab.baseline()"],
  ["compare", "await lab.compare()"],
]);

export const animationCommand = defineCommand({
  meta: { name: "animation", description: usage },
  args: {
    all: { type: "boolean" },
    json: { type: "boolean" },
    views: { type: "string" },
    output: { type: "string" },
    baseline: { type: "string" },
  },
  run: ({ args }) => {
    const [verb = "", character, clip, extra] = args._;
    const views = args.views?.split(",") ?? [];

    const expression =
      verb === "capture"
        ? `await lab.captureContactSheet(${JSON.stringify(views)})`
        : expressions.get(verb);

    const single = !["list", "guidance", "test"].includes(verb);

    if (
      expression === undefined ||
      extra !== undefined ||
      (single ? clip === undefined : character !== undefined) ||
      (verb === "test" && args.all !== true) ||
      (args.output !== undefined && verb !== "capture") ||
      (args.baseline !== undefined && args.baseline !== "previous")
    ) {
      consola.error(usage);
      process.exit(2);
    }

    const select = single
      ? `lab.select(${JSON.stringify(character)},${JSON.stringify(clip)});`
      : "";

    const script = `(async()=>{const lab=window.__ANIMATION_LAB__;if(!lab)throw new Error("Open the game's ?viewer=1 and wait for Animation Lab");lab.prepareCapture?.();${select}return ${expression}})()`;

    execute(script, verb, args.output, args.json);
  },
});

const execute = (script: string, verb: string, output?: string, json?: boolean) => {
  try {
    const browser = new GameBrowser(
      ensureAgentBrowser().bin,
      agentBrowserSession() ?? projectSessionId(),
    );

    const result = browser.evaluate(script);

    if (output !== undefined) {
      if (!isJsonString(result) || !result.startsWith("data:image/jpeg;base64,")) {
        throw new Error("Expected a JPEG contact sheet");
      }

      writeFileSync(output, Buffer.from(result.slice(result.indexOf(",") + 1), "base64"));
      console.log(JSON.stringify({ path: output }));

      return;
    }

    console.log(JSON.stringify(result, null, json === true ? 0 : 2));

    if (
      verb === "test" &&
      Array.isArray(result) &&
      result.some(
        (r) =>
          isJsonObject(r) &&
          Array.isArray(r.findings) &&
          r.findings.some((f) => isJsonObject(f) && f.status === "fail"),
      )
    ) {
      process.exitCode = 1;
    }
  } catch (error) {
    consola.error(error);
    process.exitCode = 1;
  }
};
