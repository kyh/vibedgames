import { writeFileSync } from "node:fs";
import nodePath from "node:path";
import { parseJson } from "@repo/contract/json";
import { defineCommand } from "citty";
import type { ArgsDef } from "citty";
import { consola } from "consola";
import { z } from "zod";
import { agentBrowserSession } from "../env.ts";
import { outputArgs, writeJson, writeStructured } from "../lib/output.ts";
import { GameBrowser } from "../lib/playtest/browser.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { isJsonObject, isJsonString } from "../lib/types.ts";
import type { JsonValue } from "../lib/types.ts";
import { ensureAgentBrowser, projectSessionId } from "./playtest-browser.ts";

const target = {
  character: { type: "positional", description: "Character id, from `vg animation list`." },
  clip: { type: "positional", description: "Clip or scenario id, from `vg animation list`." },
} as const;

const params = {
  type: "string",
  description:
    "JSON object of parameter values, by the names in `vg animation describe`. They stay set until the viewer reloads.",
} as const;

const view = { type: "string", description: "Camera preset, e.g. Side." } as const;

const views = {
  type: "string",
  description: "Camera presets, comma-separated, one sheet row group each, e.g. Front,Side.",
} as const;

const at = { type: "string", description: "Time in the clip, in seconds." } as const;

const out = (description: string) => ({ type: "string", description, required: true }) as const;

const optionalText = z.string().optional();

const optionsSchema = z.object({
  at: optionalText,
  character: optionalText,
  clip: optionalText,
  field: optionalText,
  json: z.boolean().optional(),
  out: optionalText,
  params: optionalText,
  seconds: optionalText,
  view: optionalText,
  views: optionalText,
});

const record = `const blob=await lab.record(seconds,{character,clip});
return await new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onload=()=>resolve(reader.result);
 reader.onerror=()=>reject(reader.error);
 reader.readAsDataURL(blob);
});`;

const SCRIPTS = {
  analyze: "return lab.analyze()",
  baseline: "return await lab.baseline(views)",
  capture: "return await lab.captureContactSheet(views)",
  compare: "return await lab.compare(views)",
  describe: "return lab.describe()",
  frame: "return await lab.screenshot()",
  guidance: "return lab.guidance()",
  inspect: "return lab.state()",
  list: "return lab.list()",
  record,
  test: "return lab.testAll()",
} as const;

type Action = keyof typeof SCRIPTS;

const numberParams = z.record(z.string(), z.number());

const parseParams = (text: string) => {
  let json: unknown;

  try {
    json = parseJson(text);
  } catch {
    json = undefined;
  }

  const parsed = numberParams.safeParse(json);

  if (!parsed.success) {
    throw new Error(`--params: expected a JSON object of numbers, got ${text}`);
  }

  return parsed.data;
};

const parseSeconds = (text: string) => {
  const seconds = Number(text);

  if (!(seconds > 0 && seconds <= 30)) {
    throw new Error(`--seconds: expected more than 0 and at most 30, got "${text}"`);
  }

  return seconds;
};

const parseAt = (text: string) => {
  const time = Number(text);

  if (text.trim() === "" || !Number.isFinite(time) || time < 0) {
    throw new Error(`--at: expected a time in seconds, 0 or later, got "${text}"`);
  }

  return time;
};

const parseViews = (text: string) => {
  const names = text.split(",").map((name) => name.trim());

  if (names.includes("")) {
    throw new Error(`--views: expected camera names separated by commas, got "${text}"`);
  }

  return names;
};

/** The script an action runs in the page. Every value from the caller goes in as JSON. */
export const animationScript = (action: Action, options: z.input<typeof optionsSchema>) => {
  if (options.out?.trim() === "") {
    throw new Error("--out: expected a file path");
  }

  const input = JSON.stringify({
    at: options.at === undefined ? undefined : parseAt(options.at),
    character: options.character,
    clip: options.clip,
    params: options.params === undefined ? undefined : parseParams(options.params),
    seconds: parseSeconds(options.seconds ?? "3"),
    view: options.view,
    views: options.views === undefined ? [] : parseViews(options.views),
  });

  return `(async()=>{
    const lab=window.__ANIMATION_LAB__;
    if(!lab)throw new Error("No Animation Lab on this page. Run vg playtest open '<game url>/?viewer=1&ui=0' and wait for window.__ANIMATION_LAB__");
    if(lab.busy())throw new Error("Capture in progress");
    const {character,clip,view,views,seconds,params,at}=${input};
    lab.prepareCapture();
    ${options.character === undefined || action === "record" ? "" : "lab.select(character,clip);"}
    if(params)lab.setParameters(params);
    if(view!==undefined)lab.view(view);
    if(at!==undefined){
      const {duration}=lab.state();
      if(duration===null)throw new Error("Use record for live scenarios");
      if(at>duration)throw new Error("Time exceeds clip duration");
      lab.seek(at);
    }
    ${SCRIPTS[action]}
  })()`;
};

