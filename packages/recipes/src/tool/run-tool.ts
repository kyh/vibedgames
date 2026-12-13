import { copyFileSync } from "node:fs";
import path from "node:path";

import type { RecipeInput } from "@repo/contract/asset/recipe-schema";

import type { RecipeContext, RecipeOutcome } from "../recipe.ts";
import { ensureDir, insideDir, maybe, RecipeError, snapshotFiles } from "../recipe.ts";
import { failureText, returnWritten, runVg, unpackArchive } from "../vg-run.ts";

type Context = RecipeContext<RecipeInput<"tool">>;

const placeInputs = (ctx: Context, dir: string) => {
  const sources = ctx.files.input_urls;
  const list = Array.isArray(sources) ? sources : [];

  return list.map((source, index) => {
    const name = ctx.params.input_names?.[index] ?? `input-${index + 1}${path.extname(source)}`;
    const target = insideDir(dir, name);
    copyFileSync(source, target);

    return name;
  });
};

/** Runs `vg asset <tool>` in a fresh folder holding the inputs, and returns every file it writes there. */
export const runTool = async (ctx: Context) => {
  const dir = ensureDir(path.join(ctx.work, "run"));
  const archive = maybe(ctx.files, "archive_url");

  if (archive !== undefined) {
    await unpackArchive(ctx, archive, dir);
  }

  const inputs = placeInputs(ctx, dir);
  const before = snapshotFiles(dir);

  const printed = await runVg(ctx, {
    argv: ["asset", ctx.params.tool, ...ctx.params.args],
    cwd: dir,
  });

  if (printed.code !== 0) {
    throw new RecipeError(`vg asset ${ctx.params.tool} failed:\n${failureText(printed)}`);
  }

  return {
    outputs: [],
    result: {
      files: returnWritten(ctx, dir, before),
      inputs,
      stderr: printed.stderr,
      stdout: printed.stdout,
    },
  } satisfies RecipeOutcome;
};
