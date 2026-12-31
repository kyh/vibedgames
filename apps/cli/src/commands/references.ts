import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import type { RouterOutputs } from "@repo/contract";
import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import {
  REFERENCE_PICTURES,
  captureDetails,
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
  readPrefabFolder,
  readModelFolder,
} from "../lib/reference-folder.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

type Reference = RouterOutputs["references"]["get"];

type Prefab = Extract<Reference, { kind: "prefab" }>;

type Model = Extract<Reference, { kind: "model" }>;

type Capture = Extract<Reference, { kind: "capture" }>;

const PREFABS_FOLDER = "src/prefabs";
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
  throw new Error("Give screenshots and recordings as files, not as a flag.");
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
      "Search the references library: prefabs (ready-made code, such as effects) and 3D models to copy into a game, and captures (screenshots and recordings) of games to study (no login needed). Same as the references_search MCP tool.",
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

const savePrefab = async (prefab: Prefab, out = PREFABS_FOLDER) => {
  const { files, ...about } = prefab;
  const copied = copyFiles(files, out);
  const pictures = path.join(PICTURES_FOLDER, prefab.id);
  const sheet = await download(prefab.image_url, path.join(pictures, REFERENCE_PICTURES.sheet));

  return { ...about, files: files.map((file) => file.path), ...copied, pictures: [sheet] };
};

const saveModel = async (model: Model, out = MODELS_FOLDER) => {
  const [file, sheet] = await Promise.all([
    download(model.model_url, path.join(out, `${model.id}.glb`)),
    download(model.image_url, path.join(PICTURES_FOLDER, model.id, REFERENCE_PICTURES.sheet)),
  ]);

  return { ...model, file, pictures: [sheet] };
};

const saveCapture = async (capture: Capture, out = PICTURES_FOLDER) => {
  const { recording, video_url: video } = capture;

  const wanted =
    recording === null || video === null
      ? [capture.image_url]
      : [recording.moment.url, recording.overview.url, video];

  const pictures = await Promise.all(
    wanted.map(
      async (url) =>
        await download(url, path.join(out, capture.id, path.posix.basename(new URL(url).pathname))),
    ),
  );

  return { ...capture, pictures };
};

const printTimings = (timings: Reference["timings"]) => {
  for (const { at_ms: at, what } of timings) {
    consola.log(`  ${at} ms  ${what}`);
  }
};

