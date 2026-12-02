import { consola } from "consola";

import { HOSTED_ASSET_TOOLS } from "@repo/contract/asset/recipe-schema";

import { rawTool, runRawTool } from "../lib/raw-tools.ts";
import type { RawTool } from "../lib/raw-tools.ts";
import { parseWhere } from "../lib/where.ts";

/**
 * The local `vg asset` tools: image, sprite and tilemap work the skills run, each parsing its own flags.
 */
export const ASSET_TOOLS = {
  "align-framing": {
    description: "Crop or align a reference image to a render's framing.",
    load: rawTool(async () => await import("./asset/align-framing.ts")),
  },
  "aseprite-inspect": {
    description: "Parse an .aseprite file into JSON: frames, layers, tags, optional cel decode.",
    load: rawTool(async () => await import("./asset/aseprite-inspect.ts")),
  },
  "build-sequence-gif": {
    description: "Assemble ordered frames into an animated GIF preview.",
    load: rawTool(async () => await import("./asset/build-sequence-gif.ts")),
  },
  "chroma-clean": {
    description: "Key out a chroma background, trim fringe and despill.",
    load: rawTool(async () => await import("./asset/chroma-clean.ts")),
  },
  "image-util": {
    description: "Report PNG sizes, nearest-neighbour upscale, or Lanczos resize.",
    load: rawTool(async () => await import("./asset/image-util.ts")),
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
  "normalize-factory": {
    description: "Strip generator metadata from image-to-threejs factory output.",
    load: rawTool(async () => await import("./asset/normalize-factory.ts")),
  },
  "pack-spritesheet": {
    description: "Pack a folder of frames into a spritesheet plus JSON.",
    load: rawTool(async () => await import("./asset/pack-spritesheet.ts")),
  },
  "pixel-snapper": {
    description: "Snap a generated image onto a true pixel grid with a reduced palette.",
    load: rawTool(async () => await import("./asset/pixel-snapper.ts")),
  },
  "pixel-snapper-sheet": {
    description: "Pixel-snap each cell of a known-layout spritesheet.",
    load: rawTool(async () => await import("./asset/pixel-snapper-sheet.ts")),
  },
  "process-sheet": {
    description: "Turn a generated pose board into clean, aligned animation frames.",
    load: rawTool(async () => await import("./asset/process-sheet.ts")),
  },
  "rebuild-object": {
    description: "Rebuild an object from a reference image as rigged three.js code.",
    load: rawTool(async () => await import("./asset/rebuild-object.ts")),
  },
  "recover-component-frames": {
    description: "Recover frames from a pose board by connected components.",
    load: rawTool(async () => await import("./asset/recover-component-frames.ts")),
  },
  "ref-sxs": {
    description: "Put a reference shot beside a capture, plus a blurred twin.",
    load: rawTool(async () => await import("./asset/ref-sxs.ts")),
  },
  "render-model": {
    description: "Render a three.js factory from fixed cameras for review (local or hosted).",
    load: rawTool(async () => await import("./asset/render-model.ts")),
  },
  "sheet-probe": {
    description: "Probe a spritesheet or folder for frame grid and empty cells.",
    load: rawTool(async () => await import("./asset/sheet-probe.ts")),
  },
  "sheet-qc": {
    description: "Quality-check a spritesheet: frame drift, clipping, jitter.",
    load: rawTool(async () => await import("./asset/sheet-qc.ts")),
  },
  "size-contract": {
    description: "Derive, audit or prompt for a sprite size contract.",
    load: rawTool(async () => await import("./asset/size-contract.ts")),
  },
  sizes: {
    description: "List every image's dimensions under a folder (CSV/JSON).",
    load: rawTool(async () => await import("./asset/sizes.ts")),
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
    description: "Write the generation prompt for a sprite anchor or pose board.",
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

const takeWhere = (argv: readonly string[]) => {
  const at = argv.findIndex((arg) => arg === "--where" || arg.startsWith("--where="));

  if (at === -1) {
    return { rest: argv, where: "auto" };
  }

  const arg = argv[at] ?? "";
  const inline = arg.startsWith("--where=");
  const where = inline ? arg.slice("--where=".length) : argv[at + 1];

  return { rest: argv.filter((_, i) => i !== at && (inline || i !== at + 1)), where };
};

const hostedTool = (name: string | undefined) => HOSTED_ASSET_TOOLS.find((tool) => tool === name);

/**
 * Run `vg asset <tool> …` with the tool's raw arguments. The tools ship inside the CLI, so they
 * run here unless `--where cloud` sends them to vibedgames' servers (the `tool` recipe).
 */
export const runAssetTool = async (argv: readonly string[]) => {
  const [name, ...args] = argv;
  const { rest, where } = takeWhere(args);

  if (parseWhere(where, fail) !== "cloud") {
    await runRawTool("asset", ASSET_TOOLS, [name ?? "", ...rest]);

    return;
  }

  const tool = hostedTool(name) ?? fail(`vg asset ${name ?? ""} only runs on this machine.`);
  const { runToolInCloud } = await import("./asset/tool-cloud.ts");
  await runToolInCloud(tool, rest);
};
