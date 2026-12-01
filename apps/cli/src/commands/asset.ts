import { defineCommand } from "citty";

import { rawTool, runRawTool } from "../lib/raw-tools.ts";
import type { RawTool } from "../lib/raw-tools.ts";

/**
 * Every `vg asset` tool: local image, sprite and tilemap work the skills run.
 */
export const ASSET_TOOLS = {
  "align-framing": {
    description: "Crop or align a reference image to a render's framing (needs uv).",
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
    description: "Rebuild an object from a reference image as rigged three.js code (needs uv).",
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
    description: "Render a three.js factory from fixed cameras for review (needs uv).",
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

/** Run `vg asset <tool> …` with the tool's raw arguments. */
export const runAsset = async (argv: readonly string[]) => {
  await runRawTool("asset", ASSET_TOOLS, argv);
};

export const assetCommand = defineCommand({
  meta: {
    description:
      "Local image, sprite and tilemap tools the skills run (`vg asset --help` lists them). All arguments pass through to the tool.",
    name: "asset",
  },
  run: async ({ rawArgs }) => {
    await runAsset(rawArgs);
  },
});
