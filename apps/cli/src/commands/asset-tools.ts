import { consola } from "consola";

import { HOSTED_ASSET_TOOL_NAMES } from "@repo/contract/asset/recipe-schema";

import { rawTool, runRawTool } from "../lib/raw-tools.ts";
import type { RawTool } from "../lib/raw-tools.ts";
import { parseWhere, takeFlag } from "../lib/where.ts";

/**
 * The local `vg asset` tools: image, sprite and tilemap work the skills run, each parsing its own flags.
 */
export const ASSET_TOOLS = {
  "align-framing": {
    description: "Crop or align a reference image to a render's framing.",
    load: rawTool(async () => await import("./asset/align-framing.ts")),
  },
  "inspect-aseprite": {
    description: "Parse an .aseprite file into JSON: frames, layers, tags, optional cel decode.",
    load: rawTool(async () => await import("./asset/inspect-aseprite.ts")),
  },
  "chroma-clean": {
    description: "Key out a chroma background, trim fringe and despill.",
    load: rawTool(async () => await import("./asset/chroma-clean.ts")),
  },
  "compare-reference": {
    description: "Put a reference shot beside a capture, plus a blurred twin.",
    load: rawTool(async () => await import("./asset/compare-reference.ts")),
  },
  "inspect-image": {
    description: "Report image sizes, a sheet's filled and empty cells, and faulty frames.",
    load: rawTool(async () => await import("./asset/inspect-image.ts")),
  },
  "manifest-check": {
    description: "Check an asset manifest against the files on disk.",
    load: rawTool(async () => await import("./asset/manifest-check.ts")),
  },
  "manifest-export-json": {
    description: "Convert an assets_index.lua manifest to JSON.",
    load: rawTool(async () => await import("./asset/manifest-export-json.ts")),
  },
  "normalize-canvas": {
    description: "Pad frames to one canvas size with a shared baseline.",
    load: rawTool(async () => await import("./asset/normalize-canvas.ts")),
  },
  "pack-spritesheet": {
    description: "Pack a folder of frames into a spritesheet plus JSON.",
    load: rawTool(async () => await import("./asset/pack-spritesheet.ts")),
  },
  "pixel-snapper": {
    description: "Snap an image, or every cell of a sheet, onto a true pixel grid.",
    load: rawTool(async () => await import("./asset/pixel-snapper.ts")),
  },
  "slice-spritesheet": {
    description: "Turn a generated pose board into clean, aligned animation frames.",
    load: rawTool(async () => await import("./asset/slice-spritesheet.ts")),
  },
  "rebuild-object": {
    description: "Rebuild an object from a reference image as rigged three.js code.",
    load: rawTool(async () => await import("./asset/rebuild-object.ts")),
  },
  "render-threejs": {
    description: "Render a three.js factory from fixed cameras for review (local or hosted).",
    load: rawTool(async () => await import("./asset/render-threejs.ts")),
  },
  "scale-image": {
    description: "Scale a PNG: nearest-neighbour upscale or Lanczos resize.",
    load: rawTool(async () => await import("./asset/scale-image.ts")),
  },
  "sprite-baseline": {
    description: "Measure or fix sprites' feet baseline and centre.",
    load: rawTool(async () => await import("./asset/sprite-baseline.ts")),
  },
  "sprite-presets": {
    description: "List animation presets: frames, timing and poses per action.",
    load: rawTool(async () => await import("./asset/sprite-presets.ts")),
  },
  "sprite-prompt": {
    description: "Write the prompt for a sprite anchor or pose board, or to repair a board.",
    load: rawTool(async () => await import("./asset/sprite-prompt.ts")),
  },
  "tilemap-editor": {
    description: "Edit a tilemap in the browser, or export tileset grids and map renders.",
    load: rawTool(async () => await import("./asset/tilemap-editor.ts")),
  },
} satisfies Record<string, RawTool>;

/** True when `vg asset <name>` is one of the local tools, which parse their own flags. */
export const isAssetTool = (name: string | undefined) =>
  name !== undefined && Object.hasOwn(ASSET_TOOLS, name);

const fail = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

const hostedTool = (name: string | undefined) =>
  HOSTED_ASSET_TOOL_NAMES.find((tool) => tool === name);

/**
 * Run `vg asset <tool> …` with the tool's raw arguments. The tools ship inside the CLI, so they
 * run here unless `--where cloud` sends them to Vibedgames' servers (`asset.<camelCase tool>`).
 */
export const runAssetTool = async (argv: readonly string[]) => {
  const [name, ...args] = argv;
  const { rest, value: where } = takeFlag(args, "--where");

  if (parseWhere(where, fail) !== "cloud") {
    await runRawTool("asset", ASSET_TOOLS, [name ?? "", ...rest]);

    return;
  }

  const tool = hostedTool(name) ?? fail(`vg asset ${name ?? ""} only runs on this machine.`);
  const { runToolInCloud } = await import("./asset/tool-cloud.ts");
  await runToolInCloud(tool, rest);
};
