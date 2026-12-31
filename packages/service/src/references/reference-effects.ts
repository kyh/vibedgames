import type { referencesAddEffectInput } from "@repo/contract/references/references-schema";
import { effectFiles } from "@repo/contract/references/effect-files";
import { effectReference } from "@repo/contract/references/references-schema";
import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { storageOf } from "../storage/stored-files.ts";
import { referencePrefix } from "./reference-media.ts";
import { invalid, picturesOf, storeUpload } from "./reference-uploads.ts";
import type { ReferenceRow } from "./reference-view.ts";

const CODE = "files.json";

const effectCode = effectReference.shape.files;

/** The effect's code, as its upload stored it. */
export const readCode = async (context: ORPCContext, row: ReferenceRow) => {
  const { bucket } = storageOf(context);
  const object = await bucket.get(`${referencePrefix(row.id, row.bundle ?? "")}${CODE}`);

  if (!object) {
    throw new ORPCError("NOT_FOUND", { message: `The code of "${row.name}" is missing.` });
  }

  return effectCode.parse(JSON.parse(new TextDecoder().decode(await object.arrayBuffer())));
};

const codeOf = ({ effect, files }: z.infer<typeof referencesAddEffectInput>) => {
  const given = new Map(files.map(({ content, path }) => [path, content]));

  try {
    return effectFiles(effect, (path) => given.get(path) ?? null);
  } catch (error) {
    throw invalid(error instanceof Error ? error.message : "Its code is incomplete.");
  }
};

/** Stores an effect with its code; see `storeUpload` for what becomes of one already there. */
export const addEffect = async (
  context: ORPCContext,
  input: z.infer<typeof referencesAddEffectInput>,
  createdBy: string,
) => {
  const { description, engine, id, name, tags, timings, ...details } = input.effect;

  return await storeUpload(
    context,
    { createdBy, description, details, engine, id, kind: "effect", name, tags, timings },
    [
      ...picturesOf(input),
      { body: JSON.stringify(codeOf(input)), contentType: "application/json", name: CODE },
    ],
  );
};
