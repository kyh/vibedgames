import type { ImageToolName } from "@repo/contract/asset/image-tools";

import type { ORPCContext } from "../orpc.ts";
import { os, requireSession } from "../orpc.ts";
import { submitRecipe } from "./recipe-jobs.ts";

const authed = os.asset.use(requireSession);

type FlagValue = boolean | number | string | readonly number[] | undefined;

interface Flags {
  readonly [field: string]: FlagValue;
}

/** The fields that are on by default: the command has a `--no-…` flag for each. */
const ON_BY_DEFAULT = new Set(["decontam", "pixel_snap", "upscale"]);

const flagOf = (field: string, value: FlagValue) => {
  const name = field.replaceAll("_", "-");

  if (value === undefined) {
    return [];
  }

  if (value === true) {
    return ON_BY_DEFAULT.has(field) ? [] : [`--${name}`];
  }

  if (value === false) {
    return ON_BY_DEFAULT.has(field) ? [`--no-${name}`] : [];
  }

  return [`--${name}=${String(value)}`];
};

/** A command's flags for these fields: the same names with dashes, a list joined with commas. */
const flagsOf = (flags: Flags) =>
  Object.entries(flags).flatMap(([field, value]) => flagOf(field, value));

interface ToolRun {
  archive_url?: string;
  args: readonly string[];
  /** Each input file's URL, by the name the arguments give it. */
  files?: Readonly<Record<string, string | undefined>>;
  wait_seconds: number;
}

const runTool = async (context: ORPCContext, tool: ImageToolName, run: ToolRun) => {
  const files = Object.entries(run.files ?? {}).flatMap(([name, url]) =>
    url === undefined ? [] : [{ name, url }],
  );

  return await submitRecipe(context, "tool", {
    archive_url: run.archive_url,
    args: [...run.args],
    input_names: files.map(({ name }) => name),
    input_urls: files.map(({ url }) => url),
    tool,
    wait_seconds: run.wait_seconds,
  });
};

/** `frame-01.png`, `frame-02.png`… in the order given: the names the folder commands look for. */
const asFrames = (urls: readonly string[]) =>
  Object.fromEntries(
    urls.map((url, index) => [`frame-${String(index + 1).padStart(2, "0")}.png`, url]),
  );

