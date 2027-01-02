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
    wait_seconds: recipe.shape.wait_seconds
      .unwrap()
      .optional()
      .describe("How long to wait for the job to end before answering with where it is"),
    endpoint_id: generation.shape.endpoint_id.optional(),
    request_id: generation.shape.request_id.optional(),
    action: generation.shape.action
      .unwrap()
      .optional()
      .describe(
        "`status` (the default) reports where the job is; `cancel` stops it, and a job_id bills only the time it ran; `result` is for a generation: it fetches the output once COMPLETED",
      ),
    logs: generation.shape.logs
      .unwrap()
      .optional()
      .describe("Include a generation's logs with its status"),
  })
  .pipe(z.union([recipe.strict(), generation.strict()]));
