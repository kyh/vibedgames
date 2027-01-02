import { recipeCliName } from "./workflow.ts";
import type { AnySchema, ContractBuilderWithInputOutput } from "@orpc/contract";
import { protectedBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import { z } from "zod";

import {
  byHostedToolProcedure,
  byRecipeProcedure,
  HOSTED_ASSET_TOOLS,
  hostedToolInput,
  RECIPE_HOSTING,
  RECIPES,
  statusInput,
} from "./recipe-schema.ts";
import type {
  AssetRecipe,
  HostedAssetToolName,
  HostedToolProcedure,
  RecipeProcedure,
} from "./recipe-schema.ts";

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
  error: z.string().nullable().describe("Why the job failed"),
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
  status: z.enum(["queued", "running", "done", "failed"]),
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

const hostedTool = (name: HostedAssetToolName) => {
  const tool: (typeof HOSTED_ASSET_TOOLS)[HostedAssetToolName] = HOSTED_ASSET_TOOLS[name];

  return asset(
    tool.title,
    `${tool.description} Inputs go in through \`input_urls\` or \`archive_url\`; returns every file it writes as an output, and what it printed as \`result.stdout\`. ${RECIPE_HOSTING} Backs \`vg asset ${name} --where cloud\`; with a shell, \`vg asset ${name}\` runs it free on the user's machine.`,
  )
    .input(hostedToolInput)
    .output(recipeJob);
};

type HostedToolContract = Record<HostedToolProcedure, ReturnType<typeof hostedTool>>;

export const assetContract = {
  ...byRecipeProcedure<RecipeContract>(recipeAsset),
  ...byHostedToolProcedure<HostedToolContract>(hostedTool),
  status: asset(
    "Follow an asset recipe job",
    "Reports a recipe job's state, and once it is done its output files and result. Waits up to wait_seconds for it to end. Backs `vg job status`.",
  )
    .input(statusInput)
    .output(recipeJob),
};