const printPrefab = (prefab: Awaited<ReturnType<typeof savePrefab>>) => {
  consola.log(`${prefab.name}: ${prefab.description}\n`);
  consola.log(`${prefab.usage}\n`);

  for (const { default: value, name, what } of prefab.controls) {
    consola.log(`  ${name} = ${value}  ${what}`);
  }

  consola.log("");
  printTimings(prefab.timings);
  consola.log(["", ...prefab.notes.map((note) => `- ${note}`), ""].join("\n"));

  if (prefab.kept.length > 0) {
    consola.warn(`Already there and different, so left alone: ${prefab.kept.join(", ")}`);
  }

  consola.success(
    `Wrote ${prefab.written.length === 0 ? "nothing new" : prefab.written.join(", ")}. Look at ${prefab.pictures.join(", ")} first.`,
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

const printCapture = (capture: Awaited<ReturnType<typeof saveCapture>>) => {
  const from = capture.game === null ? "" : ` (${capture.game})`;
  consola.log(`${capture.name}${from}: ${capture.description}\n`);
  printTimings(capture.timings);
  consola.log(["", ...capture.take.map((point) => `- ${point}`), ""].join("\n"));

  if (capture.prefabs.length > 0) {
    consola.info(`Prefabs that do this: ${capture.prefabs.map(({ id }) => id).join(", ")}`);
  }

  const saved = `Saved ${capture.pictures.join(", ")}.`;

  consola.success(
    capture.recording === null
      ? saved
      : `${saved} Read the timing off ${REFERENCE_CLIP_FILES.moment}.`,
  );
};

const getArgs = {
  id: {
    description: "The reference's id, as `vg references search` lists it.",
    required: true,
    type: "positional",
  },
  out: {
    description: `Folder to write to. Default ${PREFABS_FOLDER} for a prefab's code, ${MODELS_FOLDER} for a model and ${PICTURES_FOLDER} for a capture; the frame sheet of a prefab or a model always goes to ${PICTURES_FOLDER}.`,
    type: "string",
  },
  ...outputArgs,
} as const;

const getCommand = defineCommand({
  args: getArgs,
  meta: {
    description:
      "Open a reference: write a prefab's code or a model's file into the game, or save a capture's screenshot, or its frames and video (no login needed). Same as the references_get MCP tool.",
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

      if (reference.kind === "prefab") {
        const saved = await savePrefab(reference, args.out);

        if (!writeStructured(saved, args)) {
          printPrefab(saved);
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

      const saved = await saveCapture(reference, args.out);

      if (!writeStructured(saved, args)) {
        printCapture(saved);
      }
    } catch (error) {
      consola.error(
        `Could not open "${args.id}": ${error instanceof Error ? error.message : String(error)}`,
      );

      process.exit(1);
    }
  },
});

const IMAGE = /\.(?:jpe?g|png|webp)$/iu;

const addArgs = {
  files: {
    description:
      "Screenshots (PNG, JPEG or WebP, at most 5 MB), recordings, one moment each (60 fps, at most 60 seconds, under 100 MB, with the HUD on), or folders named after their id, each with sheet.jpg, preview.mp4 and either a prefab (code: `<id>.ts` and prefab.json) or a 3D model (model.glb and model.json). The flags below describe screenshots and recordings.",
    required: true,
    type: "positional",
  },
  ...mediaFlagArgs(captureDetails.shape),
  ...outputArgs,
} as const;

type Client = ReturnType<typeof createClient>;

const addCapture = async (
  client: Client,
  file: string,
  text: Awaited<ReturnType<typeof textOf>>,
) => {
  const local = readExplicitLocalFile(file);

  if (!local) {
    throw new Error(`No file at ${file}.`);
  }

  consola.start(`Uploading ${file}`);

  const url = await uploadFile(client, local);

  let capture = await client.references.addCapture({
    ...text,
    ...(IMAGE.test(file) ? { image_url: url } : { video_url: url }),
  });

  if (capture.status === "processing") {
    consola.start(`Cutting frames for ${capture.id}`);
  }

  await repeatWhile(async () => {
    if (capture.status !== "processing") {
      return false;
    }

    capture = await client.references.process({ id: capture.id, wait_seconds: 20 });

    if (capture.status === "processing") {
      await sleep(POLL_MS);
    }

    return true;
  });

  if (capture.status === "failed") {
    throw new Error(`${file} (${capture.id}): ${capture.error ?? "its frames could not be cut"}`);
  }

  return { file, id: capture.id, name: capture.name, visibility: capture.visibility };
};

const addPrefab = async (client: Client, folder: string) => {
  const input = readPrefabFolder(folder);
  consola.start(`Uploading ${folder}`);
  const { id, name, visibility } = await client.references.addPrefab(input);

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
  isModelFolder(folder) ? await addModel(client, folder) : await addPrefab(client, folder);

const textOf = async (rawArgs: string[]) => {
  const input = captureDetails.safeParse(
    await readMediaInput(captureDetails.shape, rawArgs, refuseUpload),
  );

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
      "Add screenshots, recordings, prefabs and 3D models to the references library (admins only). A capture's text is drafted on the server, and a recording's frames are cut there; a prefab or a model is uploaded as its folder describes it. A new one is private: check and publish it under Manage at /references. A prefab or a model the library already has is replaced at once, and stays public if it was.",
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
            isFolder(file) ? await addFolder(client, file) : await addCapture(client, file, text),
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
      "Search and open the references library: prefabs (ready-made code) and 3D models to copy into a game, and captures of games to study.",
    name: "references",
  },
  subCommands: { add: addCommand, get: getCommand, search: searchCommand },
});
