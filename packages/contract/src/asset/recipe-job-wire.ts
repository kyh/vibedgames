import { z } from "zod";

import { MAX_WAIT_SECONDS } from "../generate/generate-schema.ts";

/** A file a recipe job wrote, as the media Worker keeps it. */
export const recipeJobOutput = z.object({
  bytes: z.number(),
  contentType: z.string(),
  name: z.string(),
});

/** An input file the web Worker hands a job: one URL for one field. */
export const recipeJobFile = z.object({
  field: z.string(),
  /** The R2 key of a file stored here, which the job reads instead of its URL. */
  key: z.string().optional(),
  url: z.string(),
});

/** The body of `POST /jobs/{id}/start` on the media Worker. */
export const recipeJobStart = z.object({
  /** For a hosted playtest: where its decisions go, and the playtest token the job adds to each. */
  decide: z.object({ token: z.string().min(1), url: z.url() }).optional(),
  files: z.array(recipeJobFile).max(64),
  params: z.record(z.string(), z.json()),
  recipe: z.string(),
  userId: z.string().min(1),
});

/** What the web Worker records once it has billed a job and stored its outputs. */
export const recipeJobFinal = z.object({
  cost_usd: z.number(),
  error: z.string().optional(),
  outputs: z.array(
    z.object({ bytes: z.number(), content_type: z.string(), name: z.string(), url: z.string() }),
  ),
});

/** A recipe job's state, as the media Worker stores it and answers it. */
export const recipeJobState = z.object({
  capSeconds: z.number(),
  createdAt: z.number(),
  endedAt: z.number().nullable(),
  error: z.string().nullable(),
  final: recipeJobFinal.nullable(),
  /** For a Blender session call: the warm-container seconds it bills at the idle rate. */
  idleSeconds: z.number().nullable().default(null),
  outputs: z.array(recipeJobOutput),
  recipe: z.string(),
  result: z.json().nullable(),
  seconds: z.number().nullable(),
  status: z.enum(["queued", "running", "done", "failed", "cancelled"]),
  userId: z.string(),
});

export type RecipeJobState = z.infer<typeof recipeJobState>;

export type RecipeJobFinal = z.infer<typeof recipeJobFinal>;

/** `GET /jobs/{id}?wait=N` holds the answer until the job ends or N seconds pass. */
export const recipeJobWait = z.coerce.number().int().min(0).max(MAX_WAIT_SECONDS).catch(0);

/** True once a job has stopped running, whatever its outcome. */
export const recipeJobEnded = (state: Pick<RecipeJobState, "status">) =>
  state.status === "done" || state.status === "failed" || state.status === "cancelled";
