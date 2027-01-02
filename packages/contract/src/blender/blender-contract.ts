import { z } from "zod";

import { asset, recipeJob } from "../asset/asset-contract.ts";
import {
  addAnimationsInput,
  bakeInput,
  blenderSearchInput,
  blenderSessionInput,
  decimateInput,
  measureInput,
  projectTextureInput,
  RECIPE_HOSTING,
  RECIPES,
  rigInput,
  SCENE_IDLE_SECONDS,
} from "../asset/recipe-schema.ts";
import type { BlenderRecipe } from "../asset/recipe-schema.ts";
import { blenderExportInput, blenderRenderInput, recipeCliName } from "../asset/workflow.ts";
import { KEEP_DAYS } from "../keep-days.ts";

const onScene = <T extends z.ZodObject>(recipe: { title: string; description: string; input: T }) =>
  asset(
    recipe.title,
    `${recipe.description} Runs in the session's warm cloud Blender, billed by the second, including the time it stays warm between calls (up to ${SCENE_IDLE_SECONDS / 60} minutes after the last). Poll job_status with job_id.`,
  )
    .input(recipe.input)
    .output(recipeJob);

const onFiles = <T extends z.ZodObject>(name: BlenderRecipe, input: T) => {
  const recipe: (typeof RECIPES)[BlenderRecipe] = RECIPES[name];

  return asset(
    recipe.title,
    `${recipe.description} ${"hosting" in recipe ? recipe.hosting : `${RECIPE_HOSTING} Backs \`${recipeCliName(name)}\`.`}`,
  )
    .input(input)
    .output(recipeJob);
};

/** Blender: each procedure is the `vg blender` command and `blender_*` tool of its name. */
export const blenderContract = {
  addAnimations: onFiles("add-animations", addAnimationsInput),
  bake: onFiles("bake", bakeInput),
  decimate: onFiles("decimate", decimateInput),
  executeCode: onScene(RECIPES["blender-execute-code"]),
  export: asset(
    "Export a Blender scene or convert a file",
    "Supply session_id to export GLB, FBX, OBJ, USD or the complete blend scene. Set bake_size when the GLB's materials use noise, ramps or bump, which it otherwise drops. Or supply model_url to convert an FBX or OBJ directly to GLB. Billed from $0.01. Follow job_id with job_status.",
  )
    .input(blenderExportInput)
    .output(recipeJob),
  getSceneInfo: onScene(RECIPES["blender-get-scene-info"]),
  importAsset: onScene(RECIPES["blender-import-asset"]),
  measure: onFiles("measure", measureInput),
  preview: onScene(RECIPES["blender-preview"]),
  projectTexture: onFiles("project-texture", projectTextureInput),
  render: asset(
    "Render a camera or turntable",
    "Supply session_id for a scene camera or model_url for a GLB turntable. One frame returns a still. Set frames above one for video. Billed from $0.01. Follow job_id with job_status.",
  )
    .input(blenderRenderInput)
    .output(recipeJob),
  rig: onFiles("rig", rigInput),
  searchAssets: asset("Search Blender assets", "Find CC0 Poly Haven assets to import by id.")
    .input(blenderSearchInput)
    .output(z.json()),
  session: asset(
    "Manage Blender scenes",
    `Create, resume, list, fork, restore or delete a private Blender scene. Fork optionally accepts a revision. Restore requires one. A scene is deleted ${KEEP_DAYS} days after its last use once its newest revision is exported whole; list shows when.`,
  )
    .input(blenderSessionInput)
    .output(z.json()),
};
