import { z } from "zod";

import { camelCase } from "./camel-case.ts";
import { mediaUrl, waitSeconds } from "./job-fields.ts";

/** The `vg asset` image and sprite tools that also run hosted, each as its own procedure and MCP tool. */
export const IMAGE_TOOL_NAMES = [
  "align-framing",
  "chroma-clean",
  "compare-reference",
  "inspect-aseprite",
  "inspect-image",
  "manifest-check",
  "normalize-canvas",
  "pack-spritesheet",
  "pixel-snapper",
  "scale-image",
  "slice-spritesheet",
  "sprite-baseline",
  "sprite-presets",
  "sprite-prompt",
] as const;

export type ImageToolName = (typeof IMAGE_TOOL_NAMES)[number];

/** The most images one call takes. */
export const MAX_TOOL_IMAGES = 32;

const images = (what: string) =>
  z
    .array(mediaUrl("A PNG"))
    .min(1)
    .max(MAX_TOOL_IMAGES)
    .describe(
      `${what}, in order: PNG URLs generate or another asset step returned, or local files put through generate upload. Each keeps its place in the results as frame-01, frame-02 and so on`,
    );

const pixelSize = (what: string) =>
  z
    .string()
    .regex(/^[1-9]\d{0,4}x[1-9]\d{0,4}$/u)
    .describe(`${what}, as WIDTHxHEIGHT in pixels`);

const count = (what: string) => z.number().int().positive().describe(what);

const pixels = (what: string) => z.number().int().min(0).describe(what);

