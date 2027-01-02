import { z } from "zod";

import { MAX_WAIT_SECONDS } from "../generate/generate-schema.ts";
import { KEEP_REVISIONS } from "../keep-days.ts";
import { MAX_CLIPS } from "../model/model-schema.ts";
import { RIG_CLIPS } from "./rig-clips.ts";

/**
 * The container images recipes run in, the instance each gets, and its price per second while it
 * works: 2x Cloudflare's for the instance's vCPU, memory and disk.
 */
export const RECIPE_IMAGES = {
  blender: { instance: "standard-3", microUsdPerSecond: 122 },
  browser: { instance: "standard-2", microUsdPerSecond: 72 },
  tools: { instance: "standard-2", microUsdPerSecond: 72 },
} as const;

export type RecipeImage = keyof typeof RECIPE_IMAGES;

/** The local programs a recipe needs to run on the caller's machine instead. */
export type RecipeTool =
  | "agent-browser"
  | "blender"
  | "browser"
  | "ffmpeg"
  | "gltf-transform"
  | "ktx"
  | "vg";

/** The cheapest a hosted recipe job bills, in micro-USD; a call to a warm Blender session has no floor. */
export const RECIPE_FLOOR_MICRO = 10_000;

/** How long a Blender session's container stays warm after its last call, in seconds. */
export const SCENE_IDLE_SECONDS = 180;

/**
 * The longest a warm Blender may take to start, reopen the scene, or save a snapshot, in seconds.
 * A scene call can do all three besides its recipe, so its overall limit adds three of these.
 */
export const SCENE_STEP_SECONDS = 120;

/** The longest one call to a warm Blender session may run, in seconds: its recipe cap plus three steps and a margin. */
export const sceneCallSeconds = (name: RecipeName) =>
  RECIPES[name].capSeconds + 3 * SCENE_STEP_SECONDS + 30;

/** Pictures one blender-preview may return: 8 frames from 3 views, or 4 from all 6. */
export const MAX_PREVIEW_PICTURES = 24;

/**
 * What a warm Blender session's container costs per second while it waits for the next call, in
 * micro-USD: 2x Cloudflare's memory and disk for standard-3 (8 GiB, 16 GB); idle CPU is not billed.
 */
export const SCENE_IDLE_MICRO_PER_SECOND = 43;

/** The largest input file a hosted recipe reads, and the largest output it returns, in bytes. */
export const MAX_RECIPE_INPUT_BYTES = 200 * 1024 * 1024;
export const MAX_RECIPE_OUTPUT_BYTES = 64 * 1024 * 1024;

const mediaUrl = (what: string) =>
  z
    .url({ protocol: /^https?$/u })
    .describe(
      `${what}: a URL generate or another asset step returned, or a local file put through generate upload`,
    );

const waitSeconds = z
  .number()
  .int()
  .min(0)
  .max(MAX_WAIT_SECONDS)
  .default(20)
  .describe("How long to wait for the job before returning its id to follow with job status");

const lufs = (fallback: number) =>
  z
    .number()
    .min(-40)
    .max(-5)
    .default(fallback)
    .describe(`Integrated loudness to normalise to, in LUFS; ${fallback} by default`);

const truePeak = z
  .number()
  .min(-9)
  .max(0)
  .default(-1)
  .describe("Ceiling for the true peak in dBTP; -1 by default");

const crf = z
  .number()
  .int()
  .min(0)
  .max(51)
  .default(18)
  .describe("H.264 quality, lower is better and bigger; 18 by default");

export const framesToVideoInput = z.object({
  audio_url: mediaUrl("An audio track to mux under the video, cut to its length").optional(),
  crf,
  fps: z.number().int().min(1).max(120).default(60).describe("Frames per second; 60 by default"),
  frames_url: mediaUrl(
    "A .tar of PNG or JPEG frames, played in file-name order (a local folder is packed for you)",
  ),
  wait_seconds: waitSeconds,
});

export const inspectVideoInput = z.object({
  frames: z
    .array(z.number().int().min(0))
    .max(16)
    .default([])
    .describe("Frame indices to export as PNG stills, e.g. 0,120,240; up to 16"),
  scene_threshold: z
    .number()
    .min(0.01)
    .max(1)
    .default(0.3)
    .describe("How different a frame must be to count as a cut, 0 to 1; 0.3 by default"),
  silence_db: z
    .number()
    .min(-90)
    .max(0)
    .default(-50)
    .describe("Audio below this level in dB counts as silence; -50 by default"),
  silence_min_seconds: z
    .number()
    .min(0.05)
    .max(10)
    .default(0.3)
    .describe("Shortest silence reported, in seconds; 0.3 by default"),
  video_url: mediaUrl("The video to probe"),
  wait_seconds: waitSeconds,
});

export const audioMasterInput = z.object({
  audio_url: mediaUrl("The take to master"),
  fade_in_ms: z.number().int().min(0).max(5000).default(0).describe("Fade-in length in ms"),
  fade_out_ms: z
    .number()
    .int()
    .min(0)
    .max(5000)
    .default(10)
    .describe("Fade-out length in ms; 10 by default, which removes an end click"),
  format: z
    .enum(["ogg", "mp3", "m4a", "wav"])
    .default("ogg")
    .describe("Output codec: `ogg` (Opus, the default), `mp3`, `m4a` (AAC) or `wav`"),
  lufs: lufs(-16),
  mono: z.boolean().default(false).describe("Fold to mono, for one-shot SFX"),
  name: z
    .string()
    .regex(/^[\w-]{1,64}$/u)
    .default("audio")
    .describe("Output file name without its extension; `audio` by default"),
  trim_db: z
    .number()
    .min(-90)
    .max(0)
    .default(-60)
    .describe("Trim leading and trailing audio quieter than this, in dB; -60 by default"),
  true_peak: truePeak,
  wait_seconds: waitSeconds,
});

export const videoToSheetInput = z.object({
  cell_width: z
    .number()
    .int()
    .min(16)
    .max(1024)
    .default(256)
    .describe("Each frame's width in the sheet in px, height kept in proportion; 256 by default"),
  columns: z.number().int().min(1).max(32).default(8).describe("Frames per row; 8 by default"),
  end_seconds: z
    .number()
    .min(0)
    .optional()
    .describe("Where to stop; the end of the video if omitted"),
  fps: z
    .number()
    .min(1)
    .max(60)
    .default(12)
    .describe(
      "Frames sampled per second, 12 by default; lowered so max_frames still spans start to end",
    ),
  max_frames: z
    .number()
    .int()
    .min(1)
    .max(256)
    .default(64)
    .describe("Most frames in the sheet; 64 by default"),
  start_seconds: z.number().min(0).default(0).describe("Where to start, in seconds"),
  video_url: mediaUrl("The video to sample, e.g. an animation generate video returned"),
  wait_seconds: waitSeconds,
});

/** The longest recording a reference capture takes: one moment each. */
export const MAX_REFERENCE_SECONDS = 60;

export const referenceClipInput = z.object({
  moment_seconds: z
    .number()
    .min(0)
    .max(MAX_REFERENCE_SECONDS)
    .optional()
    .describe(
      "Where the dense frame sheet starts, in seconds; found from the biggest change if omitted",
    ),
  video_url: mediaUrl("The recording to cut"),
  wait_seconds: waitSeconds,
});

