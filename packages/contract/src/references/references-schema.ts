import { z } from "zod";

import { frameSheet, MAX_REFERENCE_SECONDS, referenceClipInput } from "../asset/recipe-schema.ts";

/** The kinds of reference: code or a 3D model an agent copies into a game, and a recording it studies. */
export const REFERENCE_KINDS = ["effect", "model", "clip"] as const;

/** What an effect is written for. */
export const EFFECT_ENGINES = ["three", "phaser"] as const;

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

const uploadId = z
  .string()
  .regex(/^[a-z][a-z0-9-]{1,63}$/u)
  .refine((id) => !id.startsWith("clip-"), "clip- is for recordings");

/** An effect's `effect.json`: everything about it but its code and its pictures. */
export const effectMeta = z.strictObject({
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
  engine: z.enum(EFFECT_ENGINES),
  id: uploadId,
  name: z.string().min(1).max(60),
  notes: z.array(z.string().min(1)),
  tags: tags.min(1),
  timings: z.array(timing),
  usage: z.string().min(1),
});

export type EffectMeta = z.infer<typeof effectMeta>;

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

/** What the folder of an effect or a model holds beside it. */
export const REFERENCE_PICTURES = { preview: "preview.mp4", sheet: "sheet.jpg" } as const;

const sourceFile = z.strictObject({
  content: z.string().min(1).max(200_000),
  path: z
    .string()
    .regex(/^(?:[a-z0-9][\w-]*\/)?[a-z0-9][\w-]*\.ts$/u)
    .describe("Its path beside the effect's folder, e.g. `hit-burst/hit-burst.ts` or `warm.ts`"),
});

export const referencesSearchInput = z.object({
  engine: z
    .enum(EFFECT_ENGINES)
    .optional()
    .describe("Keep only effects written for `three` (three.js) or `phaser` (Phaser 4)"),
  kind: z
    .enum(REFERENCE_KINDS)
    .optional()
    .describe(
      "`effect` for code to copy into the game, `model` for a 3D model to load, `clip` for a recording to study",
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
  description: z.string(),
  engine: z.enum(EFFECT_ENGINES).nullable().describe("What an effect is written for"),
  game: z.string().nullable().describe("The game a clip was recorded in"),
  id: z.string().describe("Pass it to references get"),
  image_url: z.url(),
  kind: z.enum(REFERENCE_KINDS),
  name: z.string(),
  tags: z.array(z.string()),
  video_url: z.url(),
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
  video_url: z.url(),
};

const sheetAt = frameSheet.extend({ url: z.url() });

export const effectReference = z.object({
  ...effectMeta.omit({ description: true, id: true, name: true, tags: true, timings: true }).shape,
  ...shared,
  files: z.array(sourceFile),
  kind: z.literal("effect"),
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
});

export const clipReference = z.object({
  ...shared,
  duration_ms: z.number().int(),
  effects: z
    .array(z.object({ id: z.string(), name: z.string() }))
    .describe("Effects in the library that do what it shows"),
  fps: z.number(),
  game: z.string().nullable(),
  kind: z.literal("clip"),
  moment: sheetAt.describe("The dense sheet of its key moment: read timing and poses off it"),
  overview: sheetAt.describe("Frames spread across the whole clip"),
  take: z.array(z.string()).describe("What to take from it into a game"),
});

export const referencesGetOutput = z.discriminatedUnion("kind", [
  effectReference,
  modelReference,
  clipReference,
]);

export type ReferenceDetail = z.infer<typeof referencesGetOutput>;

/** The text of a clip, which a model drafts and an admin edits. */
export const clipText = {
  description: z
    .string()
    .trim()
    .max(600)
    .describe("What moves, how, and why it works, so a search can find it"),
  effects: z.array(uploadId).max(12).describe("Ids of effects that do what the clip shows"),
  game: z.string().trim().max(80).describe("The game it was recorded in, credited beside it"),
  name: z.string().trim().max(80).describe("What it shows, in a few words"),
  tags: tags.describe("Lowercase words it is found by, e.g. `impact`, `melee`, `menu`"),
  take: take.describe("What a game should take from it, one point each"),
};

const { moment_seconds: momentSeconds } = referenceClipInput.shape;

export const referencesAddClipInput = z
  .object(clipText)
  .partial()
  .extend({
    moment_seconds: momentSeconds,
    video_url: z
      .url({ protocol: /^https$/u })
      .describe(
        `A recording of one moment, at most ${MAX_REFERENCE_SECONDS} seconds: the \`fileUrl\` generate upload returned`,
      ),
  });

export const referencesProcessInput = z.object({
  id: z.string().min(1).max(64).describe("The clip's id"),
  wait_seconds: z
    .number()
    .int()
    .min(0)
    .max(50)
    .default(20)
    .describe("How long to wait for its frames before answering"),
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
  description: clipText.description.optional(),
  effects: clipText.effects.optional().describe("Clips only: effects that do what it shows"),
  game: clipText.game.optional().describe("Clips only: the game it was recorded in"),
  name: clipText.name.optional(),
  tags: clipText.tags.optional(),
  take: clipText.take.optional().describe("Clips only: what a game should take from it"),
  timings: z.array(timing).max(24).optional().describe("What happens when"),
  visibility: z
    .enum(REFERENCE_VISIBILITIES)
    .optional()
    .describe("`public` shows it to every agent and on the site; `private` hides it"),
});

export const MAX_PICTURE_CHARACTERS = 1_500_000;

const picture = z.base64().min(1).max(MAX_PICTURE_CHARACTERS);

const pictures = {
  preview: picture.describe("Its `preview.mp4`, as base64"),
  sheet: picture.describe("Its `sheet.jpg`: frames labelled in milliseconds, as base64"),
};

export const referencesAddEffectInput = z.object({
  effect: effectMeta.describe("The effect's `effect.json`"),
  files: z
    .array(sourceFile)
    .min(1)
    .max(12)
    .describe("Its code, with every shared file that code imports"),
  ...pictures,
});

export const referencesAddModelInput = z.object({
  model: modelMeta.describe("The model's `model.json`"),
  model_url: z
    .url({ protocol: /^https$/u })
    .describe("Its `model.glb`: the `fileUrl` generate upload returned"),
  ...pictures,
});

export const REFERENCE_STATUSES = ["processing", "ready", "failed"] as const;

/** A reference as an admin sees it, unfinished and unpublished ones included. */
export const managedReference = z.object({
  created_at: z.date(),
  error: z.string().nullable().describe("Why a clip's frames could not be cut"),
  id: z.string(),
  kind: z.enum(REFERENCE_KINDS),
  name: z.string(),
  reference: z
    .discriminatedUnion("kind", [
      effectReference.omit({ files: true, guidance: true }),
      modelReference.omit({ guidance: true }),
      clipReference.omit({ guidance: true }).extend({ effects: z.array(z.string()) }),
    ])
    .nullable()
    .describe("Null until a clip's frames are cut"),
  status: z.enum(REFERENCE_STATUSES),
  visibility: z.enum(REFERENCE_VISIBILITIES),
});

export type ManagedReference = z.infer<typeof managedReference>;
