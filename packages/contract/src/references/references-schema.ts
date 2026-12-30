import { z } from "zod";

import { frameSheet, MAX_REFERENCE_SECONDS } from "../asset/recipe-schema.ts";

/** The two kinds of reference: code an agent copies into a game, and a recording it studies. */
export const REFERENCE_TYPES = ["effect", "clip"] as const;

/** What an effect is written for. */
export const EFFECT_ENGINES = ["three", "phaser"] as const;

const TAG = /^[a-z0-9][a-z0-9-]{0,31}$/u;

const tags = z
  .array(z.string().trim().toLowerCase().regex(TAG, "a tag is one lowercase word, e.g. `impact`"))
  .max(16);

const take = z.array(z.string().trim().min(1).max(400)).max(12);

/** One thing that happens in a clip, and when. */
export const timing = z.object({
  at_ms: z.number().int().min(0).describe("Milliseconds from the clip's start"),
  what: z.string().trim().min(1).max(200),
});

const effectId = z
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
  credit: z.strictObject({ license: z.string(), name: z.string(), url: z.url() }).nullable(),
  duration_ms: z.number().int().positive().nullable(),
  engine: z.enum(EFFECT_ENGINES),
  id: effectId,
  notes: z.array(z.string().min(1)),
  summary: z.string().min(1).max(300),
  tags: tags.min(1),
  timings: z.array(timing),
  title: z.string().min(1).max(60),
  usage: z.string().min(1),
});

export type EffectMeta = z.infer<typeof effectMeta>;

/** What an effect's folder holds beside its code. */
export const EFFECT_PICTURES = { preview: "preview.mp4", sheet: "sheet.jpg" } as const;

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
      "What it should look or feel like, in a few words, e.g. `heavy sword hit`; everything when empty",
    ),
  tag: z
    .string()
    .trim()
    .toLowerCase()
    .max(32)
    .optional()
    .describe("Keep only references with this tag, e.g. `impact`"),
  type: z
    .enum(REFERENCE_TYPES)
    .optional()
    .describe("`effect` for code to copy into the game, `clip` for a recording to study"),
});

const listed = z.object({
  engine: z.enum(EFFECT_ENGINES).nullable().describe("What an effect is written for"),
  game: z.string().nullable().describe("The game a clip was recorded in"),
  id: z.string().describe("Pass it to references get"),
  image_url: z.url(),
  summary: z.string(),
  tags: z.array(z.string()),
  title: z.string(),
  type: z.enum(REFERENCE_TYPES),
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
  guidance: z.string().describe("Free text for the agent: how to use this reference."),
  id: z.string(),
  image_url: z.url(),
  summary: z.string(),
  tags: z.array(z.string()),
  timings: z.array(timing),
  title: z.string(),
  video_url: z.url(),
};

const sheetAt = frameSheet.extend({ url: z.url() });

export const effectReference = z.object({
  ...effectMeta.omit({ id: true, summary: true, tags: true, timings: true, title: true }).shape,
  ...shared,
  files: z.array(sourceFile),
  type: z.literal("effect"),
});

export const clipReference = z.object({
  ...shared,
  duration_ms: z.number().int(),
  effects: z.array(z.string()).describe("Ids of effects in the library that do what it shows"),
  fps: z.number(),
  game: z.string().nullable(),
  moment: sheetAt.describe("The dense sheet of its key moment: read timing and poses off it"),
  overview: sheetAt.describe("Frames spread across the whole clip"),
  take: z.array(z.string()).describe("What to take from it into a game"),
  type: z.literal("clip"),
});

export const referencesGetOutput = z.discriminatedUnion("type", [effectReference, clipReference]);

export type ReferenceDetail = z.infer<typeof referencesGetOutput>;

const clipText = {
  effects: z.array(effectId).max(12).describe("Ids of effects that do what the clip shows"),
  game: z.string().trim().max(80).describe("The game it was recorded in, credited beside it"),
  summary: z
    .string()
    .trim()
    .max(600)
    .describe("What moves, how, and why it works, so a search can find it"),
  tags: tags.describe("Lowercase words it is found by, e.g. `impact`, `melee`, `menu`"),
  take: take.describe("What a game should take from it, one point each"),
  title: z.string().trim().max(80).describe("What it shows, in a few words"),
};

const momentSeconds = z
  .number()
  .min(0)
  .max(MAX_REFERENCE_SECONDS)
  .describe("Where the dense frame sheet starts, in seconds");

export const referencesAddInput = z.object({
  effects: clipText.effects.optional(),
  game: clipText.game.optional(),
  moment_seconds: momentSeconds
    .optional()
    .describe(
      "Where the dense frame sheet starts, in seconds; found from the biggest change if omitted",
    ),
  summary: clipText.summary.optional(),
  tags: clipText.tags.optional(),
  take: clipText.take.optional(),
  title: clipText.title.optional(),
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

export const clipIdInput = z.object({ id: z.string().min(1).max(64).describe("The clip's id") });

export const referencesRecutInput = clipIdInput.extend({ moment_seconds: momentSeconds });

export const referencesUpdateInput = clipIdInput.extend({
  effects: clipText.effects.optional(),
  game: clipText.game.optional(),
  published: z
    .boolean()
    .optional()
    .describe("true shows it to every agent and on the site; false hides it again"),
  summary: clipText.summary.optional(),
  tags: clipText.tags.optional(),
  take: clipText.take.optional(),
  timings: z.array(timing).max(24).optional().describe("What happens when, in the clip"),
  title: clipText.title.optional(),
});

export const MAX_EFFECT_PICTURE_CHARACTERS = 1_500_000;

const picture = z.base64().min(1).max(MAX_EFFECT_PICTURE_CHARACTERS);

export const referencesAddEffectInput = z.object({
  effect: effectMeta.describe("The effect's `effect.json`"),
  files: z
    .array(sourceFile)
    .min(1)
    .max(12)
    .describe("Its code, with every shared file that code imports"),
  preview: picture.describe("Its `preview.mp4`, as base64"),
  sheet: picture.describe("Its `sheet.jpg`: frames labelled in milliseconds, as base64"),
});

/** `live` is the one agents get; publishing another version makes it `old`. */
export const EFFECT_STATES = ["draft", "live", "old"] as const;

const versionId = z.string().min(1).max(64).describe("One uploaded version of an effect");

/** One version of an effect as an admin sees it. */
export const managedEffect = z.object({
  created_at: z.date(),
  effect: effectReference.omit({ files: true, guidance: true }),
  id: versionId,
  state: z.enum(EFFECT_STATES),
});

export type ManagedEffect = z.infer<typeof managedEffect>;

export const effectVersionInput = z.object({ id: versionId });

export const referencesPublishEffectInput = effectVersionInput.extend({
  published: z
    .boolean()
    .describe("true shows this version to every agent and on the site; false hides it again"),
});

export const CLIP_STATES = ["processing", "ready", "failed"] as const;

/** A clip as the person adding it sees it: unfinished, unpublished or live. */
export const managedClip = z.object({
  clip: clipReference.omit({ guidance: true }).nullable().describe("Null until its frames are cut"),
  created_at: z.date(),
  error: z.string().nullable(),
  id: z.string(),
  published: z.boolean(),
  state: z.enum(CLIP_STATES),
  title: z.string(),
});

export type ManagedClip = z.infer<typeof managedClip>;