/** How a frame sheet is laid out: `frames` cells, left to right then down, `step_ms` apart from `start_ms`. */
export const frameSheet = z.object({
  columns: z.number().int().positive(),
  frames: z.number().int().positive(),
  rows: z.number().int().positive(),
  start_ms: z.number().int().min(0),
  step_ms: z.number().positive(),
});

/** What the `reference-clip` recipe reports about the files it writes. */
export const referenceClipResult = z.object({
  duration_ms: z.number().int().positive(),
  fps: z.number().positive(),
  moment: frameSheet,
  overview: frameSheet,
});

/** The files the `reference-clip` recipe writes. */
export const REFERENCE_CLIP_FILES = {
  moment: "moment.jpg",
  overview: "overview.jpg",
  poster: "poster.jpg",
  video: "clip.mp4",
} as const;

export const trailerClip = z.object({
  in_seconds: z.number().min(0).describe("Where the clip starts in its video"),
  out_seconds: z.number().min(0).describe("Where the clip ends in its video"),
  video: z.number().int().min(0).describe("Index into video_urls"),
});

export const trailerRenderInput = z
  .object({
    clips: z
      .array(trailerClip)
      .min(1)
      .max(64)
      .describe('The edit, in order, as JSON: [{"video":0,"in_seconds":1.5,"out_seconds":3}, …]'),
    crf,
    crossfade_seconds: z
      .number()
      .min(0)
      .max(2)
      .default(0)
      .describe("Crossfade between consecutive clips; 0 (hard cuts) by default"),
    fps: z.number().int().min(12).max(120).default(60).describe("Output frame rate; 60 by default"),
    height: z.number().int().min(144).max(2160).default(1080).describe("Output height in px"),
    keep_clip_audio: z
      .boolean()
      .default(false)
      .describe("Keep each clip's own audio under the music; dropped by default"),
    lufs: lufs(-14),
    lut_url: mediaUrl("A .cube colour LUT to grade every clip with").optional(),
    music_gain_db: z
      .number()
      .min(-30)
      .max(6)
      .default(0)
      .describe("Music level against the clip audio, in dB"),
    music_url: mediaUrl("The music bed, cut to the edit's length").optional(),
    true_peak: truePeak,
    video_urls: z.array(mediaUrl("A source video")).min(1).max(32).describe("The source videos"),
    wait_seconds: waitSeconds,
    width: z.number().int().min(256).max(3840).default(1920).describe("Output width in px"),
  })
  .superRefine((input, ctx) => {
    for (const [i, clip] of input.clips.entries()) {
      if (clip.out_seconds <= clip.in_seconds) {
        ctx.addIssue({
          code: "custom",
          message: "out_seconds must be after in_seconds",
          path: ["clips", i, "out_seconds"],
        });
      }

      if (clip.video >= input.video_urls.length) {
        ctx.addIssue({
          code: "custom",
          message: `video ${clip.video} is past the end of video_urls`,
          path: ["clips", i, "video"],
        });
      }
    }
  });

export const convertInput = z.object({
  model_url: mediaUrl("An FBX or OBJ model, e.g. from a motion or 3D generator"),
  wait_seconds: waitSeconds,
});

export const addAnimationsInput = z
  .object({
    animation_urls: z
      .array(
        mediaUrl(
          "A GLB or FBX holding an animation, on the model's rig or any other humanoid skeleton (Mixamo, SMPL, UE5)",
        ),
      )
      .min(1)
      .max(MAX_CLIPS)
      .describe(`The animations to add, up to ${MAX_CLIPS}`),
    in_place: z
      .boolean()
      .default(false)
      .describe(
        "Drop the root's horizontal travel when retargeting, for a clip the game moves itself",
      ),
    keep_animations: z
      .boolean()
      .default(true)
      .describe("Keep the animations model_url already has; false keeps only the added ones"),
    model_url: mediaUrl("The rigged character GLB the animations should play on"),
    names: z
      .array(z.string().min(1).max(64))
      .max(MAX_CLIPS)
      .optional()
      .describe("A name per animation, in order; each file's own animation name if omitted"),
    wait_seconds: waitSeconds,
  })
  .refine(
    (input) => input.names === undefined || input.names.length === input.animation_urls.length,
    {
      error: "names needs one entry per animation_urls entry, or none",
      path: ["names"],
    },
  );

export const compressTexturesInput = z.object({
  format: z
    .enum(["webp", "ktx2", "png", "jpeg"])
    .default("webp")
    .describe(
      "`webp` (the default, small on disk), `ktx2` (Basis, small in GPU memory, needs KTX2Loader), `png` or `jpeg`",
    ),
  size: z
    .number()
    .int()
    .min(16)
    .max(8192)
    .default(1024)
    .describe("Resize every texture to fit within this many px; 1024 by default"),
  model_url: mediaUrl("The GLB whose textures to resize and recompress"),
  quality: z.number().int().min(1).max(100).default(85).describe("Lossy quality; 85 by default"),
  wait_seconds: waitSeconds,
});

export const bakeInput = z.object({
  extrusion: z
    .number()
    .min(0)
    .max(1)
    .default(0.02)
    .describe("How far the bake cage reaches past the low-poly surface, in metres"),
  high_url: mediaUrl("The detailed source model GLB"),
  low_url: mediaUrl("The game-ready GLB the maps are baked onto; it needs UVs"),
  maps: z
    .array(z.enum(["normal", "ao", "base_color", "roughness", "metallic"]))
    .min(1)
    .default(["normal"])
    .describe(
      "Maps to bake: `normal` (the default), `ao`, `base_color`, `roughness` and `metallic`",
    ),
  size: z
    .number()
    .int()
    .min(128)
    .max(4096)
    .default(1024)
    .describe("Map size in px; 1024 by default"),
  wait_seconds: waitSeconds,
});

export const measureInput = z.object({
  area: z
    .array(z.number())
    .length(4)
    .refine(([left = 0, bottom = 0, right = 0, top = 0]) => left < right && bottom < top, {
      error: "give the lower numbers first: [from, bottom, to, top]",
    })
    .optional()
    .describe(
      "Zoom in: the lower and the upper number across, each followed by its height, [from, bottom, to, top] in metres as the grid shows them, such as [-0.2, 1.4, 0.2, 1.8] for a face; the same area is cut from every picture given, so for x and y that differ give front and side pictures in separate calls",
    ),
  back_url: mediaUrl("The subject from straight behind").optional(),
  fit: z
    .boolean()
    .default(false)
    .describe(
      "Bend the model in `model_url` until its outline and its colour edges lie where the front and side pictures show them, and return it as `model.glb`, part names and joints kept. Each part swells, tapers or leans as a whole, by a few centimetres on a person; the head keeps its proportions. Pass the scene's export with its named parts, before joining or painting. It corrects shapes; it cannot add what is missing",
    ),
  front_url: mediaUrl(
    "The whole subject seen straight on, on a plain or transparent background",
  ).optional(),
  height_meters: z
    .number()
    .min(0.01)
    .max(1000)
    .default(1.8)
    .describe("How tall the subject is, soles to highest point; 1.8 by default"),
  left_url: mediaUrl("The subject's own left side").optional(),
  model_url: mediaUrl(
    "A GLB to compare with the pictures, facing -y in Blender as a scene exports it: red is where it sticks out of the picture, blue where it falls short",
  ).optional(),
  right_url: mediaUrl("The subject's own right side").optional(),
  step_meters: z
    .number()
    .min(0.001)
    .max(100)
    .optional()
    .describe("Distance between grid lines; chosen to stay readable by default"),
  wait_seconds: waitSeconds,
});

