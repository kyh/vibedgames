import { z } from "zod";
import { statusInput as generation } from "../generate/generate-schema.ts";
import { isModelRecipe, isSceneRecipe, statusInput as recipe } from "./recipe-schema.ts";
import type { RecipeName } from "./recipe-schema.ts";

export const recipeCliName = (name: RecipeName) => {
  if (isSceneRecipe(name)) {
    return `vg blender ${name.slice("blender-".length)}`;
  }

  return `vg ${isModelRecipe(name) ? "model" : "asset"} ${name}`;
};

export const blenderCommands = [
  "session",
  "search-assets",
  "import-asset",
  "execute-code",
  "get-scene-info",
  "preview",
  "render",
  "export",
  "parts",
] as const;

export const jobStatusInput = z
  .strictObject({
    job_id: recipe.shape.job_id.optional(),
    wait_seconds: recipe.shape.wait_seconds.unwrap().optional(),
    endpoint_id: generation.shape.endpoint_id.optional(),
    request_id: generation.shape.request_id.optional(),
    action: generation.shape.action.unwrap().optional(),
    logs: generation.shape.logs.unwrap().optional(),
  })
  .pipe(z.union([recipe.strict(), generation.strict()]));
