import { spawn } from "node:child_process";
import { closeSync, copyFileSync, lstatSync, openSync, readdirSync, readFileSync } from "node:fs";
import { once } from "node:events";
import path from "node:path";

import type { RecipeInput } from "@repo/contract/asset/recipe-schema";
import { z } from "zod";

import type { RecipeContext, RecipeOutcome } from "../recipe.ts";
import { MAX_CAPTURE } from "../exec.ts";
import {
  collectOutputs,
  ensureDir,
  insideDir,
  maybe,
  need,
  RecipeError,
  snapshotFiles,
} from "../recipe.ts";

type Context = RecipeContext<RecipeInput<"tool">>;

const MAX_PRINTED = 64 * 1024;

const refuseSpecialFiles = (dir: string, sub = "") => {
  for (const name of readdirSync(path.join(dir, sub))) {
    const rel = path.join(sub, name);
    const info = lstatSync(path.join(dir, rel));

    if (info.isDirectory()) {
      refuseSpecialFiles(dir, rel);
    } else if (!info.isFile() || info.nlink !== 1) {
      throw new RecipeError(`archive_url holds ${rel}, which is not a plain file or folder.`);
    }
  }
};

const unpack = async (ctx: Context, archive: string, dir: string) => {
  const tar = need(ctx.tools.tar, "tar");
  const names = await ctx.run(tar, ["-tf", archive]);

  if (names.stdout.length >= MAX_CAPTURE) {
    throw new RecipeError("archive_url lists too many entries to check.");
  }

  for (const name of names.stdout.split("\n").map((line) => line.replace(/\/+$/u, ""))) {
    if (name !== "" && name !== ".") {
      insideDir(dir, name);
    }
  }

  await ctx.run(tar, ["-xf", archive, "-C", dir]);
  refuseSpecialFiles(dir);
};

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

const SAFE_CHAR = /[^\w.-]/gu;

const flatNames = (names: readonly string[]) => {
  const taken = new Set<string>();

  return names.map((rel) => {
    const base = rel.replaceAll("/", "__").replaceAll(SAFE_CHAR, "_");
    let name = base;

    for (let n = 2; taken.has(name); n += 1) {
      name = `${n}-${base}`;
    }

    taken.add(name);

    return name;
  });
};

const tail = (text: string) => (text.length > MAX_PRINTED ? text.slice(-MAX_PRINTED) : text);

// WARNING: the tool's output goes to files, not pipes: a tool that exits right after printing loses what a pipe still holds.
const runToFiles = async (ctx: Context, vg: string, dir: string) => {
  const logs = ensureDir(path.join(ctx.work, "logs"));
  const outFile = path.join(logs, "stdout");
  const errFile = path.join(logs, "stderr");
  const out = openSync(outFile, "w");
  const err = openSync(errFile, "w");

  try {
    const child = spawn(process.execPath, [vg, "asset", ctx.params.tool, ...ctx.params.args], {
      cwd: dir,
      env: { ...process.env, CI: "1", NO_COLOR: "1" },
      signal: ctx.signal,
      stdio: ["ignore", out, err],
    });

    const [code] = z
      .tuple([z.number().nullable()])
      .rest(z.unknown())
      .parse(await once(child, "close"));

    return {
      code,
      stderr: tail(readFileSync(errFile, "utf-8")),
      stdout: tail(readFileSync(outFile, "utf-8")),
    };
  } finally {
    closeSync(out);
    closeSync(err);
  }
};

/** Runs `vg asset <tool>` in a fresh folder holding the inputs, and returns every file it writes there. */
export const runTool = async (ctx: Context) => {
  const vg = need(ctx.tools.vg, "the vg CLI");
  const dir = ensureDir(path.join(ctx.work, "run"));
  const archive = maybe(ctx.files, "archive_url");

  if (archive !== undefined) {
    await unpack(ctx, archive, dir);
  }

  const inputs = placeInputs(ctx, dir);
  const before = snapshotFiles(dir);
  const printed = await runToFiles(ctx, vg, dir);

  if (printed.code !== 0) {
    const said =
      printed.stderr.trim() || printed.stdout.trim() || `exit code ${printed.code ?? "signal"}`;

    throw new RecipeError(`vg asset ${ctx.params.tool} failed:\n${said}`);
  }

  const written = collectOutputs(dir, before);
  const names = flatNames(written.map((file) => file.name));

  ensureDir(ctx.out);

  for (const [index, file] of written.entries()) {
    copyFileSync(file.path, path.join(ctx.out, names[index] ?? file.name));
  }

  return {
    outputs: [],
    result: {
      files: written.map((file, index) => ({ name: names[index] ?? file.name, path: file.name })),
      inputs,
      stderr: tail(printed.stderr),
      stdout: tail(printed.stdout),
    },
  } satisfies RecipeOutcome;
};