export const decimateInput = z.object({
  drop_hidden: z
    .boolean()
    .default(false)
    .describe(
      "Remove faces deep inside the model that nobody can see, such as a body under a coat, so the triangles and texture go to what shows. For a model built from overlapping parts",
    ),
  matte: z
    .boolean()
    .default(false)
    .describe(
      "Drop the shine maps for an even matte finish; fixes mirror-like patches on models made from painted pictures, where the shine is already in the paint",
    ),
  model_url: mediaUrl("The detailed GLB, rigged or not"),
  size: z
    .number()
    .int()
    .min(128)
    .max(4096)
    .default(1024)
    .describe("Size of the new textures in px; 1024 by default"),
  triangles: z.number().int().min(50).max(200_000).describe("Triangles to keep, at most"),
  wait_seconds: waitSeconds,
});

const rigPoint = z.array(z.number()).length(3);

export const rigInput = z.object({
  clips: z
    .array(z.enum(RIG_CLIPS))
    .min(1)
    .max(60)
    .default(["idle", "walk", "run"])
    .describe(
      "Animations to put on it, all in place; `idle`, `walk` and `run` by default; up to 60 in one call",
    ),
  height_meters: z
    .number()
    .min(0.05)
    .max(100)
    .default(1.7)
    .describe("How tall the character stands in the result; 1.7 by default"),
  hold: z
    .array(z.enum(["left", "right"]))
    .max(2)
    .optional()
    .describe(
      "Hands that stay closed around a handle in every clip, for a character that always carries something: attach it to the `LeftGrip` or `RightGrip` node",
    ),
  joints: z
    .record(z.string(), rigPoint)
    .optional()
    .describe(
      "Joints to move, by the names and in the coordinates `result.joints` returns: x to the character's left and y to its back from the middle of the model's bounding box, z up from the soles, as shares of its height. Example: {\"LeftArm\": [0.11, 0.02, 0.8]}",
    ),
  model_url: mediaUrl(
    "The character GLB without a skeleton, on two legs, arms clear of the body in an A-pose or a T-pose",
  ),
  parts_url: mediaUrl(
    "For a model built from separate parts: the GLB as the scene exported it, before `model decimate` joined them. Not needed while `model_url` itself still has those parts. A part's name says which bones may move it (`pauldron@LeftArm` stays rigid, `sleeve@LeftArm,LeftForeArm` bends), and an empty named `joint LeftArm` places that joint",
  ).optional(),
  preview: z
    .boolean()
    .default(true)
    .describe(
      "Also draw `preview.png`: a row per clip, five moments each, the last two from the side and the back. Off is about twice as fast",
    ),
  stiff: z
    .array(z.object({ bone: z.string(), from: rigPoint, to: rigPoint }))
    .max(16)
    .optional()
    .describe(
      "Boxes, two corners each in the coordinates of `joints`, whose contents follow one bone and never bend: a pouch, a sheath, a tank. A backpack is found by itself",
    ),
  turn_degrees: z
    .number()
    .min(-360)
    .max(360)
    .optional()
    .describe(
      "Only when `result.turned` came out wrong: how far to turn the model around its height, counterclockwise from above, so it faces +z",
    ),
  wait_seconds: waitSeconds,
});

export const projectTextureInput = z.object({
  back_url: mediaUrl("The same subject seen straight from behind").optional(),
  by_part: z
    .boolean()
    .default(false)
    .describe(
      "For a model built from parts in flat colours, facing -y in Blender: each colour takes only the paint that belongs to its part, so a sleeve's edge never lands on the body behind it. Also draws `fit.png`: each picture beside the painted model, red where the model sticks out and blue where it falls short",
    ),
  front_url: mediaUrl(
    "The whole subject seen straight on, in the model's pose, on a plain or transparent background; needed unless `only_changes` is set",
  ).optional(),
  left_url: mediaUrl(
    "The subject's own left side, used only where front and back leave gaps",
  ).optional(),
  min_overlap: z
    .number()
    .min(0)
    .max(1)
    .default(0.85)
    .describe(
      "How much of its outline a picture must share with the model's: a front below this is refused, another view is left out (with `by_part`, refused too); 0.85 by default",
    ),
  model_url: mediaUrl("The GLB to paint; it needs UVs and a base colour texture"),
  only_changes: z
    .boolean()
    .default(false)
    .describe(
      "Paint only where a picture differs from the model's own paint, and leave the rest untouched. For pictures `model render --engine paint` took of this model, with a smear, hole or stray patch edited out",
    ),
  right_url: mediaUrl(
    "The subject's own right side, used only where front and back leave gaps",
  ).optional(),
  top_url: mediaUrl(
    "The subject from straight above, front at the bottom; `only_changes` only",
  ).optional(),
  wait_seconds: waitSeconds,
});

export const renderInput = z.object({
  engine: z
    .enum(["cycles", "workbench", "paint"])
    .default("cycles")
    .describe(
      "`cycles` (lit, the default), `workbench` (flat, fast, for silhouettes) or `paint` (the model's own colours, no light, seen straight on: edit it, then `model project-texture --only-changes`)",
    ),
  frames: z
    .number()
    .int()
    .min(1)
    .max(240)
    .default(1)
    .describe("1 renders a still; more renders a turntable video of that many frames"),
  model_url: mediaUrl("The GLB to render"),
  samples: z.number().int().min(1).max(256).default(32).describe("Cycles samples; 32 by default"),
  size: z.number().int().min(64).max(2048).default(768).describe("Square image size in px"),
  transparent: z.boolean().default(true).describe("Transparent background for stills"),
  view: z
    .enum(["front", "left", "side", "back", "right", "three-quarter", "top"])
    .default("three-quarter")
    .describe("Camera angle for a still, or the turntable's start"),
  wait_seconds: waitSeconds,
});

/** The camera presets `render-threejs` names; `az<degrees>` adds any azimuth at 12° elevation. */
export const RENDER_THREEJS_VIEWS = [
  "three-quarter",
  "front",
  "side",
  "back",
  "left",
  "top",
  "raking",
] as const;

const RENDER_VIEW = /^(?:three-quarter|front|side|back|left|top|raking|az-?\d{1,3}(?:\.\d+)?)$/u;

const PROJECT_PATH = /^(?!\/)(?!(?:.*\/)?\.\.?(?:\/|$))[\w./-]{0,255}[\w-]$/u;

