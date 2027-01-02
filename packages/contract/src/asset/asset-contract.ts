import { recipeCliName } from "./workflow.ts";
import type { AnySchema, ContractBuilderWithInputOutput } from "@orpc/contract";
import { protectedBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import { KEEP_DAYS } from "../keep-days.ts";
import { z } from "zod";

import { inspectInput, optimizeInput } from "./asset-schema.ts";
import {
  blenderSessionInput,
  blenderSearchInput,
  byHostedToolProcedure,
  byRecipeProcedure,
  HOSTED_ASSET_TOOLS,
  hostedToolInput,
  RECIPE_HOSTING,
  RECIPES,
  SCENE_IDLE_SECONDS,
  statusInput,
} from "./recipe-schema.ts";
import type {
  AssetRecipe,
  HostedAssetToolName,
  HostedToolProcedure,
  RecipeProcedure,
} from "./recipe-schema.ts";

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

const assetStats = z.object({
  animations: z
    .array(
      z.object({
        channels: z.number().int(),
        duration_seconds: z.number(),
        name: z.string(),
      }),
    )
    .describe("Each animation clip, by the name a loader finds it under"),
  bounds: z
    .object({ max: vec3, min: vec3, size: vec3 })
    .describe("The default scene's bounding box in metres, y up"),
  bytes: z.number().int().describe("The GLB's size in bytes"),
  extensions: z.array(z.string()).describe("The glTF extensions the file uses"),
  materials: z.number().int(),
  meshes: z.number().int(),
  skins: z
    .array(z.object({ joints: z.number().int(), name: z.string() }))
    .describe("Each skeleton and its joint count"),
  textures: z
    .array(
      z.object({
        bytes: z.number().int(),
        height: z.number().int().nullable(),
        mime: z.string(),
        name: z.string(),
        width: z.number().int().nullable(),
      }),
    )
    .describe("Each texture image, its pixel size and bytes"),
  triangles: z.number().int(),
  vertices: z.number().int(),
});

const processed = z.object({
  model_url: z.string().describe("The processed GLB's URL, to download or pass to the next step"),
  stats: assetStats,
});

const FOR_GAMES =
  "Only for assets of a game the user is building; do not call it for media that has nothing to do with a game.";

const asset = (summary: string, description: string) =>
  protectedBase.meta(requiresScope("generate")).meta(
    documented({
      description: `${description} ${FOR_GAMES}`,
      errors: [400, 412, 413, 502],
      summary,
    }),
  );

const free = "Runs on Vibedgames' servers and is not billed.";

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
    `${recipe.description} ${"hosting" in recipe ? recipe.hosting : `${RECIPE_HOSTING} Backs \`${recipeCliName(name)}\`.`}`,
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

const sceneAsset = <T extends z.ZodObject>(recipe: {
  title: string;
  description: string;
  input: T;
}) =>
  asset(
    recipe.title,
    `${recipe.description} Runs in the session's warm cloud Blender, billed by the second, including the time it stays warm between calls (up to ${SCENE_IDLE_SECONDS / 60} minutes after the last). Poll job_status with job_id.`,
  )
    .input(recipe.input)
    .output(recipeJob);

export const assetContract = {
  blenderSession: asset(
    "Manage Blender scenes",
    `Create, resume, list, fork, restore or delete a private Blender scene. Fork optionally accepts a revision. Restore requires one. A scene is deleted ${KEEP_DAYS} days after its last use once its newest revision is exported whole; list shows when.`,
  )
    .input(blenderSessionInput)
    .output(z.json()),
  blenderSearchAssets: asset("Search Blender assets", "Find CC0 Poly Haven assets to import by id.")
    .input(blenderSearchInput)
    .output(z.json()),
  blenderExecuteCode: sceneAsset(RECIPES["blender-execute-code"]),
  blenderGetSceneInfo: sceneAsset(RECIPES["blender-get-scene-info"]),
  blenderPreview: sceneAsset(RECIPES["blender-preview"]),
  blenderImportAsset: sceneAsset(RECIPES["blender-import-asset"]),
  blenderExport: sceneAsset(RECIPES["blender-export"]),
  blenderRender: sceneAsset(RECIPES["blender-render"]),

  ...byRecipeProcedure<RecipeContract>(recipeAsset),
  ...byHostedToolProcedure<HostedToolContract>(hostedTool),
  inspectModel: asset(
    "Inspect a 3D model",
    `Reports what a GLB holds: triangles and vertices, its bounding box in metres, materials, each texture's pixel size and bytes, each skeleton's joints, each animation clip's name and length, and the extensions it uses. Use it before placing a generated model and after asset optimize to check the result. ${free} Backs \`vg asset inspect-model\`.`,
  )
    .input(inspectInput)
    .output(assetStats),

  optimize: asset(
    "Normalize, simplify and compress a 3D model",
    `Makes a GLB game-ready in one pass: turns a z-up model y-up, turns it by \`yaw_degrees\` (e.g. -90 to turn a model facing +x to face +z), scales it to a height or size in metres, moves its pivot to its feet or centre, simplifies it to a triangle budget, removes duplicate and unused data, and quantizes and meshopt-compresses it (\`compress\`). \`strip_meshes\` keeps only the skeleton and animations, for clip files. Textures pass through unchanged (\`asset texture-compress\` shrinks them). Run it on every model \`generate 3d\` or \`blender add-animations\` returns before the game loads it. ${free} Backs \`vg asset optimize\`.`,
  )
    .input(optimizeInput)
    .output(processed),

  status: asset(
    "Follow an asset recipe job",
    "Reports a recipe job's state, and once it is done its output files and result. Waits up to wait_seconds for it to end. Backs `vg job status`.",
  )
    .input(statusInput)
    .output(recipeJob),
};
