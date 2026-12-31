import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import type { RouterOutputs } from "@repo/contract";
import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import {
  REFERENCE_PICTURES,
  referencesAddClipInput,
  referencesGetInput,
  referencesSearchInput,
} from "@repo/contract/references/references-schema";
import { repeatWhile, runInOrder } from "@repo/contract/run-in-order";
import { defineCommand } from "citty";
import { consola } from "consola";

import { createClient, createPublicClient } from "../lib/api.ts";
import { copyFiles } from "../lib/copy-files.ts";
import { readExplicitLocalFile } from "../lib/media-args.ts";
import { mediaFlagArgs, readMediaInput } from "../lib/media-flags.ts";
import { uploadFile } from "../lib/media-upload.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { download } from "../lib/recipe-job.ts";
import {
  isFolder,
  isModelFolder,
  readEffectFolder,
  readModelFolder,
} from "../lib/reference-folder.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

type Reference = RouterOutputs["references"]["get"];

type Effect = Extract<Reference, { kind: "effect" }>;

type Model = Extract<Reference, { kind: "model" }>;

type Clip = Extract<Reference, { kind: "clip" }>;

const EFFECTS_FOLDER = "src/effects";
const MODELS_FOLDER = "public/models";
const PICTURES_FOLDER = "art/references";
const POLL_MS = 3000;
const USAGE_EXIT = 2;

const printIssues = (issues: readonly { message: string; path: readonly PropertyKey[] }[]) => {
  for (const { message, path: at } of issues) {
    consola.error(`--${at.map(String).join(".")}: ${message}`);
  }
};

const refuseUpload = () => {
  throw new Error("Give recordings as files, not as a flag.");
};

const searchArgs = {
  ...mediaFlagArgs(referencesSearchInput.shape),
  query: {
    description:
      "What it should look or feel like, in your own words, e.g. `heavy sword hit`; everything when omitted.",
    required: false,
    type: "positional",
  },
  ...outputArgs,
} as const;

const searchCommand = defineCommand({
  args: searchArgs,
  meta: {
    description:
      "Search the references library: effects and 3D models to copy into a game and clips of games to study (no login needed). Same as the references_search MCP tool.",
    name: "search",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, searchArgs);
    const { query: _query, ...flags } = referencesSearchInput.shape;

    const input = referencesSearchInput.safeParse({
      ...(await readMediaInput(flags, rawArgs, refuseUpload)),
      query: args.query,
    });

    if (!input.success) {
      printIssues(input.error.issues);
      process.exit(USAGE_EXIT);
    }

    try {
      const found = await createPublicClient().references.search(input.data);

      if (writeStructured(found, args)) {
        return;
      }

      for (const { description, engine, game, id, kind, name } of found.references) {
        const about = [kind, engine, game].filter((part) => part !== null);
        consola.log(`${id}  ${name} (${about.join(", ")})\n  ${description}`);
      }

      consola.info(found.guidance);
    } catch (error) {
      consola.error(
        `Could not search the references: ${error instanceof Error ? error.message : String(error)}`,
      );

      process.exit(1);
    }
  },
});

const saveEffect = async (effect: Effect, out = EFFECTS_FOLDER) => {
  const { files, ...about } = effect;
  const copied = copyFiles(files, out);
  const pictures = path.join(PICTURES_FOLDER, effect.id);
  const sheet = await download(effect.image_url, path.join(pictures, REFERENCE_PICTURES.sheet));

  return { ...about, files: files.map((file) => file.path), ...copied, pictures: [sheet] };
};

const saveModel = async (model: Model, out = MODELS_FOLDER) => {
  const [file, sheet] = await Promise.all([
    download(model.model_url, path.join(out, `${model.id}.glb`)),
    download(model.image_url, path.join(PICTURES_FOLDER, model.id, REFERENCE_PICTURES.sheet)),
  ]);

  return { ...model, file, pictures: [sheet] };
};

const saveClip = async (clip: Clip, out = PICTURES_FOLDER) => {
  const folder = path.join(out, clip.id);

  const pictures = await Promise.all([
    download(clip.moment.url, path.join(folder, REFERENCE_CLIP_FILES.moment)),
    download(clip.overview.url, path.join(folder, REFERENCE_CLIP_FILES.overview)),
    download(clip.video_url, path.join(folder, REFERENCE_CLIP_FILES.video)),
  ]);

  return { ...clip, pictures };
};

