import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { prefabFiles } from "@repo/contract/references/prefab-files";
import {
  MODEL_FILE,
  modelMeta,
  prefabMeta,
  REFERENCE_META,
  REFERENCE_PICTURES,
} from "@repo/contract/references/references-schema";
import { z } from "zod";

const pathIn = (folder: string, name: string) => {
  const file = path.join(folder, name);

  if (!existsSync(file)) {
    throw new Error(`${folder} has no ${name}.`);
  }

  return file;
};

const readAbout = <T extends { id: string }>(
  folder: string,
  name: string,
  schema: z.ZodType<T>,
) => {
  const about = schema.safeParse(JSON.parse(readFileSync(pathIn(folder, name), "utf-8")));

  if (!about.success) {
    throw new Error(`${path.join(folder, name)}:\n${z.prettifyError(about.error)}`);
  }

  if (about.data.id !== path.basename(path.resolve(folder))) {
    throw new Error(`${folder} holds "${about.data.id}": name the folder after its id.`);
  }

  return about.data;
};

/** Whether a path given to `node apps/cli/scripts/add-reference.ts` is a folder rather than a screenshot or a recording. */
export const isFolder = (given: string) => existsSync(given) && statSync(given).isDirectory();

const codeOf = (folder: string, library: string) => {
  const prefab = readAbout(folder, REFERENCE_META.prefab, prefabMeta);

  return prefabFiles(prefab, (name) => {
    const file = path.resolve(library, name);

    return file.startsWith(library + path.sep) && existsSync(file)
      ? readFileSync(file, "utf-8")
      : null;
  }).map((file) => file.path);
};

const modelFiles = (folder: string) => {
  readAbout(folder, REFERENCE_META.model, modelMeta);

  return [MODEL_FILE, REFERENCE_META.model];
};

/**
 * The files a prefab's or a model's upload holds, by their path beside its
 * folder: a prefab brings every shared file its code reaches. Throws with what
 * the folder lacks.
 */
export const referenceFiles = (folder: string) => {
  const library = path.dirname(path.resolve(folder));
  const isModel = existsSync(path.join(folder, REFERENCE_META.model));
  const code = isModel ? [] : codeOf(folder, library);
  const own = isModel ? modelFiles(folder) : [REFERENCE_META.prefab];

  const beside = [...own, ...Object.values(REFERENCE_PICTURES)].map((name) =>
    path.relative(library, path.resolve(pathIn(folder, name))),
  );

  return { files: [...beside, ...code], library };
};
