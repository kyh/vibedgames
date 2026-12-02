import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { consola } from "consola";
import { create as tarCreate } from "tar";
import { z } from "zod";

import type { HOSTED_ASSET_TOOLS } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";

import { createClient } from "../../lib/api.ts";
import { uploadFile } from "../../lib/media-upload.ts";
import { download, followJob } from "../../lib/recipe-job.ts";

type HostedTool = (typeof HOSTED_ASSET_TOOLS)[number];

const die = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

const toolResult = z.object({
  files: z.array(z.object({ name: z.string(), path: z.string() })).default([]),
  stderr: z.string().default(""),
  stdout: z.string().default(""),
});

const relativeHere = (value: string) => {
  const rel = path.relative(process.cwd(), path.resolve(value));

  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    return die(
      `${value} is outside the current folder; run from a folder that holds every file the tool reads.`,
    );
  }

  return rel.split(path.sep).join("/");
};

/** The arguments with every existing path made relative to here, and those paths, which go up as the archive. */
export const shipPaths = (args: readonly string[]) => {
  const inputs = new Set<string>();

  const rewrite = (value: string) => {
    if (value === "" || value.startsWith("-") || !existsSync(value)) {
      return value;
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

const uploadArchive = async (client: ReturnType<typeof createClient>, inputs: string[]) => {
  if (inputs.length === 0) {
    return null;
  }

  const dir = mkdtempSync(path.join(tmpdir(), "vg-tool-"));
  const tarball = path.join(dir, "inputs.tar");

  try {
    await tarCreate({ cwd: process.cwd(), file: tarball, portable: true }, inputs);

    return await uploadFile(client, {
      contentType: "application/x-tar",
      filename: "inputs.tar",
      path: tarball,
    });
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};

/**
 * `vg asset <tool> --where cloud`: runs the tool on vibedgames' servers (the `tool` recipe) with
 * the files its arguments name, then writes what it wrote back at the same paths here.
 */
export const runToolInCloud = async (tool: HostedTool, argv: readonly string[]) => {
  const client = createClient();
  const { args, inputs } = shipPaths(argv);
  const archive = await uploadArchive(client, inputs);

  const job = await followJob(
    client,
    await client.asset.tool({ archive_url: archive ?? undefined, args, tool, wait_seconds: 20 }),
  );

  if (job.status === "failed") {
    die(job.error ?? `vg asset ${tool} failed on vibedgames.`);
  }

  const result = toolResult.parse(job.result);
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

  process.stderr.write(`${tool} ran on vibedgames ($${job.cost_usd ?? 0})\n`);
};