export const renderThreejsInput = z.object({
  elevation: z
    .number()
    .min(-89)
    .max(89)
    .optional()
    .describe(
      "Camera pitch in degrees for every view, to match the reference's before comparing silhouettes",
    ),
  export_meshes: z
    .boolean()
    .default(false)
    .describe(
      "Also write meshes.json: world-space vertices and indices per mesh, for geometry gates",
    ),
  export_name: z
    .string()
    .regex(/^[A-Za-z_$][\w$]{0,127}$/u)
    .describe("The factory function the module exports, e.g. `createTreasureChestModel`"),
  factory: z
    .string()
    .regex(PROJECT_PATH)
    .describe(
      "The factory module's path inside project_url, e.g. `src/model/chest-factory.generated.ts`",
    ),
  map_stripped: z
    .boolean()
    .default(false)
    .describe(
      "Override every material with neutral matte and write `<view>-stripped.png`: the geometry evidence a pass gate asks for beside the lit run",
    ),
  project_url: mediaUrl(
    "A .tar of the factory, the local modules it imports and the `public/` files it loads, at their paths in the project (`vg asset render-threejs` packs it)",
  ),
  size: z
    .number()
    .int()
    .min(128)
    .max(2048)
    .default(768)
    .describe("Square image size in px; 768 by default"),
  transparent: z
    .boolean()
    .default(false)
    .describe("Transparent backdrop instead of grey, for turntable evidence"),
  views: z
    .array(z.string().regex(RENDER_VIEW))
    .min(1)
    .max(16)
    .default(["three-quarter", "front", "side"])
    .describe(
      `Camera views: ${RENDER_THREEJS_VIEWS.join(", ")}, or az<degrees> for any azimuth (e.g. az45, az135)`,
    ),
  wait_seconds: waitSeconds,
});

interface HostedAssetTool {
  /** The procedure's summary and the MCP tool's title. */
  title: string;
  /** What it does and how its arguments go, as `vg asset <name>` takes them. */
  description: string;
  /** Why it has no MCP tool; without it, it has one. */
  noTool?: string;
}

/**
 * The `vg asset <tool>` commands that also run hosted, through the internal `tool` recipe: every
 * local tool but the interactive tilemap editor, and render-threejs, which is a recipe of its own.
 * Each is its own `asset.<camelCase name>` procedure, `vg asset <name> --where cloud` and
 * `asset_<name>` MCP tool, so no call picks an operation by name.
 */
export const HOSTED_ASSET_TOOLS = {
  "align-framing": {
    description:
      "Crops a render so its subject fills the frame the way a reference photo's does, for side-by-side review, or crop-zooms a region of an image. `align --reference ref.jpg --render front.png --out aligned.png`, or `crop --image ref.jpg --box x0,y0,x1,y1 --zoom 3 --out zone.png` (box in fractions of width and height).",
    title: "Align a render to a reference's framing",
  },
  "inspect-aseprite": {
    description:
      "Parses an Aseprite file (.ase/.aseprite) into JSON: frames and durations, layers, tags, slices, palette. `<file.aseprite> --json [--pretty] [--decode-cels]`.",
    title: "Inspect an Aseprite file",
  },
  "chroma-clean": {
    description:
      "Keys a flat chroma background (green by default) out of generated sprites and cleans the edge. `clean` does the whole pass; `key`, `fringe` and `despill` do one step each. `clean --input sprite.png --out clean.png [--chroma '#00FF00'] [--tolerance N] [--keep-largest]`, or `--input dir --out-dir out` for a folder.",
    title: "Key out a sprite's chroma background",
  },
  "compare-reference": {
    description:
      "Puts a reference shot beside a game capture at one height, plus a blurred twin that compares value and colour blocking, for look reviews. `--ref ref.png --game shot.png --out comparison.png [--height 512] [--blur 12]`.",
    title: "Compare a capture with its reference",
  },
  "inspect-image": {
    description:
      "Reports PNG sizes, and what a spritesheet's cells hold: the grid, which cells have art, and faulty frames (blank, cut off at the cell edge, off the baseline, out of scale, facing the wrong way). `sheet.png --frame 64x64 [--json] [--strict]` for a sheet, or files and folders without `--frame` for sizes alone; a sheet with its pack-spritesheet JSON beside it needs no `--frame`. `--strict` fails on a faulty frame.",
    title: "Inspect images and spritesheets",
  },
  "manifest-check": {
    description:
      "Checks an asset manifest (assets_index.lua or JSON) against the image files beside it: missing files, wrong sizes, unlisted files. `--manifest assets_index.lua [--root .] [--strict] [--json report.json]`.",
    title: "Check an asset manifest",
  },
  "manifest-export-json": {
    description:
      "Converts an assets_index.lua manifest to JSON a web game loads. `--manifest assets_index.lua --out assets.json [--keep-paths]`.",
    title: "Convert an asset manifest to JSON",
  },
  "normalize-canvas": {
    description:
      "Pads every frame of an animation onto one canvas size with a shared feet baseline, so frames stop jumping. `--input-dir frames --out-dir out [--canvas 256x256] [--target-height N] [--pad N] [--no-upscale]`.",
    title: "Put frames on one canvas",
  },
  "pack-spritesheet": {
    description:
      "Packs a folder of frames into one spritesheet PNG and a JSON atlas an engine loads. `--input-dir frames --out sheet.png --json-out sheet.json [--columns N] [--fps 12] [--action walk] [--glob '*.png']`. Follows slice-spritesheet in the pose-board flow.",
    title: "Pack frames into a spritesheet",
  },
  "pixel-snapper": {
    description:
      "Snaps a generated image onto a true low-resolution pixel grid with a reduced palette, so fake pixel art becomes real pixel art. `in.png out.png [--k-colors 16] [--seed N] [--strict]`. For a spritesheet add its grid, `--cols N --rows N`: every cell lands on one shared pixel grid and palette, 256 colours by default.",
    title: "Snap an image to a pixel grid",
  },
  "slice-spritesheet": {
    description:
      "Turns a generated pose board (generate_image with a sprite-prompt pose-board prompt) into clean, aligned, keyed animation frames, pixel-snapped and quality-checked. `board.png --action walk --rows 2 --cols 4 --out-dir frames [--frames 8] [--character hero.json] [--leg-color '#5D1B3E'] [--patch repaired.png --patch-frames 4,6] [--chroma '#00FF00'] [--no-pixel-snap] [--recover] [--json]`. Give every action of a character the same `--character` file: the first action writes it, later ones take its size and palette. `--leg-color` gives legs painted by sprite-prompt `--paint-legs` their own color, and warns when they don't swap. `--patch-frames` takes those frames from a repaired copy of the board. Then pack-spritesheet.",
    title: "Cut a pose board into frames",
  },
  "rebuild-object": {
    description:
      "Rebuilds an object from a reference image as a rigged procedural three.js factory, one pipeline step per call: the first argument names the step and `next <spec.json>` names the next one (the image-to-threejs skill).",
    noTool: "a pipeline of many steps, each driven from a shell on the project's files",
    title: "Rebuild an object as three.js code",
  },
  "scale-image": {
    description:
      "Scales a PNG: `upscale in.png out.png --factor 8` (nearest neighbour, for pixel art), `resize in.png out.png --size 128x128` (Lanczos).",
    title: "Scale a PNG",
  },
  "sprite-baseline": {
    description:
      "Measures where sprites' feet and centre sit in their frames, or moves them to a target. `frames --frame 256x256 [--target-bottom N] [--target-center-x N] [--out-dir fixed] [--json report.json]`.",
    title: "Measure or fix a sprite baseline",
  },
  "sprite-presets": {
    description:
      "Lists the animation presets the sprite tools use: frame count, timing and the pose of each frame per action. `--list`, `--list-profiles`, or `--action walk [--profile name] [--json]`.",
    title: "List sprite animation presets",
  },
  "sprite-prompt": {
    description:
      "Writes the image-generation prompt for a sprite: `anchor --role character --direction e [--style high-fidelity-v1]` for the reference sprite; `pose-board --action walk --direction e --frames 8 [--pose-board six|eight|standard|hires] [--paint-legs] [--chroma '#00FF00']` for a pose board that slice-spritesheet cuts. `--paint-legs` asks for one red and one blue leg in a side-on walk or run, so they take turns; slice-spritesheet `--leg-color` takes the paint off. `repair --frame 4 --wrong 'the legs are swapped'` with the same arguments writes the edit that redraws one bad frame. Pass the prompt to generate_image with `background: opaque`.",
    title: "Write a sprite generation prompt",
  },
} as const satisfies Record<string, HostedAssetTool>;