const printTimings = (timings: Reference["timings"]) => {
  for (const { at_ms: at, what } of timings) {
    consola.log(`  ${at} ms  ${what}`);
  }
};

const printEffect = (effect: Awaited<ReturnType<typeof saveEffect>>) => {
  consola.log(`${effect.name}: ${effect.description}\n`);
  consola.log(`${effect.usage}\n`);

  for (const { default: value, name, what } of effect.controls) {
    consola.log(`  ${name} = ${value}  ${what}`);
  }

  consola.log("");
  printTimings(effect.timings);
  consola.log(["", ...effect.notes.map((note) => `- ${note}`), ""].join("\n"));

  if (effect.kept.length > 0) {
    consola.warn(`Already there and different, so left alone: ${effect.kept.join(", ")}`);
  }

  consola.success(
    `Wrote ${effect.written.length === 0 ? "nothing new" : effect.written.join(", ")}. Look at ${effect.pictures.join(", ")} first.`,
  );
};

const printModel = (model: Awaited<ReturnType<typeof saveModel>>) => {
  consola.log(`${model.name}: ${model.description}\n`);
  consola.log(`${model.usage}\n`);
  consola.log(`${model.triangles} triangles. Animations:`);

  for (const { duration_ms: duration, name } of model.animations) {
    consola.log(`  ${name}  ${duration} ms`);
  }

  consola.log(["", ...model.notes.map((note) => `- ${note}`), ""].join("\n"));
  consola.success(`Saved ${model.file}. Look at ${model.pictures.join(", ")} first.`);
};

const printClip = (clip: Awaited<ReturnType<typeof saveClip>>) => {
  const from = clip.game === null ? "" : ` (${clip.game})`;
  consola.log(`${clip.name}${from}: ${clip.description}\n`);
  printTimings(clip.timings);
  consola.log(["", ...clip.take.map((point) => `- ${point}`), ""].join("\n"));

  if (clip.effects.length > 0) {
    consola.info(`Effects that do this: ${clip.effects.map(({ id }) => id).join(", ")}`);
  }

  consola.success(
    `Saved ${clip.pictures.join(", ")}. Read the timing off ${REFERENCE_CLIP_FILES.moment}.`,
  );
};

const getArgs = {
  id: {
    description: "The reference's id, as `vg references search` lists it.",
    required: true,
    type: "positional",
  },
  out: {
    description: `Folder to write to. Default ${EFFECTS_FOLDER} for an effect's code, ${MODELS_FOLDER} for a model and ${PICTURES_FOLDER} for a clip's frames; the frame sheet of an effect or a model always goes to ${PICTURES_FOLDER}.`,
    type: "string",
  },
  ...outputArgs,
} as const;

const getCommand = defineCommand({
  args: getArgs,
  meta: {
    description:
      "Open a reference: write an effect's code or a model's file into the game, or save a clip's frames and video (no login needed). Same as the references_get MCP tool.",
    name: "get",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, getArgs);
    const input = referencesGetInput.safeParse({ id: args.id });

    if (!input.success) {
      printIssues(input.error.issues);
      process.exit(USAGE_EXIT);
    }

    try {
      const reference = await createPublicClient().references.get(input.data);

      if (reference.kind === "effect") {
        const saved = await saveEffect(reference, args.out);

        if (!writeStructured(saved, args)) {
          printEffect(saved);
        }

        return;
      }

      if (reference.kind === "model") {
        const saved = await saveModel(reference, args.out);

        if (!writeStructured(saved, args)) {
          printModel(saved);
        }

        return;
      }

      const saved = await saveClip(reference, args.out);

      if (!writeStructured(saved, args)) {
        printClip(saved);
      }
    } catch (error) {
      consola.error(
        `Could not open "${args.id}": ${error instanceof Error ? error.message : String(error)}`,
      );

      process.exit(1);
    }
  },
});

const { video_url: _videoUrl, ...addFields } = referencesAddClipInput.shape;

