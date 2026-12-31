import { z } from "zod";

import { frameSheet, MAX_REFERENCE_SECONDS, referenceClipInput } from "../asset/recipe-schema.ts";

/**
 * The kinds of reference. A `prefab` is a ready-made piece of code an agent
 * copies into a game, such as an effect; a `model` is a 3D model it loads; a
 * `capture` is a screenshot or a recording of a game it studies.
 */
export const REFERENCE_KINDS = ["prefab", "model", "capture"] as const;

/** What a prefab is written for. */
export const PREFAB_ENGINES = ["three", "phaser"] as const;

/** One word a reference is found by. */
export const tag = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{0,31}$/u, "a tag is one lowercase word, e.g. `impact`");

const tags = z.array(tag).max(16);

const take = z.array(z.string().trim().min(1).max(400)).max(12);

/** One thing that happens in a reference, and when. */
export const timing = z.object({
  at_ms: z.number().int().min(0).describe("Milliseconds from its start"),
  what: z.string().trim().min(1).max(200),
});

const credit = z.strictObject({ license: z.string(), name: z.string(), url: z.url() }).nullable();

const creator = z.strictObject({
  license: z.string().trim().min(1).max(80).optional(),
  name: z.string().trim().min(1).max(80),
  url: z.url({ protocol: /^https$/u }).describe("Their page or profile"),
});

const uploadId = z
  .string()
  .regex(/^[a-z][a-z0-9-]{1,63}$/u)
  .refine((id) => !id.startsWith("capture-"), "capture- is for captures");

/** A prefab's `prefab.json`: everything about it but its code and its pictures. */
export const prefabMeta = z.strictObject({
  controls: z.array(
    z.strictObject({ default: z.string(), name: z.string(), what: z.string().min(1) }),
  ),
  cost: z.strictObject({
    draw_calls: z.number().int().min(0),
    particles: z.number().int().min(0),
  }),
  credit,
  description: z.string().min(1).max(300),
  duration_ms: z.number().int().positive().nullable(),
  engine: z.enum(PREFAB_ENGINES),
  id: uploadId,
  name: z.string().min(1).max(60),
  notes: z.array(z.string().min(1)),
  tags: tags.min(1),
  timings: z.array(timing),
  usage: z.string().min(1),
});

export type PrefabMeta = z.infer<typeof prefabMeta>;

/** A model's `model.json`: everything about it that its file does not say. */
export const modelMeta = z.strictObject({
  credit,
  description: z.string().min(1).max(300),
  id: uploadId,
  name: z.string().min(1).max(60),
  notes: z.array(z.string().min(1)),
  tags: tags.min(1),
  timings: z.array(timing).describe("What its preview shows, and when"),
  usage: z.string().min(1),
});

/** The file a model's folder holds, and is served as. */
export const MODEL_FILE = "model.glb";

export const MAX_MODEL_BYTES = 25 * 1024 * 1024;

/** What a screenshot is stored as, by the type of image it is. */
export const SCREENSHOT_FILES = {
  "image/jpeg": "screenshot.jpg",
  "image/png": "screenshot.png",
  "image/webp": "screenshot.webp",
} as const;

export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;

/** What describes a prefab or a model in its folder. */
export const REFERENCE_META = { model: "model.json", prefab: "prefab.json" } as const;

/** What the folder of a prefab or a model holds beside it. */
export const REFERENCE_PICTURES = { preview: "preview.mp4", sheet: "sheet.jpg" } as const;

/** A folder of the library as an archive holds it, once unpacked. */
export const MAX_ARCHIVE_BYTES = 40 * 1024 * 1024;

const sourceFile = z.strictObject({
  content: z.string().min(1).max(200_000),
  path: z
    .string()
    .regex(/^(?:[a-z0-9][\w-]*\/)?[a-z0-9][\w-]*\.ts$/u)
    .describe("Its path beside the prefab's folder, e.g. `hit-burst/hit-burst.ts` or `warm.ts`"),
});

/** A prefab's code: its own files and every shared one they import. */
export const prefabCode = z.array(sourceFile).min(1).max(12);

