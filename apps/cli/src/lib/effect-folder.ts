import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { effectFiles } from "@repo/contract/references/effect-files";
import { EFFECT_PICTURES, effectMeta } from "@repo/contract/references/references-schema";
import { z } from "zod";

const ABOUT = "effect.json";

const readIn = (folder: string, name: string) => {
  const file = path.join(folder, name);

  if (!existsSync(file)) {
    throw new Error(`${folder} has no ${name}.`);
  }

  return readFileSync(file);
};

/** Whether a path given to `vg references add` is an effect's folder rather than a recording. */
export const isFolder = (given: string) => existsSync(given) && statSync(given).isDirectory();

/** Reads an effect's folder into what `references.addEffect` takes, with the shared files beside it. */
export const readEffectFolder = (folder: string) => {
  const root = path.resolve(folder);
  const about = effectMeta.safeParse(JSON.parse(readIn(folder, ABOUT).toString("utf-8")));

  if (!about.success) {
    throw new Error(`${path.join(folder, ABOUT)}:\n${z.prettifyError(about.error)}`);
  }

  if (about.data.id !== path.basename(root)) {
    throw new Error(`${folder} holds "${about.data.id}": name the folder after its id.`);
  }

  const library = path.dirname(root);

  const files = effectFiles(about.data, (name) => {
    const file = path.resolve(library, name);

    return file.startsWith(library + path.sep) && existsSync(file)
      ? readFileSync(file, "utf-8")
      : null;
  });

  return {
    effect: about.data,
    files,
    preview: readIn(folder, EFFECT_PICTURES.preview).toString("base64"),
    sheet: readIn(folder, EFFECT_PICTURES.sheet).toString("base64"),
  };
};
