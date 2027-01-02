import { existsSync, lstatSync, readdirSync, statSync, symlinkSync } from "node:fs";
import path from "node:path";

import type { RecipeInput } from "@repo/contract/asset/recipe-schema";

import type { JsonValue, RecipeContext } from "../recipe.ts";
import { MAX_CAPTURE } from "../exec.ts";
import { ensureDir, insideDir, need, one, RecipeError } from "../recipe.ts";
import { renderFactory } from "./render-threejs.ts";

type Params = Omit<RecipeInput<"render-threejs">, "project_url" | "wait_seconds">;

const SOFTWARE_GL = [
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
] as const;

const refuseSpecialFiles = (dir: string, sub = "") => {
  for (const name of readdirSync(path.join(dir, sub))) {
    const rel = path.join(sub, name);
    const info = lstatSync(path.join(dir, rel));

    if (info.isDirectory()) {
      refuseSpecialFiles(dir, rel);
    } else if (!info.isFile() || info.nlink !== 1) {
      throw new RecipeError(`project_url holds ${rel}, which is not a plain file.`);
    }
  }
};

const unpack = async (ctx: RecipeContext<Params>, source: string) => {
  if (statSync(source).isDirectory()) {
    return source;
  }

  const tar = need(ctx.tools.tar, "tar");
  const dir = ensureDir(path.join(ctx.work, "project"));
  const names = await ctx.run(tar, ["-tf", source]);

  if (names.stdout.length >= MAX_CAPTURE) {
    throw new RecipeError("project_url lists too many entries to check.");
  }

  for (const name of names.stdout.split("\n").map((line) => line.replace(/\/+$/u, ""))) {
    if (name !== "" && name !== ".") {
      insideDir(dir, name);

      if (name.split("/").includes("node_modules")) {
        throw new RecipeError(
          "project_url holds node_modules; send only the factory and its files.",
        );
      }
    }
  }

  await ctx.run(tar, ["-xf", source, "-C", dir]);
  refuseSpecialFiles(dir);

  return dir;
};

/** The hosted `render-threejs` recipe: unpacks the project and renders it against the image's three. */
export const renderThreejs = async (ctx: RecipeContext<Params>) => {
  const modules = need(ctx.tools.renderModules, "vite, playwright and three");
  const project = await unpack(ctx, one(ctx.files, "project_url"));
  const factory = insideDir(project, ctx.params.factory);

  if (!existsSync(factory)) {
    throw new RecipeError(`project_url has no ${ctx.params.factory}.`);
  }

  const linked = path.join(project, "node_modules");

  if (!existsSync(linked)) {
    symlinkSync(path.join(modules, "node_modules"), linked, "dir");
  }

  const rendered = await renderFactory({
    chromiumArgs: SOFTWARE_GL,
    elevation: ctx.params.elevation,
    exportMeshes: ctx.params.export_meshes,
    exportName: ctx.params.export_name,
    factory: ctx.params.factory,
    mapStripped: ctx.params.map_stripped,
    modules,
    outDir: ctx.out,
    project,
    size: ctx.params.size,
    transparent: ctx.params.transparent,
    views: ctx.params.views,
  });

  const result: JsonValue = {
    contact: rendered.contact,
    problems: rendered.problems,
    views: rendered.views,
  };

  return { outputs: [], result };
};