export type HostedAssetToolName = keyof typeof HOSTED_ASSET_TOOLS;

export const HOSTED_ASSET_TOOL_NAMES = Object.keys(HOSTED_ASSET_TOOLS).filter(
  (name): name is HostedAssetToolName => Object.hasOwn(HOSTED_ASSET_TOOLS, name),
);

/** The most input files one `tool` job takes by URL. */
export const MAX_TOOL_INPUTS = 32;

const PLAIN_NAME = /^(?!\.{1,2}$)[\w.-]{1,128}$/u;

const toolFields = {
  archive_url: mediaUrl(
    "A .tar of input files and folders, unpacked at the root of the run folder (`--where cloud` packs the paths its arguments name)",
  ).optional(),
  args: z
    .array(z.string().max(1024))
    .max(64)
    .default([])
    .describe(
      'The arguments, exactly as the `vg asset` command takes them, with files named by their path in the run folder (e.g. `["frames", "--out", "sheet.png"]`). Every file it writes there comes back as an output',
    ),
  input_names: z
    .array(z.string().regex(PLAIN_NAME))
    .max(MAX_TOOL_INPUTS)
    .optional()
    .describe(
      "The file name each `input_urls` entry lands under, in order (e.g. `hero.png`); `input-1.png`, `input-2.png`… by default",
    ),
  input_urls: z
    .array(mediaUrl("An input file the arguments name"))
    .max(MAX_TOOL_INPUTS)
    .default([])
    .describe("Input files, placed at the root of the run folder under `input_names`"),
  wait_seconds: waitSeconds,
};

const oneNamePerInput = (input: {
  input_names?: readonly string[] | undefined;
  input_urls: readonly string[];
}) => input.input_names === undefined || input.input_names.length === input.input_urls.length;

const namesMessage = {
  message: "Give one input_names entry per input_urls entry.",
  path: ["input_names"],
};

/** What each hosted `vg asset` tool's procedure takes: its files and arguments. */
export const hostedToolInput = z.object(toolFields).refine(oneNamePerInput, namesMessage);

/** The internal `tool` recipe's job: a hosted tool's input plus which tool it runs. */
export const toolInput = z
  .object({
    ...toolFields,
    tool: z.enum(HOSTED_ASSET_TOOL_NAMES).describe("The `vg asset` tool to run"),
  })
  .refine(oneNamePerInput, namesMessage);

/** Where a hosted playtest's page sends its decisions: a name the browser job routes to the decide API. */
export const CLOUD_DECIDE_URL = "http://decide.vibedgames.internal/api/playtest/decide";

const gameArchive = mediaUrl(
  "A .tar or .tgz of the built game (`tar -czf game.tgz -C dist .` puts index.html at its root) and any file the arguments name, unpacked at the root of the run folder. `--where cloud` packs it",
);

const gameSite = z
  .string()
  .regex(/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[\w./-]{1,256}$/u)
  .default(".")
  .describe(
    "The folder in the archive that holds the built game's index.html, served as the game; the archive's root by default",
  );

const gameArgs = (example: string) =>
  z
    .array(z.string().max(1024))
    .max(64)
    .default([])
    .describe(
      `The command's arguments as the CLI takes them, without \`--url\` or \`--game\`: the served build is the target (e.g. \`${example}\`). Files are named by their path in the run folder, and every file it writes there comes back as an output`,
    );

const builtGameInput = (exampleArgs: string) =>
  z.object({
    archive_url: gameArchive,
    args: gameArgs(exampleArgs),
    site: gameSite,
    wait_seconds: waitSeconds,
  });

export const playtestRunInput = builtGameInput(
  '["--ticks", "60", "--goal", "reach the exit", "--out", "shot.png", "--json"]',
);

export const statusInput = z.object({
  job_id: z.string().min(1).max(512).describe("The job id an asset recipe returned"),
  wait_seconds: waitSeconds,
});

/** What the asset procedures say about how a recipe runs and is billed, unless a recipe says otherwise. */
export const RECIPE_HOSTING =
  "Runs in a Vibedgames container and bills its compute time to credits (from $0.01). `vg` runs it on the caller's machine instead when the tool it needs is installed.";

interface RecipeDefinition {
  title: string;
  description: string;
  image: RecipeImage;
  capSeconds: number;
  tools: readonly RecipeTool[];
  input: z.ZodObject;
  /** How its procedure runs and bills it, and what it backs, after the description; defaults to the container sentence and `vg asset <name>`. */
  hosting?: string;
  /**
   * Served elsewhere instead of as `asset.<camelCase name>`, `vg asset <name>` and the
   * `asset_<name>` tool: `blender`, `model`, `playtest` and `references` by their own contracts, `tools` as one
   * procedure per HOSTED_ASSET_TOOLS entry.
   */
  router?: "blender" | "model" | "playtest" | "references" | "tools";
}

export const blenderSessionInput = z
  .object({
    action: z
      .enum(["create", "resume", "list", "fork", "restore", "delete"])
      .describe("create, resume, list, fork, restore or delete"),
    name: z.string().trim().min(1).max(100).optional().describe("Name for a new scene or fork"),
    session_id: z.uuid().optional().describe("ID from create or list"),
    revision: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .describe(`Revision to fork or restore, one of the last ${KEEP_REVISIONS}`),
  })
  .refine(
    (input) =>
      input.action === "create" || input.action === "list" || input.session_id !== undefined,
    { path: ["session_id"], error: "Choose a session_id from blender_session list." },
  )
  .refine((input) => input.action !== "restore" || input.revision !== undefined, {
    path: ["revision"],
    error: "Choose the revision to restore.",
  });

export const blenderSearchInput = z.object({
  source: z.literal("polyhaven").default("polyhaven").describe("Poly Haven library"),
  query: z.string().max(100).default("").describe("Filter by asset id, name or tag"),
  asset_type: z
    .enum(["models", "hdris", "textures"])
    .default("models")
    .describe("models, hdris or textures"),
  limit: z.number().int().min(1).max(40).default(12).describe("Maximum matches to return"),
});

const scene = {
  session_id: z.uuid().describe("Private scene from blender_session"),
  revision: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe("Expected current revision. A stale edit fails."),
  wait_seconds: waitSeconds.describe("Seconds to wait before returning a job_id for job_status"),
};

const view = z.enum(["front", "back", "left", "right", "top", "three_quarter"]);

