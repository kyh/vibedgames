// oxlint-disable-next-line typescript/triple-slash-reference -- types the .py text imports for every program that compiles this file, the CLI and media among them
/// <reference path="./python.d.ts" />
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import type { RecipeContext } from "../recipe.ts";
import { need, RecipeError } from "../recipe.ts";
import ADD_ANIMATIONS from "./add_animations.py";
import BAKE from "./bake.py";
import FBX_TO_GLB from "./fbx_to_glb.py";
import DECIMATE from "./decimate.py";
import MEASURE from "./measure.py";
import BEND from "./bend.py";
import PAINT_PARTS from "./paint_parts.py";
import PICTURES from "./pictures.py";
import PRELUDE from "./prelude.py";
import RENDER from "./render.py";
import PROJECT_TEXTURE from "./project_texture.py";
import RIG_CLIPS from "./rig_clips.json" with { type: "json" };
import RIG from "./rig.py";
import RIG_HANDS from "./rig_hands.py";
import RIG_PART from "./rig_part.py";

const BLENDER_SCRIPTS = {
  "add-animations": ADD_ANIMATIONS,
  bake: BAKE,
  "fbx-to-glb": FBX_TO_GLB,
  decimate: DECIMATE,
  measure: MEASURE,
  render: RENDER,
  "paint-parts": PAINT_PARTS,
  "project-texture": PROJECT_TEXTURE,
  rig: RIG,
} as const;

export type BlenderRecipe = keyof typeof BLENDER_SCRIPTS;

const RECIPE_ERROR = /recipe error: (?<message>.+)/u;

/** Runs a fixed Blender script headless, without user settings or a .blend's own scripts. */
export const runBlender = async (ctx: RecipeContext<unknown>, recipe: BlenderRecipe) => {
  const blender = need(ctx.tools.blender, "Blender");
  const script = path.join(ctx.work, "recipe.py");
  const args = path.join(ctx.work, "args.json");
  const result = path.join(ctx.work, "result.json");

  writeFileSync(path.join(ctx.work, "prelude.py"), PRELUDE);
  writeFileSync(path.join(ctx.work, "bend.py"), BEND);
  writeFileSync(path.join(ctx.work, "pictures.py"), PICTURES);
  writeFileSync(script, BLENDER_SCRIPTS[recipe]);

  if (recipe === "rig") {
    writeFileSync(path.join(ctx.work, "rig_clips.json"), JSON.stringify(RIG_CLIPS));
    writeFileSync(path.join(ctx.work, "rig_hands.py"), RIG_HANDS);
    writeFileSync(path.join(ctx.work, "rig_part.py"), RIG_PART);
  }

  writeFileSync(
    args,
    JSON.stringify({
      recipe,
      files: ctx.files,
      out: ctx.out,
      params: ctx.params,
      result,
      work: ctx.work,
    }),
  );

  const run = await ctx.run(
    blender,
    [
      "--background",
      "--factory-startup",
      "--disable-autoexec",
      "--python-exit-code",
      "1",
      "--python-expr",
      `import sys; sys.path.insert(0, ${JSON.stringify(ctx.work)})`,
      "--python",
      script,
      "--",
      args,
    ],
    { allowFailure: true, cwd: ctx.work },
  );

  if (run.code !== 0) {
    const message = RECIPE_ERROR.exec(`${run.stderr}\n${run.stdout}`)?.groups?.message;
    const tail = `${run.stdout}\n${run.stderr}`.trim().split("\n").slice(-10).join("\n");

    throw new RecipeError(message ?? `Blender failed:\n${tail}`);
  }

  return { outputs: [], result: z.json().parse(JSON.parse(readFileSync(result, "utf-8"))) };
};
