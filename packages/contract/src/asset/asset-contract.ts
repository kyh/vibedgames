import { recipeCliName } from "./workflow.ts";
import type { AnySchema, ContractBuilderWithInputOutput } from "@orpc/contract";
import { protectedBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import { z } from "zod";

import { IMAGE_TOOLS } from "./image-tools.ts";
import type { ImageToolName } from "./image-tools.ts";
import { byRecipeProcedure, RECIPE_HOSTING, RECIPES, statusInput } from "./recipe-schema.ts";
import type { AssetRecipe, RecipeProcedure } from "./recipe-schema.ts";

const FOR_GAMES =
  "Only for assets of a game the user is building; do not call it for media that has nothing to do with a game.";

/** The base of every procedure that makes or reads a game's assets: its scope, errors and docs. */
export const asset = (summary: string, description: string) =>
  protectedBase.meta(requiresScope("generate")).meta(
    documented({
      description: `${description} ${FOR_GAMES}`,
      errors: [400, 412, 413, 502],
      summary,
    }),
  );

/** A hosted recipe job as every procedure that starts or follows one answers it. */
export const recipeJob = z.object({
  cost_usd: z.number().nullable().describe("What the job billed, once it ended"),
  error: z.string().nullable().describe("Why the job failed or stopped"),
  job_id: z
    .string()
    .nullable()
    .describe("Follow the job with job status; null when it finished within the call"),
  outputs: z
    .array(
      z.object({
        bytes: z.number().int(),
        content_type: z.string(),
        name: z.string(),
        url: z.string().describe("The file's URL, to download or pass to the next step"),
      }),
    )
    .describe("The files the recipe wrote, once done"),
  recipe: z.string(),
  result: z.json().nullable().describe("What the recipe measured or reports, once done"),
  seconds: z.number().nullable().describe("How long it ran"),
  status: z.enum(["queued", "running", "done", "failed", "cancelled"]),
});

const recipeAsset = (name: AssetRecipe) => {
  const recipe: (typeof RECIPES)[AssetRecipe] = RECIPES[name];

  return asset(
    recipe.title,
    `${recipe.description} ${RECIPE_HOSTING} Backs \`${recipeCliName(name)}\`.`,
  )
    .input(recipe.input)
    .output(recipeJob);
};

type AssetErrors =
  ReturnType<typeof recipeAsset> extends ContractBuilderWithInputOutput<
    AnySchema,
    AnySchema,
    infer E
  >
    ? E
    : never;

type RecipeContract = {
  [N in AssetRecipe as RecipeProcedure<N>]: ContractBuilderWithInputOutput<
    (typeof RECIPES)[N]["input"],
    typeof recipeJob,
    AssetErrors
  >;
};

const imageTool = <T extends z.ZodObject>(name: ImageToolName, input: T) => {
  const tool: (typeof IMAGE_TOOLS)[ImageToolName] = IMAGE_TOOLS[name];

  return asset(
    tool.title,
    `${tool.description} Returns every file it writes as an output, and what it printed as \`result.stdout\`. ${RECIPE_HOSTING} With a shell, \`vg asset ${name}\` does the same free on the user's machine.`,
  )
    .input(input)
    .output(recipeJob);
};

export const assetContract = {
  ...byRecipeProcedure<RecipeContract>(recipeAsset),
  alignFraming: imageTool("align-framing", IMAGE_TOOLS["align-framing"].input),
  chromaClean: imageTool("chroma-clean", IMAGE_TOOLS["chroma-clean"].input),
  compareReference: imageTool("compare-reference", IMAGE_TOOLS["compare-reference"].input),
  inspectAseprite: imageTool("inspect-aseprite", IMAGE_TOOLS["inspect-aseprite"].input),
  inspectImage: imageTool("inspect-image", IMAGE_TOOLS["inspect-image"].input),
  manifestCheck: imageTool("manifest-check", IMAGE_TOOLS["manifest-check"].input),
  normalizeCanvas: imageTool("normalize-canvas", IMAGE_TOOLS["normalize-canvas"].input),
  packSpritesheet: imageTool("pack-spritesheet", IMAGE_TOOLS["pack-spritesheet"].input),
  pixelSnapper: imageTool("pixel-snapper", IMAGE_TOOLS["pixel-snapper"].input),
  scaleImage: imageTool("scale-image", IMAGE_TOOLS["scale-image"].input),
  sliceSpritesheet: imageTool("slice-spritesheet", IMAGE_TOOLS["slice-spritesheet"].input),
  spriteBaseline: imageTool("sprite-baseline", IMAGE_TOOLS["sprite-baseline"].input),
  spritePresets: imageTool("sprite-presets", IMAGE_TOOLS["sprite-presets"].input),
  spritePrompt: imageTool("sprite-prompt", IMAGE_TOOLS["sprite-prompt"].input),
  status: asset(
    "Follow or cancel an asset recipe job",
    "Reports a recipe job's state, and once it is done its output files and result; `cancel` stops it. Waits up to wait_seconds for it to end. Backs `vg job status`.",
  )
    .input(statusInput)
    .output(recipeJob),
};
