import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { defineCommand } from "citty";
import { z } from "zod";
import { consola } from "consola";

import type { RouterOutputs } from "@repo/contract";
import { inspectInput, optimizeInput } from "@repo/contract/asset/asset-schema";
import { GltfInputError, inspectGlb, optimizeGlb } from "@repo/recipes/gltf";

import { createClient } from "../lib/api.ts";
import { mediaFlagArgs, readMediaInput } from "../lib/media-flags.ts";
import { uploadFile } from "../lib/media-upload.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { chooseWhere, parseWhere, whereArg } from "../lib/where.ts";
import { recipeCommands } from "./asset-recipes.ts";
import { ASSET_TOOLS } from "./asset-tools.ts";

type Client = ReturnType<typeof createClient>;

type Stats = RouterOutputs["asset"]["inspect"];

const parseInput = async <S extends z.ZodObject>(client: Client, schema: S, argv: string[]) => {
  const input = await readMediaInput(
    schema.shape,
    argv,
    async (file) => await uploadFile(client, file),
  );

  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      consola.error(`--${issue.path.join(".") || "input"}: ${issue.message}`);
    }

    process.exit(1);
  }

  return parsed.data;
};

const inspectRemote = async (argv: string[]) => {
  const client = createClient();

  return await client.asset.inspect(await parseInput(client, inspectInput, argv));
};

const saveTo = async (url: string, out: string) => {
  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Downloading ${url} failed: ${res.status} ${res.statusText}`);
  }

  const target = path.resolve(out);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, new Uint8Array(await res.arrayBuffer()));

  return target;
};

const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`;

const printStats = (stats: Stats) => {
  const [x, y, depth] = stats.bounds.size;
  consola.log(`  ${stats.triangles} triangles, ${stats.vertices} vertices, ${kb(stats.bytes)}`);
  consola.log(`  size ${x} × ${y} × ${depth} m (min y ${stats.bounds.min[1]})`);
  consola.log(
    `  ${stats.meshes} meshes, ${stats.materials} materials, ${stats.textures.length} textures`,
  );

  for (const texture of stats.textures) {
    consola.log(
      `    ${texture.name || "texture"} ${texture.width}×${texture.height} ${texture.mime} ${kb(texture.bytes)}`,
    );
  }

  for (const skin of stats.skins) {
    consola.log(`  skin ${skin.name || "(unnamed)"}: ${skin.joints} joints`);
  }

  for (const clip of stats.animations) {
    consola.log(
      `  clip ${clip.name || "(unnamed)"}: ${clip.duration_seconds}s, ${clip.channels} channels`,
    );
  }

  if (stats.extensions.length > 0) {
    consola.log(`  extensions: ${stats.extensions.join(", ")}`);
  }
};

const fail = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

const REMOTE = /^https?:\/\//iu;

const localModel = async (argv: string[]) => {
  const input = await readMediaInput(inspectInput.shape, argv, (file) => file.path);
  const source = z.string().catch("").parse(input.model_url);

  if (source === "") {
    return fail("--model_url is required: a .glb path or URL.");
  }

  if (!REMOTE.test(source)) {
    return { bytes: new Uint8Array(readFileSync(source)), source };
  }

  const res = await fetch(source);

  if (!res.ok) {
    return fail(`Downloading ${source} failed: ${res.status} ${res.statusText}`);
  }

  return { bytes: new Uint8Array(await res.arrayBuffer()), source };
};

const here = async <T>(work: () => Promise<T>) => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof GltfInputError) {
      return fail(error.message);
    }

    throw error;
  }
};

const sideOf = (where: string | undefined) => chooseWhere(parseWhere(where, fail), true, "", fail);

const outArg = {
  out: {
    description:
      "Where the processed GLB goes, e.g. public/models/hero.glb (on this machine the default is <name>-optimized.glb beside the input's name in the current folder).",
    type: "string",
  },
} as const;

const inspectArgs = { ...mediaFlagArgs(inspectInput.shape), ...whereArg, ...outputArgs };

const inspectCommand = defineCommand({
  args: inspectArgs,
  meta: {
    description:
      "Report a GLB's triangles, size in metres, textures, skeleton and animation clips.",
    name: "inspect",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, inspectArgs);

    const stats =
      sideOf(args.where) === "local"
        ? await here(async () => {
            const model = await localModel(rawArgs);

            return await inspectGlb(model.bytes);
          })
        : await inspectRemote(rawArgs);

    if (!writeStructured(stats, args)) {
      consola.success("Inspected");
      printStats(stats);
    }
  },
});

const processed = async (
  args: { out?: string; json?: boolean; field?: string },
  result: { model_url: string | null; stats: Stats; skipped_channels?: number; path?: string },
) => {
  const saved =
    result.path ??
    (args.out === undefined || args.out === "" || result.model_url === null
      ? undefined
      : await saveTo(result.model_url, args.out));

  const payload = { ...result, path: saved };

  if (!writeStructured(payload, args)) {
    consola.success(saved === undefined ? (result.model_url ?? "") : `Saved ${saved}`);
    printStats(result.stats);

    if (result.skipped_channels !== undefined && result.skipped_channels > 0) {
      consola.warn(
        `  ${result.skipped_channels} channels named joints the model lacks and were dropped`,
      );
    }
  }
};

const optimizeArgs = {
  ...mediaFlagArgs(optimizeInput.shape),
  ...outArg,
  ...whereArg,
  ...outputArgs,
};

const optimizeOptions = optimizeInput.omit({ model_url: true });

const optimizeHere = async (argv: string[], out: string | undefined) => {
  const { bytes, source } = await localModel(argv);
  const raw = await readMediaInput(optimizeOptions.shape, argv, (file) => file.path);
  const parsed = optimizeOptions.safeParse(raw);

  if (!parsed.success) {
    return fail(parsed.error.issues.map((i) => `--${i.path.join(".")}: ${i.message}`).join("\n"));
  }

  const optimized = await here(async () => await optimizeGlb(bytes, parsed.data));

  const stem = path
    .basename(REMOTE.test(source) ? new URL(source).pathname : source)
    .replace(/\.[^.]*$/u, "");

  const target = path.resolve(
    out === undefined || out === "" ? `${stem || "model"}-optimized.glb` : out,
  );

  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, optimized.bytes);

  return { model_url: null, path: target, stats: optimized.stats };
};

const optimizeCommand = defineCommand({
  args: optimizeArgs,
  meta: {
    description:
      "Make a GLB game-ready: y-up, facing, scale in metres, pivot, triangle budget, meshopt compression.",
    name: "optimize",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, optimizeArgs);

    if (sideOf(args.where) === "local") {
      await processed(args, await optimizeHere(rawArgs, args.out));

      return;
    }

    const client = createClient();
    const input = await parseInput(client, optimizeInput, rawArgs);
    await processed(args, await client.asset.optimize(input));
  },
});

const toolCommands = Object.fromEntries(
  Object.entries(ASSET_TOOLS).map(([name, tool]) => [
    name,
    defineCommand({
      meta: { description: tool.description, name },
      run: async ({ rawArgs }) => {
        const run = await tool.load();
        await run(rawArgs);
      },
    }),
  ]),
);

export const assetCommand = defineCommand({
  meta: {
    description:
      "Process game assets: 3D models, audio and video (inspect, optimize, add animations, convert, bake, render, master, cut, probe; on this machine when it can, else on vibedgames' servers), plus local image, sprite and tilemap tools.",
    name: "asset",
  },
  subCommands: {
    inspect: inspectCommand,
    optimize: optimizeCommand,
    ...recipeCommands,
    ...toolCommands,
  },
});