/** The hosted `vg asset` image tools: each turns its typed fields into the command's own flags. */
export const imageToolRouter = {
  alignFraming: authed.alignFraming.handler(async ({ context, input }) => {
    const {
      box,
      image_url: image,
      reference_url: reference,
      render_url: render,
      wait_seconds,
      zoom,
      ...flags
    } = input;

    return await runTool(
      context,
      "align-framing",
      image === undefined
        ? {
            args: [
              "align",
              "--reference=reference.png",
              "--render=render.png",
              "--out=out/aligned.png",
              ...flagsOf(flags),
            ],
            files: { "reference.png": reference, "render.png": render },
            wait_seconds,
          }
        : {
            args: ["crop", "--image=image.png", "--out=out/crop.png", ...flagsOf({ box, zoom })],
            files: { "image.png": image },
            wait_seconds,
          },
    );
  }),

  chromaClean: authed.chromaClean.handler(async ({ context, input }) => {
    const { image_urls: images, mode, wait_seconds, ...flags } = input;
    const files = asFrames(images);

    return await runTool(context, "chroma-clean", {
      args: [
        mode,
        ...(mode === "key"
          ? ["--input=frame-01.png", "--out=out/frame-01.png"]
          : ["--input=.", "--out-dir=out"]),
        ...flagsOf(flags),
      ],
      files,
      wait_seconds,
    });
  }),

  compareReference: authed.compareReference.handler(async ({ context, input }) => {
    const { game_url: game, reference_url: reference, wait_seconds, ...flags } = input;

    return await runTool(context, "compare-reference", {
      args: [
        "--ref=reference.png",
        "--game=game.png",
        "--out=out/comparison.png",
        ...flagsOf(flags),
      ],
      files: { "game.png": game, "reference.png": reference },
      wait_seconds,
    });
  }),

  inspectAseprite: authed.inspectAseprite.handler(async ({ context, input }) => {
    const { aseprite_url: file, wait_seconds, ...flags } = input;

    return await runTool(context, "inspect-aseprite", {
      args: ["sprite.aseprite", ...flagsOf(flags)],
      files: { "sprite.aseprite": file },
      wait_seconds,
    });
  }),

  inspectImage: authed.inspectImage.handler(async ({ context, input }) => {
    const { image_urls: images, wait_seconds, ...flags } = input;
    const files = asFrames(images);

    return await runTool(context, "inspect-image", {
      args: [...Object.keys(files), "--json", ...flagsOf(flags)],
      files,
      wait_seconds,
    });
  }),

  manifestCheck: authed.manifestCheck.handler(async ({ context, input }) => {
    const { archive_url, wait_seconds, ...flags } = input;

    return await runTool(context, "manifest-check", {
      archive_url,
      args: flagsOf(flags),
      wait_seconds,
    });
  }),

  normalizeCanvas: authed.normalizeCanvas.handler(async ({ context, input }) => {
    const { image_urls: images, wait_seconds, ...flags } = input;

    return await runTool(context, "normalize-canvas", {
      args: ["--input-dir=.", "--out-dir=out", ...flagsOf(flags)],
      files: asFrames(images),
      wait_seconds,
    });
  }),

  packSpritesheet: authed.packSpritesheet.handler(async ({ context, input }) => {
    const { image_urls: images, wait_seconds, ...flags } = input;

    return await runTool(context, "pack-spritesheet", {
      args: ["--input-dir=.", "--out=out/sheet.png", ...flagsOf(flags)],
      files: asFrames(images),
      wait_seconds,
    });
  }),

  pixelSnapper: authed.pixelSnapper.handler(async ({ context, input }) => {
    const { image_url: image, wait_seconds, ...flags } = input;

    return await runTool(context, "pixel-snapper", {
      args: ["image.png", "out/snapped.png", ...flagsOf(flags)],
      files: { "image.png": image },
      wait_seconds,
    });
  }),

  scaleImage: authed.scaleImage.handler(async ({ context, input }) => {
    const { factor, image_url: image, size, wait_seconds } = input;

    return await runTool(context, "scale-image", {
      args: [
        size === undefined ? "upscale" : "resize",
        "image.png",
        "out/scaled.png",
        ...flagsOf({ factor, size }),
      ],
      files: { "image.png": image },
      wait_seconds,
    });
  }),

  sliceSpritesheet: authed.sliceSpritesheet.handler(async ({ context, input }) => {
    const {
      character_url: character,
      image_url: board,
      patch_url: patch,
      wait_seconds,
      ...flags
    } = input;

    return await runTool(context, "slice-spritesheet", {
      args: [
        "board.png",
        "--out-dir=out",
        "--json",
        "--character=character.json",
        ...flagsOf({ ...flags, patch: patch === undefined ? undefined : "patch.png" }),
      ],
      files: { "board.png": board, "character.json": character, "patch.png": patch },
      wait_seconds,
    });
  }),

  spriteBaseline: authed.spriteBaseline.handler(async ({ context, input }) => {
    const { fix, image_urls: images, wait_seconds, ...flags } = input;

    return await runTool(context, "sprite-baseline", {
      args: [
        ".",
        "--json=out/report.json",
        ...flagsOf({ ...flags, out_dir: fix ? "out" : undefined }),
      ],
      files: asFrames(images),
      wait_seconds,
    });
  }),

  spritePresets: authed.spritePresets.handler(async ({ context, input }) => {
    const { wait_seconds, ...flags } = input;
    const list = input.action === undefined && !input.list_profiles;

    return await runTool(context, "sprite-presets", {
      args: ["--json", ...flagsOf({ ...flags, list })],
      wait_seconds,
    });
  }),

  spritePrompt: authed.spritePrompt.handler(async ({ context, input }) => {
    const { mode, wait_seconds, ...flags } = input;

    return await runTool(context, "sprite-prompt", {
      args: [mode, ...flagsOf(flags)],
      wait_seconds,
    });
  }),
};
