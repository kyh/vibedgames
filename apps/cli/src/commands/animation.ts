import { writeFileSync } from "node:fs";
import nodePath from "node:path";
import { parseJson } from "@repo/contract/json";
import { defineCommand } from "citty";
import { consola } from "consola";
import { z } from "zod";
import { agentBrowserSession } from "../env.ts";
import { GameBrowser } from "../lib/playtest/browser.ts";
import { isJsonObject, isJsonString } from "../lib/types.ts";
import type { JsonValue } from "../lib/types.ts";
import { ensureAgentBrowser, projectSessionId } from "./playtest.ts";

const usage =
  "Open ?viewer=1&ui=0 with vg playtest open, then vg animation list | describe | guidance | test --all | inspect|analyze|frame|record|capture|baseline|compare <character> <clip> [--at seconds] [--seconds 3] [--params JSON] [--views Front,Side] [--output path] [--json]";

interface Options {
  _: string[];
  all?: boolean | undefined;
  at?: string | undefined;
  seconds?: string | undefined;
  params?: string | undefined;
  views?: string | undefined;
  baseline?: string | undefined;
  output?: string | undefined;
}

const numberParams = z.record(z.string(), z.number());

const record = `const blob=await lab.record(seconds,{character,clip});
return await new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onload=()=>resolve(reader.result);
 reader.onerror=()=>reject(reader.error);
 reader.readAsDataURL(blob);
});`;

const actions = new Map([
  ["list", "return lab.list()"],
  ["describe", "return lab.describe()"],
  ["guidance", "return lab.guidance()"],
  ["test", "return lab.testAll()"],
  ["inspect", "return lab.state()"],
  ["analyze", "return lab.analyze()"],
  ["capture", "return await lab.captureContactSheet(views)"],
  ["baseline", "return await lab.baseline(views)"],
  ["compare", "return await lab.compare(views)"],
  ["frame", "return await lab.screenshot()"],
  ["record", record],
]);

const timing = (verb: string, args: Options) => {
  const at = args.at === undefined ? undefined : Number(args.at);
  const seconds = Number(args.seconds ?? 3);

  if ((args.seconds !== undefined && verb !== "record") || !(seconds > 0 && seconds <= 30)) {
    throw new Error(
      "Use --seconds with record and choose a duration above 0 and at most 30 seconds.",
    );
  }

  if (
    at !== undefined &&
    (!["frame", "inspect"].includes(verb) ||
      !Number.isFinite(at) ||
      at < 0 ||
      args.at?.trim() === "")
  ) {
    throw new Error("Use --at with frame or inspect and supply a non-negative time in seconds.");
  }

  return { at, seconds };
};

const validateFiles = (verb: string, args: Options) => {
  if (verb === "record" && (args.output ?? "").trim() === "") {
    throw new Error("Recording needs --output <filename>.");
  }

  if (
    args.output !== undefined &&
    (!args.output.trim() || !["capture", "baseline", "compare", "frame", "record"].includes(verb))
  ) {
    throw new Error(usage);
  }

  if (args.baseline !== undefined && (verb !== "compare" || args.baseline !== "previous")) {
    throw new Error(usage);
  }
};

