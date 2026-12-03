import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { defineCommand } from "citty";
import { consola } from "consola";
import { z } from "zod";

import type { RouterOutputs } from "@repo/contract";
import type { AssetRecipe, RecipeName, RecipeTool } from "@repo/contract/asset/recipe-schema";
import type { RecipeFiles, Tools } from "@repo/recipes";
import { ASSET_RECIPES, fileFields, RECIPES } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { exec, findTools, hasTools, runRecipe } from "@repo/recipes";
import { GltfInputError, mergeClipsGlb, SkeletonMismatchError } from "@repo/recipes/gltf";

import type { JsonObject, JsonValue } from "../lib/types.ts";
import { createClient } from "../lib/api.ts";
import { mediaFlagArgs, readMediaInput } from "../lib/media-flags.ts";
import { uploadFile } from "../lib/media-upload.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { download, finish, followJob, waitForJob } from "../lib/recipe-job.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { chooseWhere, parseWhere, whereArg } from "../lib/where.ts";

type Job = RouterOutputs["asset"]["status"];

const INSTALL = {
  blender: "Blender (blender.org, or set BLENDER_PATH)",
  browser: "vite, three and playwright with its Chromium in the project",
  ffmpeg: "ffmpeg and ffprobe on PATH",
  "gltf-transform": "gltf-transform on PATH (npm i -g @gltf-transform/cli)",
  ktx: "KTX-Software's toktx on PATH (github.com/KhronosGroup/KTX-Software/releases)",
  vg: "the vg CLI",
  "agent-browser": "agent-browser (`vg playtest` installs it)",
} as const satisfies Record<RecipeTool, string>;

const REMOTE = /^https?:\/\//iu;

const scratch: string[] = [];

const scratchDir = (prefix: string) => {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  scratch.push(dir);

  return dir;
};