const sceneJob = <T extends z.ZodObject>(title: string, description: string, input: T) =>
  ({
    title,
    description,
    input,
    image: "blender",
    tools: ["blender"],
    capSeconds: 180,
    router: "blender",
  }) as const;

/** Every hosted recipe: the image it runs in, its hard time cap, the local tools that replace it. */
export const RECIPES = {
  "blender-execute-code": sceneJob(
    "Execute Blender Python",
    "Run a Python script in the session's offline Blender, which stays open between calls. bpy is available, and `from parts import *` gives helpers that build characters and props from measured parts (the blender skill's character reference). A script has 3 minutes: split a long bake into several calls. Saves a private revision on success.",
    z.object({
      ...scene,
      code: z
        .string()
        .trim()
        .min(1)
        .max(100_000)
        .describe(
          "Python with bpy and staged inputs available. For a long script, upload it, pass its URL in input_urls and run `exec(open(inputs[0]).read())`",
        ),
      input_urls: z
        .array(mediaUrl("File available in the Python inputs list"))
        .max(16)
        .optional()
        .describe("Files the script reads, as local paths in its `inputs` list, in this order"),
    }),
  ),
  "blender-get-scene-info": sceneJob(
    "Inspect Blender scene",
    "Read scene objects, geometry, transforms, materials and animation names.",
    z.object({
      ...scene,
      query: z
        .string()
        .max(128)
        .default("")
        .describe("Only objects whose name contains this; every object by default"),
      root: z
        .string()
        .optional()
        .describe("An object's exact name: only it and everything parented under it"),
      fields: z
        .array(
          z.enum([
            "name",
            "type",
            "location",
            "rotation",
            "scale",
            "dimensions",
            "materials",
            "triangles",
            "vertices",
            "bones",
          ]),
        )
        .optional()
        .describe("What to report for each object; everything by default"),
      limit: z.number().int().min(1).max(100).default(20).describe("Maximum objects to return"),
    }),
  ),
  "blender-preview": sceneJob(
    "Preview Blender scene",
    "Inspect a scene from several angles, its camera or animation frames. Returns PNGs.",
    z
      .object({
        ...scene,
        mode: z
          .enum(["angles", "camera", "frames", "viewport"])
          .default("angles")
          .describe(
            "`angles` shows this frame from each view, `frames` shows several frames from each view, `camera` shows this frame through the scene's own camera, `viewport` shows one view",
          ),
        target: z.array(z.string()).max(64).optional().describe("Object names to frame"),
        views: z
          .array(view)
          .min(1)
          .max(6)
          .optional()
          .describe(
            "Where to look from, along the scene's axes: `right` stands at +x, which is the left side of a model facing -y. By default front, right, top and three_quarter for angles, and front for frames",
          ),
        frames: z
          .array(z.number().int())
          .min(1)
          .max(8)
          .optional()
          .describe(
            "Frame numbers for frames mode; by default six spread over the scene's range. At most 24 pictures a call, so 8 frames from 3 views",
          ),
        size: z.number().int().min(64).max(1024).default(512).describe("Longest edge in pixels"),
        shading: z.enum(["solid", "rendered"]).default("rendered").describe("solid or rendered"),
      })
      .refine(
        ({ frames, mode, views }) =>
          mode !== "frames" || (frames?.length ?? 6) * (views?.length ?? 1) <= MAX_PREVIEW_PICTURES,
        { error: `Ask for at most ${MAX_PREVIEW_PICTURES} pictures: fewer frames or fewer views.` },
      ),
  ),
  "blender-import-asset": sceneJob(
    "Import into Blender",
    "Import a media-host GLB, OBJ, FBX or image with model_url, or a Poly Haven asset by id.",
    z
      .object({
        ...scene,
        model_url: mediaUrl("Model or image").optional(),
        source: z
          .enum(["media", "polyhaven"])
          .default("media")
          .describe("`media` imports model_url, `polyhaven` imports the library asset in id"),
        id: z
          .string()
          .regex(/^[a-zA-Z0-9_-]{1,100}$/u)
          .optional()
          .describe("A Poly Haven asset's id, from blender search-assets"),
        asset_type: z
          .enum(["models", "hdris", "textures"])
          .default("models")
          .describe("models, hdris or textures"),
      })
      .refine(
        (input) =>
          input.source === "media"
            ? input.model_url !== undefined && input.id === undefined
            : input.id !== undefined && input.model_url === undefined,
        { error: "Provide model_url for media or id for Poly Haven." },
      ),
  ),
  "blender-export": sceneJob(
    "Export Blender scene",
    "Write the scene to a GLB, FBX, OBJ, USD or blend file. Exporting blend includes the whole scene. A GLB drops node materials such as noise, ramps and bump: `result.lost_materials` names them, and `bake_size` keeps them.",
    z.object({
      ...scene,
      format: z
        .enum(["glb", "fbx", "obj", "usd", "blend"])
        .default("glb")
        .describe("glb, fbx, obj, usd or blend"),
      objects: z
        .array(z.string())
        .min(1)
        .max(128)
        .optional()
        .describe("Object names to export; the whole scene by default"),
      apply_modifiers: z.boolean().default(true).describe("Apply mesh modifiers on export"),
      include_animations: z
        .boolean()
        .default(true)
        .describe("Export animation clips when supported"),
      bake_size: z
        .number()
        .int()
        .min(64)
        .max(4096)
        .optional()
        .describe(
          "Bake what a GLB cannot carry (noise, ramps, bump) into textures this many pixels wide, one set per object. Without it those maps are dropped and result.lost_materials names them",
        ),
    }),
  ),
  "blender-render": sceneJob(
    "Render Blender camera",
    "Render a still or a video through the scene's own camera; set the camera and lights first. For a finished GLB, use model render.",
    z.object({
      ...scene,
      frame: z.number().int().default(1).describe("The frame to render, or a video's first"),
      frames: z
        .number()
        .int()
        .min(1)
        .max(240)
        .default(1)
        .describe("How many frames: 1 for a still, 2 to 240 for an MP4"),
      samples: z
        .number()
        .int()
        .min(1)
        .max(256)
        .default(32)
        .describe("Cycles samples per pixel, 1 to 256"),
      size: z
        .number()
        .int()
        .min(64)
        .max(2048)
        .default(768)
        .describe("Longest edge in pixels, 64 to 2048"),
    }),
  ),

  "add-animations": {
    description:
      "Adds animations made elsewhere to a rigged character GLB, such as one from `model rig`, which has its own clip library. Clips of the same rig are copied joint by joint; clips on another humanoid skeleton (Mixamo, SMPL, UE5, or a motion generator's FBX) are retargeted in Blender and baked. Returns the character with every animation in one file; follow with `model optimize`.",
    title: "Add animations to a character",
    capSeconds: 300,
    hosting:
      "Same-rig GLBs are merged in the call, free; any other clip runs in a Vibedgames container billed by the second (from $0.01), or on the caller's machine when Blender is installed. Backs `vg model add-animations`.",
    image: "blender",
    input: addAnimationsInput,
    router: "model",
    tools: ["blender"],
  },
  "audio-master": {
    description:
      "Trims silence, fades the ends, normalises to a loudness target in two passes (integrated LUFS and true peak) and encodes Opus, MP3, AAC or WAV. Returns the input and output loudness. Run it on every take `generate sound`, `generate music` or `generate speech` returns before it ships, so one family plays at one level.",
    title: "Master an audio take",
    capSeconds: 30,
    image: "tools",
    input: audioMasterInput,
    tools: ["ffmpeg"],
  },
  bake: {
    description:
      "Bakes maps (normal, ambient occlusion, base colour, roughness, metallic) from a high-poly GLB onto a low-poly GLB with UVs, in Blender, and returns the low-poly GLB with the maps applied. Keeps a detailed `generate 3d` mesh's surface on a simplified copy (`model optimize --triangles`); follow with `model compress-textures`.",
    title: "Bake maps from a detailed model onto a game-ready one",
    capSeconds: 300,
    image: "blender",
    input: bakeInput,
    router: "model",
    tools: ["blender"],
  },
  measure: {
    description:
      "Lays a grid in metres over straight-on pictures of a subject, so its parts can be built to size in Blender code: `measure.png` shows the pictures side by side with every line numbered. x runs to the subject's left (its middle is 0), y to its back, z up from the soles; a side picture shows y across, and the numbers mean the same in every picture. Zoom into a face or a hand with `area`. Pass `model_url` to check a model against the pictures: it draws the model on the same grid under the pictures (beside a tall one), colours where the outlines differ, and returns the overlap, `differs` (the largest patches where the model has something extra or missing, each with its place and thickness in metres) and how far the model sticks out past the picture's left and right edges at 20 heights. With `area` it also draws the model's own edges over the picture in cyan, so a nose or a collar in the wrong place shows. With `fit` it first bends the model to match the pictures, returns that as `model.glb`, and measures the result.",
    title: "Measure pictures to model from",
    capSeconds: 240,
    image: "blender",
    input: measureInput,
    router: "model",
    tools: ["blender"],
  },
  decimate: {
    description:
      "Makes a light copy of a detailed model in Blender in one step: fewer triangles, new UVs, and the original's colour and surface detail baked into one set of textures. Keeps the rig and clips. For a hero, generate at 300,000 triangles and bring it down to 30,000 here: sharper than generating at 30,000. `model optimize --triangles` is free and enough down to about a fifth of the triangles; use this below that, where it tears.",
    title: "Decimate a model and keep its look",
    capSeconds: 300,
    image: "blender",
    input: decimateInput,
    router: "model",
    tools: ["blender"],
  },
  "project-texture": {
    description:
      "Paints straight-on pictures of a subject back onto its model in Blender, and returns the GLB with the same mesh, UVs, rig and clips. Sharpens the face and details `generate 3d` blurs: give it the pictures the model was made from. For another outfit or colour scheme, edit those pictures without moving the outline, then project them. The front and back pictures do most of the work. For a model built in Blender code from parts in flat colours, set `by_part`. To repair one smear or stray patch, edit it out of a `model render --engine paint` picture of the model and pass that with `only_changes`. Returns how well each outline matched and the share painted; look at the result before using it.",
    title: "Project pictures onto a model as its texture",
    capSeconds: 300,
    image: "blender",
    input: projectTextureInput,
    router: "model",
    tools: ["blender"],
  },
  rig: {
    description:
      "Rigs a person or any two-legged character in Blender: finds the joints, builds a skeleton whose hands close, binds the mesh and puts animations on it, in one GLB with named clips. Takes any character GLB without a skeleton, such as one `generate 3d` made or one built from parts in a scene, after `model decimate`. Returns the joints it found, notes on what it had to guess, and `preview.png`, a row of moments per clip: look at it, and correct a bone in the wrong place with `joints`. Bones are named Hips, Spine, LeftArm, RightHand and so on; attach a weapon to the `RightGrip` node, whose +y runs along the handle. For an animal, or a body with a tail or wings, read the blender skill's creature-rig module.",
    title: "Rig and animate a character",
    capSeconds: 300,
    image: "blender",
    input: rigInput,
    router: "model",
    tools: ["blender"],
  },
  convert: {
    description:
      "Imports an FBX or OBJ in Blender, armature and animations included, and exports a GLB, for `model inspect` and `model optimize`. To put an FBX's animation on a character, give it to `model add-animations` instead.",
    title: "Convert FBX or OBJ to GLB",
    capSeconds: 60,
    image: "blender",
    input: convertInput,
    router: "model",
    tools: ["blender"],
  },
  "frames-to-video": {
    description:
      "Encodes a tar of PNG or JPEG frames, in file-name order, as an H.264 MP4 at a fixed frame rate, with an optional audio track. For frame-stepped game captures (the trailers skill's capture hooks); its MP4 feeds `asset trailer-render`.",
    title: "Encode a frame sequence as video",
    capSeconds: 120,
    image: "tools",
    input: framesToVideoInput,
    tools: ["ffmpeg"],
  },
  "playtest-run": {
    description:
      "Lets the decision model play a built game in headless Chromium on Vibedgames' servers and report how it went: what it pressed, how far it moved, whether the score rose, what got stuck, page errors. A blank screen or an uncaught error fails it before the model plays. The game needs the diagnostics contract (the playtest skill). For a caller with no shell or no browser. `result.code` is the run's exit code (0 passed, 1 failed) and `result.stdout` its report (`--json` makes it JSON).",
    title: "Let a model playtest a built game",
    capSeconds: 300,
    image: "browser",
    input: playtestRunInput,
    router: "playtest",
    tools: ["vg", "agent-browser"],
  },
  "reference-clip": {
    description:
      "Cuts a gameplay recording into what an agent can study: a small H.264 copy, a poster, an overview sheet across the whole clip and a dense sheet of its key moment, every frame labelled in milliseconds. Internal: `references.addCapture` runs it.",
    title: "Cut a reference recording",
    capSeconds: 120,
    image: "tools",
    input: referenceClipInput,
    router: "references",
    tools: ["ffmpeg"],
  },
  render: {
    description:
      "Renders a GLB in Blender from a preset camera, as a PNG still or a turntable MP4, framed by its bounds: look at a generated or optimized model before placing it, or make a store or thumbnail shot.",
    title: "Render a 3D model",
    capSeconds: 300,
    image: "blender",
    input: renderInput,
    router: "model",
    tools: ["blender"],
  },
  "render-threejs": {
    description:
      "Renders a procedural three.js factory (TypeScript that `rebuild-object generate-threejs-factory` writes) in headless Chromium from fixed cameras framed by its own bounds, and returns a PNG per view, contact.json (mesh, material and geometry counts, socket and pivot names, bounds, page errors) and parts.json (the runtime part manifest `rebuild-object check-part-coverage` reads). The image-to-threejs skill's review step: run it lit and with `map_stripped` once per pass.",
    title: "Render a three.js factory for review",
    capSeconds: 120,
    image: "browser",
    input: renderThreejsInput,
    tools: ["browser"],
  },

  "compress-textures": {
    description:
      "Resizes every texture of a GLB to fit a size and recompresses it as WebP, KTX2 (Basis), PNG or JPEG. Use it when `model inspect` shows textures carry the bytes, or a model is over `model optimize`'s size limit; then `model optimize`.",
    title: "Resize and recompress a model's textures",
    capSeconds: 120,
    image: "tools",
    input: compressTexturesInput,
    router: "model",
    tools: ["gltf-transform"],
  },
  tool: {
    description:
      "Runs one of the hosted `vg asset` image, sprite and sheet tools on Vibedgames' servers: the same code the CLI runs on the user's machine. Internal: each tool is served as its own procedure, never this recipe by name.",
    title: "Run a hosted vg asset tool",
    capSeconds: 120,
    image: "tools",
    input: toolInput,
    router: "tools",
    tools: ["vg"],
  },
  "trailer-render": {
    description:
      "Cuts clips from source videos into one edit with optional crossfades and a colour LUT, scales to one size and frame rate, lays a music bed under it, normalises loudness, and encodes H.264. Clips come from game captures (`asset frames-to-video`) or `generate video`, the bed from `generate music`; `asset inspect-video` finds the in and out points.",
    title: "Cut and mix a trailer",
    capSeconds: 300,
    image: "tools",
    input: trailerRenderInput,
    tools: ["ffmpeg"],
  },
  "inspect-video": {
    description:
      "Reports a video's (or an audio file's) duration, frame rate, frame count and size, its scene cuts, silences, duplicated frames and loudness, and exports chosen frames by index as PNG. Check a `generate video` result or a capture with it before cutting a sheet or a trailer from it.",
    title: "Inspect a video frame by frame",
    capSeconds: 60,
    image: "tools",
    input: inspectVideoInput,
    tools: ["ffmpeg"],
  },
  "video-to-sheet": {
    description:
      "Samples a video at a frame rate between two times and tiles the frames into one PNG sheet, with the cell size and count. Takes an animation or effect `generate video` made (on black for additive effects, or on a flat background to remove); load the sheet with the cell size it reports.",
    title: "Turn a video into a sprite sheet",
    capSeconds: 30,
    image: "tools",
    input: videoToSheetInput,
    tools: ["ffmpeg"],
  },
} as const satisfies Record<string, RecipeDefinition>;

