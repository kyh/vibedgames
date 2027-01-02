import { z } from "zod";

import { asset, recipeJob } from "../asset/asset-contract.ts";
import {
  addAnimationsInput,
  bakeInput,
  compressTexturesInput,
  convertInput,
  decimateInput,
  measureInput,
  projectTextureInput,
  RECIPE_HOSTING,
  RECIPES,
  renderInput,
  rigInput,
} from "../asset/recipe-schema.ts";
import type { ModelRecipe } from "../asset/recipe-schema.ts";
import { recipeCliName } from "../asset/workflow.ts";
import { inspectInput, optimizeInput } from "./model-schema.ts";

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

const free = "Runs on Vibedgames' servers and is not billed.";

const onFiles = <T extends z.ZodObject>(name: ModelRecipe, input: T) => {
  const recipe: (typeof RECIPES)[ModelRecipe] = RECIPES[name];

  return asset(
    recipe.title,
    `${recipe.description} ${"hosting" in recipe ? recipe.hosting : `${RECIPE_HOSTING} Backs \`${recipeCliName(name)}\`.`}`,
  )
    .input(input)
    .output(recipeJob);
};

/** One step on a model file: each procedure is the `vg model` command and `model_*` tool of its name. */
export const modelContract = {
  addAnimations: onFiles("add-animations", addAnimationsInput),
  bake: onFiles("bake", bakeInput),
  compressTextures: onFiles("compress-textures", compressTexturesInput),
  convert: onFiles("convert", convertInput),
  decimate: onFiles("decimate", decimateInput),
  inspect: asset(
    "Inspect a 3D model",
    `Reports what a GLB holds: triangles and vertices, its bounding box in metres, materials, each texture's pixel size and bytes, each skeleton's joints, each animation clip's name and length, and the extensions it uses. Use it before placing a generated model and after model optimize to check the result. ${free} Backs \`vg model inspect\`.`,
  )
    .input(inspectInput)
    .output(assetStats),

  optimize: asset(
    "Normalize, simplify and compress a 3D model",
    `Makes a GLB game-ready in one pass: turns a z-up model y-up, turns it by \`turn_degrees\` (e.g. -90 to turn a model facing +x to face +z), scales it to a height or size in metres, moves its pivot to its feet or centre, simplifies it to a triangle budget (free, and enough down to about a fifth of the triangles; below that it tears, so use \`model decimate\` first), removes duplicate and unused data, and quantizes and meshopt-compresses it (\`compress\`). \`strip_meshes\` keeps only the skeleton and animations, for clip files. Textures pass through unchanged (\`model compress-textures\` shrinks them). Run it on every model \`generate 3d\` or \`model add-animations\` returns before the game loads it. ${free} Backs \`vg model optimize\`.`,
  )
    .input(optimizeInput)
    .output(processed),
  measure: onFiles("measure", measureInput),
  projectTexture: onFiles("project-texture", projectTextureInput),
  render: onFiles("render", renderInput),
  rig: onFiles("rig", rigInput),
};