const dropScratch = () => {
  for (const dir of scratch.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
};

const flagOf = (argv: string[], key: string) => {
  for (const [i, arg] of argv.entries()) {
    if (arg === `--${key}`) {
      return { index: i + 1, value: argv[i + 1] };
    }

    if (arg.startsWith(`--${key}=`)) {
      return { index: i, inline: true, value: arg.slice(key.length + 3) };
    }
  }

  return null;
};

const isDir = (value: string) => {
  try {
    return statSync(value).isDirectory();
  } catch {
    return false;
  }
};

const packFolders = async (name: RecipeName, argv: string[], tools: Tools) => {
  const next = [...argv];

  await runInOrder(fileFields(name), async (key) => {
    const flag = flagOf(next, key);
    const folder = flag?.value;

    if (flag === null || folder === undefined || !isDir(folder)) {
      return;
    }

    if (tools.tar === undefined) {
      throw new Error(`--${key} is a folder; packing it needs tar on PATH.`);
    }

    const tarball = path.join(scratchDir("vg-pack-"), `${key}.tar`);
    await exec(tools.tar, ["-cf", tarball, "-C", path.resolve(folder), "."]);
    next[flag.index] = flag.inline === true ? `--${key}=${tarball}` : tarball;
  });

  return next;
};

const localValue = async (value: string, dir: string, key: string, index: number) => {
  if (!REMOTE.test(value)) {
    return path.resolve(value);
  }

  const ext = path.extname(new URL(value).pathname) || ".bin";

  return await download(value, path.join(dir, `${key}-${index}${ext}`));
};

const splitInput = async (name: RecipeName, input: JsonObject) => {
  const dir = scratchDir("vg-in-");
  const files: RecipeFiles = {};
  const params: Record<string, JsonValue> = {};
  const fields = new Set(fileFields(name));
  let index = 0;

  const fetchOne = async (key: string, value: string) => {
    index += 1;

    return await localValue(value, dir, key, index);
  };

  await runInOrder(Object.entries(input), async ([key, value]) => {
    const single = z.string().safeParse(value);
    const list = z.array(z.string()).safeParse(value);

    if (!fields.has(key)) {
      params[key] = value;
    } else if (single.success) {
      files[key] = await fetchOne(key, single.data);
    } else if (list.success) {
      files[key] = await runInOrder(list.data, async (item) => await fetchOne(key, item));
    } else {
      throw new Error(`--${key} takes a path or URL.`);
    }
  });

  return { files, params };
};

const fail = (message: string): never => {
  consola.error(message);
  dropScratch();
  process.exit(1);
};

const toolsFor: (name: RecipeName, argv: string[]) => readonly RecipeTool[] = (name, argv) =>
  name === "texture-compress" && flagOf(argv, "format")?.value === "ktx2"
    ? [...RECIPES[name].tools, "ktx"]
    : RECIPES[name].tools;

const needsOf = (name: RecipeName, argv: string[], tools: Tools) => {
  const needs = toolsFor(name, argv);

  return {
    installed: hasTools(tools, needs),
    names: needs.map((tool) => INSTALL[tool]).join(", "),
  };
};

const runLocally = async (name: RecipeName, argv: string[], out: string, tools: Tools) => {
  const input = await readMediaInput(RECIPES[name].input.shape, argv, (file) => file.path);

  const { files, params } = await splitInput(name, input);
  const started = performance.now();
  const outcome = await runRecipe(name, { files, out, params, tools });

  return {
    cost_usd: 0,
    job_id: null,
    outputs: outcome.outputs.map((o) => ({ bytes: o.bytes, name: o.name, path: o.path })),
    result: outcome.result,
    seconds: (performance.now() - started) / 1000,
    status: "done",
    where: "local",
  };
};

const GLTF_PATH = /\.(?:glb|gltf)$/iu;

const readAll = async function* readAll(files: readonly string[]) {
  for (const file of files) {
    yield new Uint8Array(readFileSync(file));
  }
};

const mergeHere = async (argv: string[], out: string) => {
  const input = await readMediaInput(RECIPES["add-animations"].input.shape, argv, (f) => f.path);
  const { files, params } = await splitInput("add-animations", input);
  const clips = z.array(z.string()).safeParse(files.animation_urls);
  const model = z.string().safeParse(files.model_url);

  if (!clips.success || !model.success || !clips.data.every((clip) => GLTF_PATH.test(clip))) {
    return null;
  }

  const options = z
    .object({ keep_animations: z.boolean().default(true), names: z.array(z.string()).optional() })
    .parse(params);

  const started = performance.now();

  try {
    const merged = await mergeClipsGlb(
      new Uint8Array(readFileSync(model.data)),
      readAll(clips.data),
      options,
    );

    mkdirSync(out, { recursive: true });
    const target = path.join(out, "model.glb");
    writeFileSync(target, merged.bytes);

    return {
      cost_usd: 0,
      job_id: null,
      outputs: [{ bytes: merged.bytes.byteLength, name: "model.glb", path: target }],
      result: {
        animations: merged.stats.animations.map((a) => a.name),
        skipped_channels: merged.skipped_channels,
      },
      seconds: (performance.now() - started) / 1000,
      status: "done",
      where: "local",
    };
  } catch (error) {
    if (error instanceof SkeletonMismatchError) {
      return null;
    }

    if (error instanceof GltfInputError) {
      return fail(error.message);
    }

    throw error;
  }
};

type Client = ReturnType<typeof createClient>;

const SUBMIT: Record<AssetRecipe, (client: Client, input: JsonObject) => Promise<Job>> = {
  "add-animations": async (client, input) =>
    await client.asset.addAnimations(RECIPES["add-animations"].input.parse(input)),
  "audio-master": async (client, input) =>
    await client.asset.audioMaster(RECIPES["audio-master"].input.parse(input)),
  bake: async (client, input) => await client.asset.bake(RECIPES.bake.input.parse(input)),
  "fbx-to-glb": async (client, input) =>
    await client.asset.fbxToGlb(RECIPES["fbx-to-glb"].input.parse(input)),
  "frames-to-video": async (client, input) =>
    await client.asset.framesToVideo(RECIPES["frames-to-video"].input.parse(input)),
  render: async (client, input) => await client.asset.render(RECIPES.render.input.parse(input)),
  "render-model": async (client, input) =>
    await client.asset.renderModel(RECIPES["render-model"].input.parse(input)),
  "texture-compress": async (client, input) =>
    await client.asset.textureCompress(RECIPES["texture-compress"].input.parse(input)),
  tool: async (client, input) => await client.asset.tool(RECIPES.tool.input.parse(input)),
  "trailer-render": async (client, input) =>
    await client.asset.trailerRender(RECIPES["trailer-render"].input.parse(input)),
  "video-probe": async (client, input) =>
    await client.asset.videoProbe(RECIPES["video-probe"].input.parse(input)),
  "video-to-sheet": async (client, input) =>
    await client.asset.videoToSheet(RECIPES["video-to-sheet"].input.parse(input)),
};

const runInCloud = async (name: AssetRecipe, argv: string[], out: string) => {
  const client = createClient();
  const schema = RECIPES[name].input;

  const raw = await readMediaInput(
    schema.shape,
    argv,
    async (file) => await uploadFile(client, file),
  );

  const parsed = schema.safeParse(raw);

  if (!parsed.success) {
    fail(parsed.error.issues.map((i) => `--${i.path.join(".")}: ${i.message}`).join("\n"));
  }

  const job = await followJob(client, await SUBMIT[name](client, raw));

  if (job.status === "failed") {
    fail(`${name} failed: ${job.error ?? "no reason given"}`);
  }

  return await finish(job, out);
};

const placeOutputs = (outputs: { name: string; path: string }[], target: string) => {
  const [only] = outputs;

  if (outputs.length !== 1 || only === undefined) {
    fail(`--out names one file, but the recipe wrote ${outputs.length}; pass a folder instead.`);

    return;
  }

  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(only.path, target);
  only.path = target;
};

const recipeCommand = (name: AssetRecipe) => {
  const fields = RECIPES[name].input.shape;

  const args = {
    ...mediaFlagArgs(fields),
    out: {
      description: `Folder the output files go in (./${name} by default), or a file path when the recipe writes one file.`,
      type: "string",
    },
    ...whereArg,
    ...outputArgs,
  } as const;

  return defineCommand({
    args,
    meta: {
      description: `${RECIPES[name].title}. Runs locally when ${RECIPES[name].tools.join(" and ")} is installed, else on vibedgames' servers (billed from $0.01).`,
      name,
    },
    run: async ({ args: given, rawArgs }) => {
      assertKnownFlags(rawArgs, args);
      const where = parseWhere(given.where, fail);
      const tools = findTools();
      const target = path.resolve(given.out ?? name);
      const toFile = path.extname(target) !== "";
      const out = toFile ? scratchDir(`vg-${name}-`) : target;

      try {
        const argv = await packFolders(name, rawArgs, tools);
        const needs = needsOf(name, argv, tools);

        const merged =
          name === "add-animations" && where === "auto" && !needs.installed
            ? await mergeHere(argv, out)
            : null;

        const chosen = merged ? "local" : chooseWhere(where, needs.installed, needs.names, fail);

        const report =
          merged ??
          (chosen === "local"
            ? await runLocally(name, argv, out, tools)
            : await runInCloud(name, argv, out));

        if (toFile) {
          placeOutputs(report.outputs, target);
        }

        if (!writeStructured(report, given)) {
          consola.success(
            `${name} done ${chosen === "local" ? "on this machine" : "on vibedgames"}`,
          );

          for (const output of report.outputs) {
            consola.log(`  ${output.path}`);
          }

          consola.log(JSON.stringify(report.result, null, 2));
        }
      } finally {
        dropScratch();
      }
    },
  });
};

const statusCommand = defineCommand({
  args: {
    job_id: { description: "The job id a recipe returned.", required: true, type: "positional" },
    out: { description: "Folder to download the outputs to, once done.", type: "string" },
    ...outputArgs,
  },
  meta: { description: "Follow a hosted recipe job and download its outputs.", name: "status" },
  run: async ({ args }) => {
    const job = await waitForJob(createClient(), args.job_id);

    const report =
      args.out === undefined || args.out === "" ? job : await finish(job, path.resolve(args.out));

    if (!writeStructured(report, args)) {
      consola.log(JSON.stringify(report, null, 2));
    }

    if (job.status === "failed") {
      fail(`${job.recipe} failed: ${job.error ?? "no reason given"}`);
    }
  },
});

const CUSTOM_COMMANDS: ReadonlySet<AssetRecipe> = new Set(["render-model", "tool"]);

/** One `vg asset <recipe>` per hosted recipe, plus `vg asset status`. */
export const recipeCommands = {
  ...Object.fromEntries(
    ASSET_RECIPES.filter((name) => !CUSTOM_COMMANDS.has(name)).map((name) => [
      name,
      recipeCommand(name),
    ]),
  ),
  status: statusCommand,
};