export const referencesSearchInput = z.object({
  engine: z
    .enum(PREFAB_ENGINES)
    .optional()
    .describe("Keep only prefabs written for `three` (three.js) or `phaser` (Phaser 4)"),
  kind: z
    .enum(REFERENCE_KINDS)
    .optional()
    .describe(
      "`prefab` for ready-made code to copy into the game, such as an effect (source files, not a Unity prefab), `model` for a 3D model to load, `capture` for a screenshot or a recording of a game to study",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(12)
    .describe("Most references to return; 12 by default"),
  query: z
    .string()
    .trim()
    .max(200)
    .default("")
    .describe(
      "What it should look or feel like, in your own words, e.g. `heavy sword hit`; everything when empty",
    ),
  tag: z
    .string()
    .trim()
    .toLowerCase()
    .max(32)
    .optional()
    .describe("Keep only references with this tag, e.g. `impact`"),
});

const listed = z.object({
  credit: creator.nullable().describe("Who made it, when that is known"),
  description: z.string(),
  engine: z.enum(PREFAB_ENGINES).nullable().describe("What a prefab is written for"),
  game: z.string().nullable().describe("The game a capture is from"),
  id: z.string().describe("Pass it to references get"),
  image_url: z.url(),
  kind: z.enum(REFERENCE_KINDS),
  name: z.string(),
  tags: z.array(z.string()),
  video_url: z.url().nullable().describe("Null for a screenshot"),
});

export type ListedReference = z.infer<typeof listed>;

export const referencesSearchOutput = z.object({
  guidance: z.string().describe("Free text for the agent: what to do next."),
  references: z.array(listed),
  tags: z.array(z.string()).describe("Every tag in the library, for a narrower search"),
  total: z.number().int().describe("How many matched before `limit`"),
});

export const referencesGetInput = z.object({
  id: z.string().min(1).max(64).describe("A reference's id, as references search lists it"),
});

const shared = {
  description: z.string(),
  guidance: z.string().describe("Free text for the agent: how to use this reference."),
  id: z.string(),
  image_url: z.url(),
  name: z.string(),
  tags: z.array(z.string()),
  timings: z.array(timing),
};

const sheetAt = frameSheet.extend({ url: z.url() });

export const prefabReference = z.object({
  ...prefabMeta.omit({ description: true, id: true, name: true, tags: true, timings: true }).shape,
  ...shared,
  files: prefabCode,
  kind: z.literal("prefab"),
  video_url: z.url(),
});

export const modelReference = z.object({
  ...modelMeta.pick({ credit: true, notes: true, usage: true }).shape,
  ...shared,
  animations: z
    .array(z.object({ duration_ms: z.number().int(), name: z.string() }))
    .describe("Every animation in the file, by the name it is played with"),
  bytes: z.number().int().describe("Size of the file"),
  kind: z.literal("model"),
  model_url: z.url().describe("The model itself, a GLB"),
  triangles: z.number().int(),
  video_url: z.url(),
});

export const captureReference = z.object({
  ...shared,
  credit: creator.nullable().describe("Who made it, when that is known"),
  game: z.string().nullable(),
  kind: z.literal("capture"),
  prefabs: z
    .array(z.object({ id: z.string(), name: z.string() }))
    .describe("Prefabs in the library that do what it shows"),
  recording: z
    .object({
      duration_ms: z.number().int(),
      fps: z.number(),
      moment: sheetAt.describe("The dense sheet of its key moment: read timing and poses off it"),
      overview: sheetAt.describe("Frames spread across the whole recording"),
    })
    .nullable()
    .describe("Null for a screenshot, which is all in `image_url`"),
  take: z.array(z.string()).describe("What to take from it into a game"),
  video_url: z.url().nullable().describe("Null for a screenshot"),
});

export const referencesGetOutput = z.discriminatedUnion("kind", [
  prefabReference,
  modelReference,
  captureReference,
]);

export type ReferenceDetail = z.infer<typeof referencesGetOutput>;

/** The text of a capture, which a model drafts and an admin edits. */
export const captureText = {
  description: z
    .string()
    .trim()
    .max(600)
    .describe("What it shows or what moves, and why it works, so a search can find it"),
  prefabs: z.array(uploadId).max(12).describe("Ids of prefabs that do what the capture shows"),
  game: z.string().trim().max(80).describe("The game it is from, credited beside it"),
  name: z.string().trim().max(80).describe("What it shows, in a few words"),
  tags: tags.describe("Lowercase words it is found by, e.g. `impact`, `melee`, `menu`"),
  take: take.describe("What a game should take from it, one point each"),
};

const { moment_seconds: momentSeconds } = referenceClipInput.shape;

/** What an admin may say about a capture as they add it; a model drafts the rest. */
export const captureDetails = z
  .object(captureText)
  .partial()
  .extend({
    credit: creator
      .optional()
      .describe(
        'Who made it, as JSON: `{"name": "…", "url": "https://…"}`, and a `license` if any',
      ),
    moment_seconds: momentSeconds,
  });

const addFields = captureDetails.extend({
  archive_url: z
    .url()
    .optional()
    .describe(
      "A prefab or a model, as a .tar.gz of its folder: the `fileUrl` generate upload returned. The folder is named after its id and holds `preview.mp4`, `sheet.jpg` and either `prefab.json` and `<id>.ts`, or `model.json` and `model.glb`. Shared code its files import, such as `warm.ts`, sits beside the folder: `tar -czf ring.tgz ring warm.ts`. The folder's JSON describes it, so leave out every other field",
    ),
  image_url: z
    .url()
    .optional()
    .describe(
      "A screenshot, as PNG, JPEG or WebP and at most 5 MB: the `fileUrl` generate upload returned",
    ),
  video_url: z
    .url({ protocol: /^https$/u })
    .optional()
    .describe(
      `A recording of one moment, at most ${MAX_REFERENCE_SECONDS} seconds: the \`fileUrl\` generate upload returned`,
    ),
});

const isOneOf = (...given: readonly unknown[]) =>
  given.filter((value) => value !== undefined).length === 1;

export const referencesAddInput = addFields
  .refine(
    ({ archive_url: archive, image_url: image, video_url: video }) =>
      isOneOf(archive, image, video),
    "Give one of `archive_url`, `image_url` and `video_url`.",
  )
  .refine(
    ({ archive_url: archive, ...about }) =>
      archive === undefined || Object.values(about).every((value) => value === undefined),
    "The folder's JSON describes a prefab or a model: pass `archive_url` alone.",
  );

export const referencesProcessInput = z.object({
  id: z.string().min(1).max(64).describe("The id of a capture that is a recording"),
  wait_seconds: z
    .number()
    .int()
    .min(0)
    .max(50)
    .default(20)
    .describe("How long to wait for its frames before answering"),
});

/** What `references_add` takes: a new reference, or the id of a recording whose frames are still being cut. */
export const referencesAddToolInput = addFields.extend({
  id: referencesProcessInput.shape.id
    .optional()
    .describe("A recording added before that is still `processing`: waits for it. Pass it alone"),
  wait_seconds: referencesProcessInput.shape.wait_seconds.unwrap().optional(),
});

export const referenceIdInput = z.object({
  id: z.string().min(1).max(64).describe("The reference's id"),
});

export const referencesRecutInput = referenceIdInput.extend({
  moment_seconds: momentSeconds.unwrap().describe("Where the dense frame sheet starts, in seconds"),
});

/** `private` is for admins; `public` is in every agent's search and on the site. */
export const REFERENCE_VISIBILITIES = ["private", "public"] as const;

export const referencesUpdateInput = referenceIdInput.extend({
  credit: creator.nullable().optional().describe("Captures only: who made it, or null for nobody"),
  description: captureText.description.optional(),
  prefabs: captureText.prefabs.optional().describe("Captures only: prefabs that do what it shows"),
  game: captureText.game.optional().describe("Captures only: the game it is from"),
  name: captureText.name.optional(),
  tags: captureText.tags.optional(),
  take: captureText.take.optional().describe("Captures only: what a game should take from it"),
  timings: z.array(timing).max(24).optional().describe("What happens when"),
  visibility: z
    .enum(REFERENCE_VISIBILITIES)
    .optional()
    .describe("`public` shows it to every agent and on the site; `private` hides it"),
});

/** Most a preview or a sheet may weigh. */
export const MAX_PICTURE_BYTES = 2_625_000;

export const REFERENCE_STATUSES = ["processing", "ready", "failed"] as const;

/** A reference as an admin sees it, unfinished and unpublished ones included. */
export const managedReference = z.object({
  created_at: z.date(),
  error: z.string().nullable().describe("Why a capture's frames could not be cut"),
  id: z.string(),
  kind: z.enum(REFERENCE_KINDS),
  name: z.string(),
  reference: z
    .discriminatedUnion("kind", [
      prefabReference.omit({ files: true, guidance: true }),
      modelReference.omit({ guidance: true }),
      captureReference.omit({ guidance: true }).extend({ prefabs: z.array(z.string()) }),
    ])
    .nullable()
    .describe("Null until a capture's frames are cut"),
  status: z.enum(REFERENCE_STATUSES),
  visibility: z.enum(REFERENCE_VISIBILITIES),
});

export type ManagedReference = z.infer<typeof managedReference>;
