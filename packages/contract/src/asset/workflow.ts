import { z } from "zod";
import { statusInput as generation } from "../generate/generate-schema.ts";
import {
  ASSET_RECIPES,
  RECIPES,
  fbxToGlbInput,
  renderInput,
  statusInput as recipe,
} from "./recipe-schema.ts";
import type { RecipeName } from "./recipe-schema.ts";

export const assetCommands = ASSET_RECIPES.filter((name) => RECIPES[name].image !== "blender");

export const recipeCliName = (name: RecipeName) => {
  if (name.startsWith("blender-")) {
    return `vg blender ${name.slice(8)}`;
  }

  if (RECIPES[name].image === "blender") {
    return `vg blender ${name === "fbx-to-glb" ? "export" : name}`;
  }

  return `vg asset ${name}`;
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
  "bake",
  "parts",
  "measure",
  "decimate",
  "project-texture",
  "rig",
  "add-animations",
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

const camera = RECIPES["blender-render"].input;
const sceneExport = RECIPES["blender-export"].input;

const sources = {
  session_id: camera.shape.session_id.optional(),
  revision: camera.shape.revision,
  model_url: renderInput.shape.model_url.optional(),
  wait_seconds: camera.shape.wait_seconds.unwrap().optional(),
};

export const cameraInput = camera
  .extend({ mode: z.literal("camera").optional() })
  .strict()
  .transform(({ mode, ...input }) => input);

const fileRender = renderInput
  .extend({ mode: z.literal("turntable").optional() })
  .strict()
  .transform(({ mode, ...input }) => input);

export const blenderRenderInput = z
  .strictObject({
    ...sources,
    mode: z
      .enum(["camera", "turntable"])
      .optional()
      .describe("Camera for a session, turntable for a GLB. Inferred from the source."),
    frame: camera.shape.frame.unwrap().optional().describe("First frame of a camera render"),
    frames: renderInput.shape.frames
      .unwrap()
      .optional()
      .describe("One frame for a still or 2–240 for an MP4"),
    size: renderInput.shape.size.unwrap().optional().describe("Longest edge in pixels, 64–2048"),
    samples: renderInput.shape.samples
      .unwrap()
      .optional()
      .describe("Cycles samples per pixel, 1–256"),
    view: renderInput.shape.view
      .unwrap()
      .optional()
      .describe("GLB view (front, left, back, right, top or three-quarter)"),
    engine: renderInput.shape.engine
      .unwrap()
      .optional()
      .describe("GLB rendering engine (cycles, workbench or paint)"),
    transparent: renderInput.shape.transparent
      .unwrap()
      .optional()
      .describe("Transparent background for a GLB still"),
  })
  .pipe(z.union([cameraInput, fileRender]));

export const blenderExportInput = z
  .strictObject({
    ...sources,
    model_url: fbxToGlbInput.shape.model_url.optional(),
    format: sceneExport.shape.format
      .unwrap()
      .optional()
      .describe("Scene format (glb, fbx, obj, usd or blend). Direct file conversion supports glb"),
    objects: sceneExport.shape.objects.describe("Object names to export from the session"),
    apply_modifiers: sceneExport.shape.apply_modifiers
      .unwrap()
      .optional()
      .describe("Apply mesh modifiers on export"),
    include_animations: sceneExport.shape.include_animations
      .unwrap()
      .optional()
      .describe("Export animation clips when supported"),
    bake_size: sceneExport.shape.bake_size.describe(
      "Bake what a GLB cannot carry (noise, ramps, bump) into textures this many pixels wide, one set per object. Without it those maps are dropped and result.lost_materials names them",
    ),
  })
  .pipe(
    z.union([
      sceneExport.strict(),
      fbxToGlbInput
        .extend({ format: z.literal("glb").optional() })
        .strict()
        .transform(({ format, ...input }) => input),
    ]),
  );