const hexColor = (what: string) =>
  z
    .string()
    .regex(/^#[\da-f]{6}$/iu)
    .describe(`${what}, as #RRGGBB`);

const chroma = hexColor("The flat background colour to key out").default("#00FF00");

const action = z.string().min(1).max(64);

const box = (what: string) =>
  z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .describe(`${what}, as [x0, y0, x1, y1]`);

const alignFramingInput = z
  .object({
    bg_threshold: pixels(
      "How far a pixel's colour must be from the background to count as the subject; 30 by default",
    ).optional(),
    box: box("Crop `image_url` to this region, in fractions of its width and height").optional(),
    image_url: mediaUrl("The PNG to crop and zoom, with `box`").optional(),
    ref_bbox: box(
      "Where the subject is in the reference, when it is found wrong: pixels, or fractions from 0 to 1",
    ).optional(),
    reference_url: mediaUrl("The reference photo, a PNG, with `render_url`").optional(),
    render_bbox: box("Where the subject is in the render, in the same units").optional(),
    render_url: mediaUrl("The render to crop to the reference's framing, a PNG").optional(),
    wait_seconds: waitSeconds,
    zoom: count("How many times larger to draw the `box` region; 2 by default").optional(),
  })
  .refine(
    (input) =>
      input.image_url === undefined
        ? input.reference_url !== undefined && input.render_url !== undefined
        : input.box !== undefined,
    "Give `reference_url` with `render_url` to align a render, or `image_url` with `box` to crop.",
  );

const chromaCleanInput = z
  .object({
    chroma,
    decontam: z
      .boolean()
      .default(true)
      .describe("`clean`: take the background's tint out of half-transparent edge pixels"),
    despill_radius: pixels(
      "`clean`: how far in from the edge to remove colour spill, in pixels; 2 by default",
    ).optional(),
    edge_radius: pixels(
      "`fringe` and `despill`: how wide an edge band to work on, in pixels",
    ).optional(),
    fringe_radius: pixels(
      "`clean`: how wide a fringe of background colour to trim, in pixels; 1 by default",
    ).optional(),
    image_urls: images("The sprites to clean; `key` takes one"),
    keep_largest: z
      .boolean()
      .default(false)
      .describe("`key`: keep only the largest connected shape"),
    mode: z
      .enum(["clean", "key", "fringe", "despill"])
      .default("clean")
      .describe("`clean` does the whole pass; the others do one step of it"),
    tolerance: z
      .number()
      .min(0)
      .optional()
      .describe(
        "`clean` and `key`: how far from `chroma` still counts as background; 90 by default",
      ),
    wait_seconds: waitSeconds,
    whole_image: z
      .boolean()
      .default(false)
      .describe("`despill`: remove spill everywhere, not only at the edge"),
  })
  .refine((input) => input.mode !== "key" || input.image_urls.length === 1, {
    error: "`key` takes one image.",
    path: ["image_urls"],
  });

const compareReferenceInput = z.object({
  blur: z
    .number()
    .int()
    .min(2)
    .optional()
    .describe("How strongly the second picture is blurred; 24 by default"),
  game_url: mediaUrl("A capture of the game, a PNG"),
  height: z
    .number()
    .int()
    .min(64)
    .optional()
    .describe("The height both are drawn at, in pixels; 720 by default"),
  reference_url: mediaUrl("The reference shot, a PNG"),
  wait_seconds: waitSeconds,
});

const inspectAsepriteInput = z.object({
  aseprite_url: mediaUrl("An .ase or .aseprite file"),
  decode_cels: z
    .boolean()
    .default(false)
    .describe("Also unpack the pixels, for each cel's filled bounds"),
  palette_entries: pixels("How many colours of each palette to list; 16 by default").optional(),
  treat_index0_transparent: z
    .boolean()
    .default(false)
    .describe("Indexed sprites: leave palette colour 0 out of the bounds"),
  wait_seconds: waitSeconds,
});

const inspectImageInput = z.object({
  frame: pixelSize("One cell of the sheet; leave it out for sizes alone").optional(),
  image_urls: images("The images or sheets to inspect"),
  wait_seconds: waitSeconds,
});

const manifestCheckInput = z.object({
  archive_url: mediaUrl("A .tar of the game's assets folder with its manifest"),
  manifest: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe("The manifest's path in the archive; assets_index.json is found by itself"),
  root: z
    .string()
    .min(1)
    .max(512)
    .default(".")
    .describe("The folder in the archive whose PNGs the manifest should list"),
  wait_seconds: waitSeconds,
});

const normalizeCanvasInput = z.object({
  canvas: pixelSize("The size every frame ends at").default("256x256"),
  char_fill: z
    .number()
    .positive()
    .max(1)
    .optional()
    .describe("How much of the canvas height the character fills; 0.5 by default"),
  image_urls: images("The animation's frames"),
  pad: pixels("Empty pixels under the feet; 6 by default").optional(),
  pixel_art: z.boolean().default(false).describe("Scale without smoothing, for pixel art"),
  target_height: count("The character's height in pixels, instead of `char_fill`").optional(),
  upscale: z.boolean().default(true).describe("Let a small character be drawn larger"),
  wait_seconds: waitSeconds,
});

const packSpritesheetInput = z.object({
  action: action.default("anim").describe("The animation's name in the JSON"),
  columns: count("Frames per row; one row by default").optional(),
  fps: count("The animation's speed in the JSON").default(10),
  image_urls: images("The frames"),
  wait_seconds: waitSeconds,
});

const pixelSnapperInput = z
  .object({
    cols: count("A spritesheet's columns, with `rows`").optional(),
    image_url: mediaUrl("The PNG to snap"),
    k_colors: count("The palette's size; 16 by default, 256 for a spritesheet").optional(),
    rows: count("A spritesheet's rows, with `cols`").optional(),
    seed: z
      .number()
      .int()
      .optional()
      .describe("The palette search's seed; the same seed gives the same picture"),
    wait_seconds: waitSeconds,
  })
  .refine((input) => (input.cols === undefined) === (input.rows === undefined), {
    error: "`cols` and `rows` go together.",
    path: ["cols"],
  });

const scaleImageInput = z
  .object({
    factor: z
      .number()
      .int()
      .min(1)
      .max(64)
      .optional()
      .describe("Draw every pixel this many times larger, with hard edges, for pixel art"),
    image_url: mediaUrl("The PNG to scale"),
    size: pixelSize("Resize smoothly to this").optional(),
    wait_seconds: waitSeconds,
  })
  .refine(
    (input) => (input.factor === undefined) !== (input.size === undefined),
    "Give `factor` or `size`, not both.",
  );

const sliceSpritesheetInput = z
  .object({
    action: action.describe("What the board animates, for example walk"),
    char_fill: z
      .number()
      .positive()
      .max(1)
      .optional()
      .describe("How much of each frame's height the character fills; 0.5 by default"),
    character_url: mediaUrl(
      "The character.json this character's first action returned, so this one takes its size and palette",
    ).optional(),
    chroma,
    cols: count("The board's columns"),
    frames: count("How many cells hold a pose; every cell by default").optional(),
    image_url: mediaUrl("The pose board, a PNG"),
    leg_color: hexColor(
      "The legs' own colour, when sprite-prompt's `paint_legs` painted them red and blue",
    ).optional(),
    patch_frames: z
      .array(z.number().int().positive())
      .min(1)
      .max(64)
      .optional()
      .describe("The frame numbers to take from `patch_url`, counted from 1"),
    patch_url: mediaUrl("A repaired copy of the board").optional(),
    pixel_snap: z
      .boolean()
      .default(true)
      .describe("Snap the frames to a true pixel grid; turn it off for art that is not pixel art"),
    recover: z
      .boolean()
      .default(false)
      .describe("Find the poses by shape, for a board whose poses left their cells"),
    rows: count("The board's rows"),
    snap_k_colors: count("The snapped palette's size; 16 by default").optional(),
    wait_seconds: waitSeconds,
  })
  .refine((input) => (input.patch_url === undefined) === (input.patch_frames === undefined), {
    error: "`patch_url` and `patch_frames` go together.",
    path: ["patch_url"],
  });

const spriteBaselineInput = z.object({
  fix: z
    .boolean()
    .default(false)
    .describe("Return the sprites moved to the target, not only the measurements"),
  frame: pixelSize("One frame's size"),
  image_urls: images("The sprites or sheets to measure"),
  target_bottom: pixels(
    "The row the feet should stand on, counted from the top; the last row by default",
  ).optional(),
  target_center_x: pixels("The column to centre each sprite on; left alone by default").optional(),
  wait_seconds: waitSeconds,
});

const spritePresetsInput = z
  .object({
    action: action
      .optional()
      .describe("One action's preset, for example walk; every action without it"),
    coerce_frames: count(
      "With `action`: the nearest frame count that action supports to this one",
    ).optional(),
    list_profiles: z
      .boolean()
      .default(false)
      .describe("List the profiles and the actions each covers instead"),
    profile: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("Keep to one kind of game's actions, as `list_profiles` names them"),
    wait_seconds: waitSeconds,
  })
  .refine((input) => input.coerce_frames === undefined || input.action !== undefined, {
    error: "`coerce_frames` needs `action`.",
    path: ["coerce_frames"],
  });

const spritePromptInput = z
  .object({
    action: action
      .optional()
      .describe("`pose-board` and `repair`: what the board animates, for example walk"),
    anchor_context: z
      .string()
      .max(1000)
      .optional()
      .describe("`anchor`: anything else the prompt should say about the subject"),
    chroma: hexColor("The flat background to ask for").default("#00FF00"),
    direction: z
      .enum(["n", "ne", "e", "se", "s", "sw", "w", "nw"])
      .describe("Which way the character faces; s faces the viewer"),
    frame: count("`repair`: the bad frame's number, counted from 1").optional(),
    frame_prompt_style: z
      .enum(["specific", "loose"])
      .optional()
      .describe("`pose-board`: describe each pose, or only the motion; specific by default"),
    frames: count("`pose-board` and `repair`: how many poses the board holds").optional(),
    game_view: z
      .enum(["platformer", "adventure", "rts-oblique", "isometric", "top-down", "generic"])
      .optional()
      .describe("`anchor`: the game's camera; platformer by default"),
    guide_image: z
      .boolean()
      .default(false)
      .describe("Say that a layout guide image goes along with the prompt"),
    mode: z
      .enum(["anchor", "pose-board", "repair"])
      .describe(
        "`anchor` for the reference sprite, `pose-board` for an animation's poses, `repair` to redraw one bad frame of a board",
      ),
    paint_legs: z
      .boolean()
      .default(false)
      .describe(
        "A side-on walk or run: ask for one red and one blue leg, so they take turns; slice-spritesheet's `leg_color` takes the paint off",
      ),
    pose_board: z
      .enum(["six", "eight", "standard", "hires"])
      .optional()
      .describe(
        "The board's grid: six is 3x2, eight is 4x2, standard is 4x3, hires is 4x3 and larger; standard by default",
      ),
    role: z
      .enum(["character", "enemy", "object", "prop", "turret"])
      .optional()
      .describe("`anchor`: what the sprite is; character by default"),
    style: z
      .enum(["lobit-v1", "high-fidelity-v1", "preserve-reference-v1"])
      .optional()
      .describe("`anchor` and `pose-board`: a style paragraph to add"),
    wait_seconds: waitSeconds,
    wrong: z
      .string()
      .min(1)
      .max(1000)
      .optional()
      .describe("`repair`: what is wrong in that frame, in a sentence"),
  })
  .refine(
    (input) =>
      input.mode === "anchor" || (input.action !== undefined && input.frames !== undefined),
    { error: "`pose-board` and `repair` need `action` and `frames`.", path: ["action"] },
  )
  .refine(
    (input) => input.mode !== "repair" || (input.frame !== undefined && input.wrong !== undefined),
    { error: "`repair` needs `frame` and `wrong`.", path: ["frame"] },
  );

/** What each tool does and takes. Its fields are the command's flags; files come in as URLs. */
export const IMAGE_TOOLS = {
  "align-framing": {
    description:
      "Crops a render so its subject fills the frame the way a reference photo's does, for side-by-side review, or crops and zooms one region of an image.",
    input: alignFramingInput,
    title: "Align a render to a reference's framing",
  },
  "chroma-clean": {
    description:
      "Keys a flat chroma background (green by default) out of generated sprites, trims the fringe and removes colour spill.",
    input: chromaCleanInput,
    title: "Key out a sprite's chroma background",
  },
  "compare-reference": {
    description:
      "Puts a reference shot beside a game capture at one height, plus a blurred twin that compares value and colour blocking, for look reviews.",
    input: compareReferenceInput,
    title: "Compare a capture with its reference",
  },
  "inspect-aseprite": {
    description:
      "Parses an Aseprite file (.ase/.aseprite) into JSON: frames and durations, layers, tags, slices, palette.",
    input: inspectAsepriteInput,
    title: "Inspect an Aseprite file",
  },
  "inspect-image": {
    description:
      "Reports PNG sizes and, with `frame`, what a spritesheet's cells hold: the grid, which cells have art, and faulty frames (blank, cut off at the cell edge, off the baseline, out of scale, facing the wrong way).",
    input: inspectImageInput,
    title: "Inspect images and spritesheets",
  },
  "manifest-check": {
    description:
      "Checks an asset manifest (assets_index.json, or a Lua one) against the PNGs beside it: files it does not list, and listed files that are not there.",
    input: manifestCheckInput,
    title: "Check an asset manifest",
  },
  "normalize-canvas": {
    description:
      "Pads every frame of an animation onto one canvas size with a shared feet baseline, so frames stop jumping.",
    input: normalizeCanvasInput,
    title: "Put frames on one canvas",
  },
  "pack-spritesheet": {
    description:
      "Packs frames into one spritesheet PNG and a JSON atlas an engine loads. Follows slice-spritesheet in the pose-board flow.",
    input: packSpritesheetInput,
    title: "Pack frames into a spritesheet",
  },
  "pixel-snapper": {
    description:
      "Snaps a generated image onto a true low-resolution pixel grid with a reduced palette, so fake pixel art becomes real pixel art. Give a spritesheet's `cols` and `rows`, and every cell lands on one shared grid and palette.",
    input: pixelSnapperInput,
    title: "Snap an image to a pixel grid",
  },
  "scale-image": {
    description:
      "Scales a PNG: by a whole `factor` with hard edges for pixel art, or smoothly to a `size`.",
    input: scaleImageInput,
    title: "Scale a PNG",
  },
  "slice-spritesheet": {
    description:
      "Turns a generated pose board (generate image with a sprite-prompt `pose-board` prompt) into clean, aligned, keyed animation frames, pixel-snapped and quality-checked. Returns the packed sheet with its JSON, the frames in `out__runtime__…`, a review GIF, and character.json on a character's first action: give it to the next ones as `character_url`.",
    input: sliceSpritesheetInput,
    title: "Cut a pose board into frames",
  },
  "sprite-baseline": {
    description:
      "Measures where sprites' feet and centre sit in their frames, or moves them to a target.",
    input: spriteBaselineInput,
    title: "Measure or fix a sprite baseline",
  },
  "sprite-presets": {
    description:
      "Lists the animation presets the sprite tools use: frame count, timing and the pose of each frame per action.",
    input: spritePresetsInput,
    title: "List sprite animation presets",
  },
  "sprite-prompt": {
    description:
      "Writes the image-generation prompt for a sprite: its reference picture, a pose board that slice-spritesheet cuts, or the edit that redraws one bad frame. Pass the prompt, in `result.stdout`, to generate image with `background: opaque`.",
    input: spritePromptInput,
    title: "Write a sprite generation prompt",
  },
} as const;

/** The `asset` procedure behind an image tool: the camelCase of its name. */
export const imageToolProcedure = <N extends ImageToolName>(name: N) => camelCase(name);
