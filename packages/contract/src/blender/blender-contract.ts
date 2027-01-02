import { z } from "zod";

import { asset, recipeJob } from "../asset/asset-contract.ts";
import {
  blenderSearchInput,
  blenderSessionInput,
  RECIPES,
  SCENE_IDLE_SECONDS,
} from "../asset/recipe-schema.ts";
import { KEEP_DAYS } from "../keep-days.ts";

const onScene = <T extends z.ZodObject>(recipe: { title: string; description: string; input: T }) =>
  asset(
    recipe.title,
    `${recipe.description} Runs in the session's warm cloud Blender, billed by the second, including the time it stays warm between calls (up to ${SCENE_IDLE_SECONDS / 60} minutes after the last). Poll job_status with job_id.`,
  )
    .input(recipe.input)
    .output(recipeJob);

/** A live Blender scene: each procedure is the `vg blender` command and `blender_*` tool of its name. */
export const blenderContract = {
  executeCode: onScene(RECIPES["blender-execute-code"]),
  export: onScene(RECIPES["blender-export"]),
  getSceneInfo: onScene(RECIPES["blender-get-scene-info"]),
  importAsset: onScene(RECIPES["blender-import-asset"]),
  preview: onScene(RECIPES["blender-preview"]),
  render: onScene(RECIPES["blender-render"]),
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
