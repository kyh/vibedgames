import { z } from "zod";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import { fileFields, RECIPES } from "@repo/contract/asset/recipe-schema";

import type { RecipeContext, RecipeFiles, RecipeOutcome, JsonValue } from "./recipe.ts";
import type { Tools } from "./tools.ts";
import { runBlender } from "./blender/run.ts";
import { runSceneOnce } from "./blender/warm-scene.ts";
import { renderModel } from "./browser/recipe.ts";
import { exec } from "./exec.ts";
import { audioMaster } from "./ffmpeg/audio-master.ts";
import { framesToVideo } from "./ffmpeg/frames-to-video.ts";
import { referenceClip } from "./ffmpeg/reference-clip.ts";
import { textureCompress } from "./ffmpeg/texture-compress.ts";
import { trailerRender } from "./ffmpeg/trailer-render.ts";
import { inspectVideo } from "./ffmpeg/inspect-video.ts";
import { videoToSheet } from "./ffmpeg/video-to-sheet.ts";
import { collectOutputs, ensureDir, RecipeError, snapshotFiles } from "./recipe.ts";
import { playtestCanvas, playtestRun, playtestScripted } from "./playtest/run-game.ts";
import { runTool } from "./tool/run-tool.ts";
import { findTools } from "./tools.ts";

export { exec, RecipeCommandError } from "./exec.ts";

/** The Python helpers scenes import as `parts`. */
export { default as PARTS_LIBRARY } from "./blender/parts.py";

export { SCENE_EDITS, WarmScene } from "./blender/warm-scene.ts";

export type { JsonValue, RecipeFiles, RecipeOutcome, RecipeOutput } from "./recipe.ts";

export { contentTypeOf, RecipeError } from "./recipe.ts";

export type { Tools } from "./tools.ts";

export { findTools, hasTools, which } from "./tools.ts";

type Handler = (ctx: RecipeContext<never>) => Promise<RecipeOutcome>;

const HANDLERS: Record<RecipeName, Handler> = {
  "blender-execute-code": async (ctx) => await runSceneOnce(ctx, "blender-execute-code"),
  "blender-get-scene-info": async (ctx) => await runSceneOnce(ctx, "blender-get-scene-info"),
  "blender-preview": async (ctx) => await runSceneOnce(ctx, "blender-preview"),
  "blender-import-asset": async (ctx) => await runSceneOnce(ctx, "blender-import-asset"),
  "blender-export": async (ctx) => await runSceneOnce(ctx, "blender-export"),
  "blender-render": async (ctx) => await runSceneOnce(ctx, "blender-render"),

  "audio-master": audioMaster,
  bake: async (ctx) => await runBlender(ctx, "bake"),
  "fbx-to-glb": async (ctx) => await runBlender(ctx, "fbx-to-glb"),
  "frames-to-video": framesToVideo,
  decimate: async (ctx) => await runBlender(ctx, "decimate"),
  measure: async (ctx) => await runBlender(ctx, "measure"),
  "playtest-canvas": playtestCanvas,
  "playtest-run": playtestRun,
  "playtest-scripted": playtestScripted,
  "reference-clip": referenceClip,
  render: async (ctx) => await runBlender(ctx, "render"),
  "render-model": renderModel,
  "project-texture": async (ctx) => {
    const { by_part, only_changes } = RECIPES["project-texture"].input
      .pick({ by_part: true, only_changes: true })
      .parse(ctx.params);

    return await runBlender(ctx, by_part && !only_changes ? "paint-parts" : "project-texture");
  },
  rig: async (ctx) => await runBlender(ctx, "rig"),
  "add-animations": async (ctx) => await runBlender(ctx, "add-animations"),
  "texture-compress": textureCompress,
  tool: runTool,
  "trailer-render": trailerRender,
  "inspect-video": inspectVideo,
  "video-to-sheet": videoToSheet,
};

/** The schema a recipe's non-file parameters are checked against, wherever it runs. */
export const paramsSchema = (name: RecipeName) => {
  const skip = new Set([...fileFields(name), "wait_seconds"]);
  const fields: Record<string, z.ZodType> = RECIPES[name].input.shape;

  return z.object(Object.fromEntries(Object.entries(fields).filter(([key]) => !skip.has(key))));
};

export interface RunRecipeOptions {
  /** The recipe's input without its file fields; defaults are applied here. */
  params: Readonly<Record<string, JsonValue>>;
  /** Each file field as a local path (a list for `_urls`, a map for `file_urls`). */
  files: RecipeFiles;
  /** Where outputs land; a temporary folder by default. */
  out?: string;
  tools?: Tools;
  signal?: AbortSignal;
}

/** Runs a recipe on this machine with the given tools, and lists the files it wrote. */
export const runRecipe = async (name: RecipeName, options: RunRecipeOptions) => {
  const parsed = paramsSchema(name).safeParse(options.params);

  if (!parsed.success) {
    throw new RecipeError(
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    );
  }

  const work = mkdtempSync(path.join(tmpdir(), `vg-${name}-`));
  const out = ensureDir(options.out ?? path.join(work, "out"));
  const scratch = ensureDir(path.join(work, "work"));
  const { signal } = options;
  const before = snapshotFiles(out);

  try {
    const outcome = await HANDLERS[name]({
      files: options.files,
      name,
      out,
      // SAFETY: parsed.data passed paramsSchema(name), the non-file fields of RECIPES[name].input, which is what HANDLERS[name] reads.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- HANDLERS is keyed by name, and TypeScript cannot correlate the parsed schema with that one handler's input type
      params: parsed.data as never,
      run: async (program, args, runOptions) =>
        await exec(program, args, { signal, ...runOptions }),
      signal,
      tools: options.tools ?? findTools(),
      work: scratch,
    });

    return { outputs: collectOutputs(out, before), result: outcome.result };
  } finally {
    rmSync(options.out === undefined ? scratch : work, { force: true, recursive: true });
  }
};