export type RecipeName = keyof typeof RECIPES;

export type RecipeInput<N extends RecipeName> = z.output<(typeof RECIPES)[N]["input"]>;

export const isRecipeName = (name: string): name is RecipeName => Object.hasOwn(RECIPES, name);

export const RECIPE_NAMES = Object.keys(RECIPES).filter(isRecipeName);

/** The recipes `vg asset`, the `asset` procedures and the `asset_*` tools run; any other names its router. */
export type AssetRecipe = {
  [N in RecipeName]: (typeof RECIPES)[N] extends { router: string } ? never : N;
}[RecipeName];

/** The recipes `vg model`, the `model` procedures and the `model_*` tools run on a model file. */
export type ModelRecipe = {
  [N in RecipeName]: (typeof RECIPES)[N] extends { router: "model" } ? N : never;
}[RecipeName];

const routerOf = (name: RecipeName) => {
  const recipe = RECIPES[name];

  return "router" in recipe ? recipe.router : undefined;
};

export const isModelRecipe = (name: RecipeName): name is ModelRecipe => routerOf(name) === "model";

export const ASSET_RECIPES = RECIPE_NAMES.filter(
  (name): name is AssetRecipe => routerOf(name) === undefined,
);

export const MODEL_RECIPES = RECIPE_NAMES.filter(isModelRecipe);

