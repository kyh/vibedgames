import { spawn } from "node:child_process";
import { closeSync, copyFileSync, lstatSync, openSync, readdirSync, readFileSync } from "node:fs";
import { once } from "node:events";
import path from "node:path";

import { z } from "zod";

import type { RecipeContext } from "./recipe.ts";
import { MAX_CAPTURE } from "./exec.ts";
import { collectOutputs, ensureDir, insideDir, need, RecipeError } from "./recipe.ts";
import { inheritedEnv } from "./env.ts";

type Context = RecipeContext<unknown>;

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

/** Unpacks a tar into `dir`, refusing any entry that would land outside it or is not a plain file. */
export const unpackArchive = async (ctx: Context, archive: string, dir: string) => {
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

interface VgRun {
  /** What follows `vg`, e.g. `["asset", "sizes", "hero.png"]`. */
  argv: readonly string[];
  cwd: string;
  /** Set for the run; an undefined value leaves the variable out. */
  env?: Readonly<Record<string, string | undefined>>;
}

// WARNING: the command's output goes to files, not pipes: a command that exits right after printing loses what a pipe still holds.
/** Runs the vg CLI in `cwd` and returns its exit code and the end of what it printed. */
export const runVg = async (ctx: Context, run: VgRun) => {
  const vg = need(ctx.tools.vg, "the vg CLI");
  const logs = ensureDir(path.join(ctx.work, "logs"));
  const outFile = path.join(logs, "stdout");
  const errFile = path.join(logs, "stderr");
  const out = openSync(outFile, "w");
  const err = openSync(errFile, "w");

  try {
    const child = spawn(process.execPath, [vg, ...run.argv], {
      cwd: run.cwd,
      env: { ...inheritedEnv(), CI: "1", NO_COLOR: "1", ...run.env },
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

/** What a failed run said, for its error. */
export const failureText = (printed: Awaited<ReturnType<typeof runVg>>) =>
  [printed.stderr.trim(), printed.stdout.trim()].filter((text) => text !== "").join("\n") ||
  `exit code ${printed.code ?? "signal"}`;

/**
 * Copies every file written under `dir` since `before` to the recipe's outputs, under flat
 * names (`out/sheet.png` → `out__sheet.png`), and maps each name back to its path.
 */
export const returnWritten = (ctx: Context, dir: string, before: Map<string, string>) => {
  const written = collectOutputs(dir, before);
  const names = flatNames(written.map((file) => file.name));

  ensureDir(ctx.out);

  for (const [index, file] of written.entries()) {
    copyFileSync(file.path, path.join(ctx.out, names[index] ?? file.name));
  }

  return written.map((file, index) => ({ name: names[index] ?? file.name, path: file.name }));
};
