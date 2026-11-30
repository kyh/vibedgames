import { defineCommand } from "citty";
import { consola } from "consola";

type AssetRun = (argv: readonly string[]) => void;

interface AssetTool {
  description: string;
  load: () => Promise<AssetRun>;
}

const tool = (load: () => Promise<{ run: AssetRun }>) => async () => {
  const module = await load();

  return module.run;
};

/**
 * Every `vg asset` tool. Each parses its own flags (they predate citty and
 * print their own usage), so index.ts hands it the raw arguments before citty
 * parses anything.
 */
export const ASSET_TOOLS = {
  "align-framing": {
    description: "Crop or align a reference image to a render's framing (needs uv).",
    load: tool(async () => await import("./asset/align-framing.js")),
  },
  "aseprite-inspect": {
    description: "Parse an .aseprite file into JSON: frames, layers, tags, optional cel decode.",
    load: tool(async () => await import("./asset/aseprite-inspect.js")),
  },
  "build-sequence-gif": {
    description: "Assemble ordered frames into an animated GIF preview.",
    load: tool(async () => await import("./asset/build-sequence-gif.js")),
  },
  "chroma-clean": {
    description: "Key out a chroma background, trim fringe and despill.",
    load: tool(async () => await import("./asset/chroma-clean.js")),
  },
  "image-util": {
    description: "Report PNG sizes, nearest-neighbour upscale, or Lanczos resize.",
    load: tool(async () => await import("./asset/image-util.js")),
  },
  "manifest-check": {
    description: "Check an asset manifest against the files on disk.",
    load: tool(async () => await import("./asset/manifest-check.js")),
  },
  "manifest-export-json": {
    description: "Convert an assets_index.lua manifest to JSON.",
    load: tool(async () => await import("./asset/manifest-export-json.js")),
  },
  "normalize-canvas": {
    description: "Pad frames to one canvas size with a shared baseline.",
    load: tool(async () => await import("./asset/normalize-canvas.js")),
  },
  "normalize-factory": {
    description: "Strip generator metadata from image-to-threejs factory output.",
    load: tool(async () => await import("./asset/normalize-factory.js")),
  },
  "pack-spritesheet": {
    description: "Pack a folder of frames into a spritesheet plus JSON.",
    load: tool(async () => await import("./asset/pack-spritesheet.js")),
  },
  "pixel-snapper": {
    description: "Snap a generated image onto a true pixel grid with a reduced palette.",
    load: tool(async () => await import("./asset/pixel-snapper.js")),
  },
  "pixel-snapper-sheet": {
    description: "Pixel-snap each cell of a known-layout spritesheet.",
    load: tool(async () => await import("./asset/pixel-snapper-sheet.js")),
  },
  "process-sheet": {
    description: "Turn a generated pose board into clean, aligned animation frames.",
    load: tool(async () => await import("./asset/process-sheet.js")),
  },
  "recover-component-frames": {
    description: "Recover frames from a pose board by connected components.",
    load: tool(async () => await import("./asset/recover-component-frames.js")),
  },
  "ref-sxs": {
    description: "Put a reference shot beside a capture, plus a blurred twin.",
    load: tool(async () => await import("./asset/ref-sxs.js")),
  },
  "render-model": {
    description: "Render a three.js factory from fixed cameras for review (needs uv).",
    load: tool(async () => await import("./asset/render-model.js")),
  },
  "sheet-probe": {
    description: "Probe a spritesheet or folder for frame grid and empty cells.",
    load: tool(async () => await import("./asset/sheet-probe.js")),
  },
  "sheet-qc": {
    description: "Quality-check a spritesheet: frame drift, clipping, jitter.",
    load: tool(async () => await import("./asset/sheet-qc.js")),
  },
  "size-contract": {
    description: "Derive, audit or prompt for a sprite size contract.",
    load: tool(async () => await import("./asset/size-contract.js")),
  },
  sizes: {
    description: "List every image's dimensions under a folder (CSV/JSON).",
    load: tool(async () => await import("./asset/sizes.js")),
  },
  "sprite-baseline": {
    description: "Measure or fix sprites' feet baseline and centre.",
    load: tool(async () => await import("./asset/sprite-baseline.js")),
  },
  "sprite-presets": {
    description: "List animation presets: frames, timing and poses per action.",
    load: tool(async () => await import("./asset/sprite-presets.js")),
  },
  "sprite-prompt": {
    description: "Write the generation prompt for a sprite anchor or pose board.",
    load: tool(async () => await import("./asset/sprite-prompt.js")),
  },
  "tilemap-editor": {
    description: "Edit a tilemap in the browser, or export tileset grids and map renders.",
    load: tool(async () => await import("./asset/tilemap-editor.js")),
  },
} satisfies Record<string, AssetTool>;

const isAssetTool = (name: string): name is keyof typeof ASSET_TOOLS =>
  Object.hasOwn(ASSET_TOOLS, name);

const usage = () =>
  [
    "Usage: vg asset <tool> [args]",
    "",
    ...Object.entries(ASSET_TOOLS).map(
      ([name, entry]) => `  ${name.padEnd(26)}${entry.description}`,
    ),
  ].join("\n");

/** Run `vg asset <tool> …` with the tool's raw arguments. */
export const runAsset = async (argv: readonly string[]) => {
  const [name = "", ...rest] = argv;

  if (name === "" || name === "--help" || name === "-h") {
    console.log(usage());
    process.exit(0);
  }

  if (!isAssetTool(name)) {
    consola.error(`Unknown asset tool: ${name}\n\n${usage()}`);
    process.exit(2);
  }

  const run = await ASSET_TOOLS[name].load();
  run(rest);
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