type CamelCase<S extends string> = S extends `${infer Head}-${infer Rest}`
  ? `${Head}${Capitalize<CamelCase<Rest>>}`
  : S;

/** The `asset` procedure behind a recipe: the camelCase of its name. */
export type RecipeProcedure<N extends AssetRecipe = AssetRecipe> = CamelCase<N>;

const camelCase = <S extends string>(name: S) =>
  // SAFETY: the replace upper-cases the letter after each hyphen and drops the hyphen, which is what CamelCase<S> spells.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- String.prototype.replaceAll returns string; TypeScript cannot compute the template literal type it produces
  name.replaceAll(/-(?<letter>\w)/gu, (_, letter: string) => letter.toUpperCase()) as CamelCase<S>;

export const recipeProcedure = <N extends AssetRecipe>(name: N) => camelCase(name);

/** The `model` procedure behind a recipe: the camelCase of its name. */
export const modelProcedure = <N extends ModelRecipe>(name: N) => camelCase(name);

/** The `asset` procedure behind a hosted `vg asset` tool: the camelCase of its name. */
export type HostedToolProcedure<N extends HostedAssetToolName = HostedAssetToolName> = CamelCase<N>;

export const hostedToolProcedure = <N extends HostedAssetToolName>(name: N) => camelCase(name);

/** One value per hosted `vg asset` tool, keyed by its procedure name; `M` gives each its own type. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- M only names the per-tool value the caller gets back
export const byHostedToolProcedure = <M extends Record<HostedToolProcedure, object>>(
  make: (name: HostedAssetToolName) => object,
) =>
  // SAFETY: the entries pair hostedToolProcedure(name) with make(name) for every hosted tool; each caller's make builds the value M names for that tool.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- Object.fromEntries cannot keep a per-key type
  Object.fromEntries(
    HOSTED_ASSET_TOOL_NAMES.map((name) => [hostedToolProcedure(name), make(name)]),
  ) as M;

/** One value per asset recipe, keyed by its procedure name; `M` gives each its own type. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- M only names the per-recipe result the caller gets back
export const byRecipeProcedure = <M extends Record<RecipeProcedure, object>>(
  make: (name: AssetRecipe) => object,
) =>
  // SAFETY: the entries pair recipeProcedure(name) with make(name) for every asset recipe; each caller's make builds the value M names for that recipe.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- Object.fromEntries cannot keep a per-key type, and make cannot be typed per recipe when it is called with the union
  Object.fromEntries(ASSET_RECIPES.map((name) => [recipeProcedure(name), make(name)])) as M;

/** True for the recipes that run in a Blender session's warm container (`blender_*` scene tools). */
export const isSceneRecipe = (name: RecipeName) => routerOf(name) === "blender";

/** A new job's id; the prefix routes it to its Durable Object in the media Worker. */
export const newRecipeJobId = (name: RecipeName) =>
  `rcp_${isSceneRecipe(name) ? "scene" : RECIPES[name].image}_${crypto.randomUUID()}`;

/** What a scene call bills: its seconds at the Blender rate, and the warm time it adds. */
export const sceneCostMicro = (seconds: number, idleSeconds: number) =>
  Math.ceil(
    seconds * RECIPE_IMAGES.blender.microUsdPerSecond + idleSeconds * SCENE_IDLE_MICRO_PER_SECOND,
  );

/** The input fields of a recipe that carry files, by the `_url`/`_urls` naming every recipe follows. */
export const fileFields = (name: RecipeName) =>
  Object.keys(RECIPES[name].input.shape).filter(
    (key) => key.endsWith("_url") || key.endsWith("_urls"),
  );

/** What a hosted job holds before it runs, at its time cap (a scene call: its whole call limit plus a warm window), clamped to $0.01–$1. */
export const recipeHoldMicro = (name: RecipeName) => {
  const recipe = RECIPES[name];

  const cost = isSceneRecipe(name)
    ? sceneCostMicro(sceneCallSeconds(name), SCENE_IDLE_SECONDS)
    : recipe.capSeconds * RECIPE_IMAGES[recipe.image].microUsdPerSecond;

  return Math.min(1_000_000, Math.max(RECIPE_FLOOR_MICRO, cost));
};