const MEDIA = {
  frame: /^data:image\/png;base64$/u,
  record: /^data:video\/(?:mp4|webm)(?:;[^,]*)?;base64$/u,
  sheet: /^data:image\/jpeg;base64$/u,
} as const;

const save = (value: JsonValue | undefined, path: string, kind: keyof typeof MEDIA) => {
  if (!isJsonString(value)) {
    throw new Error("Expected media data from Animation Lab");
  }

  const comma = value.indexOf(",");

  if (comma === -1 || !MEDIA[kind].test(value.slice(0, comma).toLowerCase())) {
    throw new Error("Unexpected capture format");
  }

  const bytes = Buffer.from(value.slice(comma + 1), "base64");

  if (!bytes.length) {
    throw new Error("Empty capture");
  }

  writeFileSync(path, bytes);

  return path;
};

/** Save an action's media at `path` and return what is left to print. */
export const saveEvidence = (action: Action, result: JsonValue, path: string) => {
  if (
    action === "compare" &&
    isJsonObject(result) &&
    isJsonObject(result.before) &&
    isJsonObject(result.after)
  ) {
    const ext = nodePath.extname(path);
    const before = `${path.slice(0, path.length - ext.length)}.before${ext}`;
    const { image, ...report } = result.after;

    return {
      after: { path: save(image, path, "sheet"), ...report },
      before: { path: save(result.before.image, before, "sheet"), report: result.before.report },
    };
  }

  if (action === "baseline" && isJsonObject(result)) {
    const { image, ...report } = result;

    return { path: save(image, path, "sheet"), ...report };
  }

  return { path: save(result, path, action === "record" || action === "frame" ? action : "sheet") };
};

const hasFailure = (result: JsonValue) =>
  Array.isArray(result) &&
  result.some(
    (entry) =>
      isJsonObject(entry) &&
      Array.isArray(entry.findings) &&
      entry.findings.some((finding) => isJsonObject(finding) && finding.status === "fail"),
  );

const messageOf = z.instanceof(Error).transform(({ message }) => message);

const command = (action: Action, description: string, own: ArgsDef = {}) => {
  const args: ArgsDef = { ...own, ...outputArgs };

  return defineCommand({
    args,
    meta: { name: action, description },
    run: ({ args: given, rawArgs }) => {
      assertKnownFlags(rawArgs, args);
      const options = optionsSchema.parse(given);
      let script: string;

      try {
        script = animationScript(action, options);
      } catch (error) {
        consola.error(messageOf.parse(error));
        process.exit(2);
      }

      try {
        const browser = new GameBrowser(
          ensureAgentBrowser().bin,
          agentBrowserSession() ?? projectSessionId(),
        );

        const result = browser.evaluate(script);

        const output =
          options.out === undefined ? result : saveEvidence(action, result, options.out);

        if (!writeStructured(output, options)) {
          writeJson(output);
        }

        if (action === "test" && hasFailure(result)) {
          process.exitCode = 1;
        }
      } catch (error) {
        consola.error(messageOf.parse(error));
        process.exit(1);
      }
    },
  });
};

/** `vg animation`: one subcommand per call of the page's `window.__ANIMATION_LAB__`. */
export const animationCommand = defineCommand({
  meta: {
    name: "animation",
    description:
      "Check and capture a game's animation in its open Animation Lab viewer (`vg playtest open '<game url>/?viewer=1&ui=0'` first).",
  },
  subCommands: {
    analyze: command("analyze", "Check one clip's motion: feet, joints and loop seam.", {
      ...target,
      params,
    }),
    baseline: command(
      "baseline",
      "Save a contact sheet and report, and keep them in the browser for `compare`.",
      { ...target, out: out("Save the JPEG sheet here."), params, views },
    ),
    capture: command("capture", "Save a contact sheet of eight poses across a clip.", {
      ...target,
      out: out("Save the JPEG sheet here."),
      params,
      views,
    }),
    compare: command(
      "compare",
      "Capture a clip again and report it beside its baseline of the same views.",
      {
        ...target,
        out: out("Save the new JPEG sheet here, and the baseline beside it as <name>.before.jpg."),
        params,
        views,
      },
    ),
    describe: command(
      "describe",
      "List characters and clips with the viewer's camera presets and parameters.",
    ),
    frame: command("frame", "Save one full-size frame of a clip as PNG.", {
      ...target,
      at,
      out: out("Save the PNG here."),
      params,
      view,
    }),
    guidance: command("guidance", "Print the checklist for authoring locomotion."),
    inspect: command("inspect", "Print the viewer's state and the pose at one time.", {
      ...target,
      at,
      params,
      view,
    }),
    list: command("list", "List every character with its clips and live scenarios."),
    record: command("record", "Record a clip or live scenario from its start as video.", {
      ...target,
      out: out("Save the video here, WebM or MP4 as the browser records it."),
      params,
      seconds: { type: "string", description: "Length, up to 30 seconds (default 3)." },
      view,
    }),
    test: command("test", "Check every clip of every character. Exits 1 when a check fails.", {
      params,
    }),
  },
});