export const animationRequest = (args: Options) => {
  const [verb = "", character, clip] = args._;
  const action = actions.get(verb);
  const single = !["list", "describe", "guidance", "test"].includes(verb);
  const views = args.views?.split(",").map((s) => s.trim()) ?? [];
  const sheet = ["capture", "baseline", "compare"].includes(verb);

  if (
    action === undefined ||
    args._.length !== (single ? 3 : 1) ||
    (verb === "test") !== (args.all === true) ||
    (args.params !== undefined && !single && verb !== "test") ||
    views.includes("") ||
    (!sheet && views.length > (single ? 1 : 0))
  ) {
    throw new Error(usage);
  }

  validateFiles(verb, args);
  const { at, seconds } = timing(verb, args);
  const params = args.params === undefined ? undefined : numberParams.parse(parseJson(args.params));

  const options = JSON.stringify({
    character,
    clip,
    views,
    seconds,
    params,
    at,
  });

  const script = `(async()=>{
    const lab=window.__ANIMATION_LAB__;
    if(!lab)throw new Error("Open the game's ?viewer=1&ui=0 and wait for Animation Lab");
    if(lab.busy?.())throw new Error("Capture in progress");
    const {character,clip,views,seconds,params,at}=${options};
    lab.prepareCapture?.();
    ${single && verb !== "record" ? "lab.select(character,clip);" : ""}
    if(params)lab.setParameters(params);
    ${sheet ? "" : "if(views.length)lab.view(views[0]);"}
    if(at!==undefined){
      const {duration}=lab.state();
      if(duration===null)throw new Error("Use record for live scenarios");
      if(at>duration)throw new Error("Time exceeds clip duration");
      lab.seek(at);
    }
    ${action}
  })()`;

  return { script, verb };
};

const save = (value: JsonValue | undefined, path: string, kind: "sheet" | "frame" | "record") => {
  if (!isJsonString(value)) {
    throw new Error("Expected media data from Animation Lab");
  }

  const comma = value.indexOf(",");
  const type = value.slice(0, comma).toLowerCase();

  const valid =
    kind === "record"
      ? /^data:video\/(?:mp4|webm)(?:;[^,]*)?;base64$/u.test(type)
      : type === (kind === "sheet" ? "data:image/jpeg;base64" : "data:image/png;base64");

  if (!valid || comma === -1) {
    throw new Error("Unexpected capture format");
  }

  const bytes = Buffer.from(value.slice(comma + 1), "base64");

  if (!bytes.length) {
    throw new Error("Empty capture");
  }

  writeFileSync(path, bytes);

  return path;
};

export const evidenceOutput = (verb: string, result: JsonValue, path: string) => {
  if (
    verb === "compare" &&
    isJsonObject(result) &&
    isJsonObject(result.before) &&
    isJsonObject(result.after)
  ) {
    const ext = nodePath.extname(path);
    const before = `${path.slice(0, path.length - ext.length)}.before${ext}`;
    const { image, ...report } = result.after;

    return {
      before: { path: save(result.before.image, before, "sheet"), report: result.before.report },
      after: { path: save(image, path, "sheet"), ...report },
    };
  }

  if (verb === "baseline" && isJsonObject(result)) {
    const { image, ...report } = result;

    return { path: save(image, path, "sheet"), ...report };
  }

  if (verb === "record" || verb === "frame") {
    return { path: save(result, path, verb) };
  }

  return { path: save(result, path, "sheet") };
};

export const animationCommand = defineCommand({
  meta: { name: "animation", description: usage },
  args: {
    all: { type: "boolean" },
    json: { type: "boolean" },
    views: { type: "string", description: "Camera preset or comma-separated sheet rows" },
    at: { type: "string", description: "Seek a frame or inspect a pose at this time in seconds" },
    seconds: { type: "string", description: "Recording duration, up to 30 seconds" },
    params: {
      type: "string",
      description: "JSON object of numeric parameter values, applied in the active viewer",
    },
    output: {
      type: "string",
      description:
        "Save frame PNG, sheet JPEG or recording. Compare also writes a .before sibling.",
    },
    baseline: { type: "string" },
  },
  run: ({ args }) => {
    let request;

    try {
      request = animationRequest(args);
    } catch (error) {
      consola.error(error);
      process.exit(2);
    }

    const { script, verb } = request;

    try {
      const browser = new GameBrowser(
        ensureAgentBrowser().bin,
        agentBrowserSession() ?? projectSessionId(),
      );

      const result = browser.evaluate(script);
      const output = args.output === undefined ? result : evidenceOutput(verb, result, args.output);
      console.log(JSON.stringify(output, null, args.json === true ? 0 : 2));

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
  },
});
