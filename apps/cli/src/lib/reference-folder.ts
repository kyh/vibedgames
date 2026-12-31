import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { prefabFiles } from "@repo/contract/references/prefab-files";
import {
  prefabMeta,
  MODEL_FILE,
  modelMeta,
  REFERENCE_PICTURES,
} from "@repo/contract/references/references-schema";
import { z } from "zod";

const PREFAB = "prefab.json";
const MODEL = "model.json";

const pathIn = (folder: string, name: string) => {
  const file = path.join(folder, name);

  if (!existsSync(file)) {
    throw new Error(`${folder} has no ${name}.`);
  }

  return file;
};

const readIn = (folder: string, name: string) => readFileSync(pathIn(folder, name));

const readAbout = <T extends { id: string }>(
  folder: string,
  name: string,
  schema: z.ZodType<T>,
) => {
  const about = schema.safeParse(JSON.parse(readIn(folder, name).toString("utf-8")));

  if (!about.success) {
    throw new Error(`${path.join(folder, name)}:\n${z.prettifyError(about.error)}`);
  }

  if (about.data.id !== path.basename(path.resolve(folder))) {
    throw new Error(`${folder} holds "${about.data.id}": name the folder after its id.`);
  }

  return about.data;
};

const readPictures = (folder: string) => ({
  preview: readIn(folder, REFERENCE_PICTURES.preview).toString("base64"),
  sheet: readIn(folder, REFERENCE_PICTURES.sheet).toString("base64"),
});

/** Whether a path given to `vg references add` is a folder rather than a recording. */
export const isFolder = (given: string) => existsSync(given) && statSync(given).isDirectory();

/** Whether a folder holds a model rather than a prefab. */
export const isModelFolder = (folder: string) => existsSync(path.join(folder, MODEL));

/** Reads a prefab's folder into what `references.addPrefab` takes, with the shared files beside it. */
export const readPrefabFolder = (folder: string) => {
  const prefab = readAbout(folder, PREFAB, prefabMeta);
  const library = path.dirname(path.resolve(folder));

  const files = prefabFiles(prefab, (name) => {
    const file = path.resolve(library, name);

    return file.startsWith(library + path.sep) && existsSync(file)
      ? readFileSync(file, "utf-8")
      : null;
  });

  return { prefab, files, ...readPictures(folder) };
};

/** Reads a model's folder into what `references.addModel` takes, but for the file, which is uploaded on its own. */
export const readModelFolder = (folder: string) => ({
  file: pathIn(folder, MODEL_FILE),
  model: readAbout(folder, MODEL, modelMeta),
  ...readPictures(folder),
});
