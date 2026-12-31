import path from "node:path";

import type { RouterOutputs } from "@repo/contract";
import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import {
  REFERENCE_PICTURES,
  referencesGetInput,
  referencesSearchInput,
} from "@repo/contract/references/references-schema";
import { defineCommand } from "citty";
import { consola } from "consola";

import { createPublicClient } from "../lib/api.ts";
import { copyFiles } from "../lib/copy-files.ts";
import { mediaFlagArgs, readMediaInput } from "../lib/media-flags.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { download } from "../lib/recipe-job.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

type Reference = RouterOutputs["references"]["get"];

type Prefab = Extract<Reference, { kind: "prefab" }>;

type Model = Extract<Reference, { kind: "model" }>;

type Capture = Extract<Reference, { kind: "capture" }>;

const PREFABS_FOLDER = "src/prefabs";
const MODELS_FOLDER = "public/models";
const PICTURES_FOLDER = "art/references";
const USAGE_EXIT = 2;

const printIssues = (issues: readonly { message: string; path: readonly PropertyKey[] }[]) => {
  for (const { message, path: at } of issues) {
    consola.error(`--${at.map(String).join(".")}: ${message}`);
  }
};

const refuseUpload = () => {
  throw new Error("A search takes no files.");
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

export const referencesCommand = defineCommand({
  meta: {
    description:
      "Search and open the references library: prefabs (ready-made code) and 3D models to copy into a game, and captures of games to study.",
    name: "references",
  },
  subCommands: { get: getCommand, search: searchCommand },
});