const addArgs = {
  files: {
    description:
      "Recordings, one moment each (60 fps, at most 60 seconds, under 100 MB, with the HUD on), or folders named after their id, each with sheet.jpg, preview.mp4 and either an effect (`<id>.ts` and effect.json) or a 3D model (model.glb and model.json). The flags below describe recordings.",
    required: true,
    type: "positional",
  },
  ...mediaFlagArgs(addFields),
  ...outputArgs,
} as const;

type Client = ReturnType<typeof createClient>;

const addClip = async (client: Client, file: string, text: Awaited<ReturnType<typeof textOf>>) => {
  const local = readExplicitLocalFile(file);

  if (!local) {
    throw new Error(`No file at ${file}.`);
  }

  consola.start(`Uploading ${file}`);

  let clip = await client.references.addClip({
    ...text,
    video_url: await uploadFile(client, local),
  });

  consola.start(`Cutting frames for ${clip.id}`);

  await repeatWhile(async () => {
    if (clip.status !== "processing") {
      return false;
    }

    clip = await client.references.process({ id: clip.id, wait_seconds: 20 });

    if (clip.status === "processing") {
      await sleep(POLL_MS);
    }

    return true;
  });

  if (clip.status === "failed") {
    throw new Error(`${file} (${clip.id}): ${clip.error ?? "its frames could not be cut"}`);
  }

  return { file, id: clip.id, name: clip.name, visibility: clip.visibility };
};

const addEffect = async (client: Client, folder: string) => {
  const input = readEffectFolder(folder);
  consola.start(`Uploading ${folder}`);
  const { id, name, visibility } = await client.references.addEffect(input);

  return { file: folder, id, name, visibility };
};

const addModel = async (client: Client, folder: string) => {
  const { file, ...input } = readModelFolder(folder);
  const local = readExplicitLocalFile(file);

  if (!local) {
    throw new Error(`No file at ${file}.`);
  }

  consola.start(`Uploading ${folder}`);

  const { id, name, visibility } = await client.references.addModel({
    ...input,
    model_url: await uploadFile(client, local),
  });

  return { file: folder, id, name, visibility };
};

const addFolder = async (client: Client, folder: string) =>
  isModelFolder(folder) ? await addModel(client, folder) : await addEffect(client, folder);

const textOf = async (rawArgs: string[]) => {
  const input = referencesAddClipInput
    .omit({ video_url: true })
    .safeParse(await readMediaInput(addFields, rawArgs, refuseUpload));

  if (!input.success) {
    printIssues(input.error.issues);
    process.exit(USAGE_EXIT);
  }

  return input.data;
};

const addCommand = defineCommand({
  args: addArgs,
  meta: {
    description:
      "Add recordings, effects and 3D models to the references library (admins only). A recording's frames are cut and its text drafted on the server; an effect or a model is uploaded as its folder describes it. A new one is private: check and publish it under Manage at /references. An effect or a model the library already has is replaced at once, and stays public if it was.",
    name: "add",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, addArgs);
    const text = await textOf(rawArgs);
    const failed: string[] = [];

    try {
      const client = createClient();

      const added = await runInOrder(args._, async (file) => {
        try {
          return [
            isFolder(file) ? await addFolder(client, file) : await addClip(client, file, text),
          ];
        } catch (error) {
          failed.push(error instanceof Error ? error.message : String(error));

          return [];
        }
      });

      const stored = added.flat();

      if (!writeStructured({ added: stored, failed }, args)) {
        for (const { id, name, visibility } of stored) {
          consola.success(`${id}  ${name}${visibility === "public" ? " (live now)" : ""}`);
        }

        if (stored.some(({ visibility }) => visibility === "private")) {
          consola.info(
            "Check and publish the new ones at https://www.vibedgames.com/references?manage=true",
          );
        }
      }
    } catch (error) {
      consola.error(
        `Could not add them: ${error instanceof Error ? error.message : String(error)}`,
      );

      process.exit(1);
    }

    if (failed.length > 0) {
      for (const message of failed) {
        consola.error(message);
      }

      process.exit(1);
    }
  },
});

export const referencesCommand = defineCommand({
  meta: {
    description:
      "Search and open the references library: finished effects and 3D models to copy into a game, and clips of games to study.",
    name: "references",
  },
  subCommands: { add: addCommand, get: getCommand, search: searchCommand },
});
