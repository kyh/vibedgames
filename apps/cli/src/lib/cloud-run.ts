import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { consola } from "consola";
import { create as tarCreate } from "tar";
import { z } from "zod";

import { runInOrder } from "@repo/contract/run-in-order";

import type { createClient } from "./api.ts";
import type { followJob } from "./recipe-job.ts";
import { uploadFile } from "./media-upload.ts";
import { download } from "./recipe-job.ts";

type Client = ReturnType<typeof createClient>;

/** Prints the message and exits 1. */
export const die = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

const ranResult = z.object({
  code: z.number().nullable().default(0),
  files: z.array(z.object({ name: z.string(), path: z.string() })).default([]),
  stderr: z.string().default(""),
  stdout: z.string().default(""),
});

const withoutSymlinks = (value: string) => {
  const missing: string[] = [];
  let existing = path.resolve(value);

  while (!existsSync(existing) && path.dirname(existing) !== existing) {
    missing.unshift(path.basename(existing));
    existing = path.dirname(existing);
  }

  return path.join(realpathSync(existing), ...missing);
};

/** A path as the run folder names it: relative to here, and inside it. */
export const relativeHere = (value: string) => {
  const rel = path.relative(withoutSymlinks(process.cwd()), withoutSymlinks(value));

  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    return die(
      `${value} is outside the current folder; run from a folder that holds every file the command reads.`,
    );
  }

  return rel.split(path.sep).join("/");
};

/** The arguments with every existing path made relative to here, and those paths, which go up as the archive. */
export const shipPaths = (args: readonly string[]) => {
  const inputs = new Set<string>();

  const rewrite = (value: string) => {
    if (value === "" || value.startsWith("-")) {
      return value;
    }

    if (!existsSync(value)) {
      return path.isAbsolute(value) ? relativeHere(value) : value;
    }

    const rel = relativeHere(value);
    inputs.add(rel);

    return rel;
  };

  const rewritten = args.map((arg) => {
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;

    return eq === -1 ? rewrite(arg) : `${arg.slice(0, eq + 1)}${rewrite(arg.slice(eq + 1))}`;
  });

  return { args: rewritten, inputs: [...inputs] };
};

/** Tars these paths (relative to here) and uploads the tar; null when there is nothing to send. */
export const uploadArchive = async (client: Client, inputs: readonly string[]) => {
  if (inputs.length === 0) {
    return null;
  }

  const dir = mkdtempSync(path.join(tmpdir(), "vg-cloud-"));
  const tarball = path.join(dir, "inputs.tar");

  try {
    await tarCreate({ cwd: process.cwd(), file: tarball, portable: true }, [...inputs]);

    return await uploadFile(client, {
      contentType: "application/x-tar",
      filename: "inputs.tar",
      path: tarball,
    });
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};

/** Prints what the job's command printed and writes every file it wrote back at its path here. */
export const landResult = async (job: Awaited<ReturnType<typeof followJob>>, what: string) => {
  const result = ranResult.parse(job.result);
  const where = new Map(result.files.map((file) => [file.name, file.path]));

  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);

  const saved = await runInOrder(job.outputs, async (output) => {
    const target = path.resolve(where.get(output.name) ?? output.name);
    relativeHere(target);

    return await download(output.url, target);
  });

  for (const file of saved) {
    process.stderr.write(`  ${path.relative(process.cwd(), file)}\n`);
  }

  process.stderr.write(`${what} ran on Vibedgames ($${job.cost_usd ?? 0})\n`);

  return result;
};
