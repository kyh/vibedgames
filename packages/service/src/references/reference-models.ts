import type { referencesAddModelInput } from "@repo/contract/references/references-schema";
import { MAX_MODEL_BYTES, MODEL_FILE } from "@repo/contract/references/references-schema";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { glbFacts } from "./glb-facts.ts";
import { invalid, picturesOf, readUpload, storeUpload } from "./reference-uploads.ts";

const factsOf = (file: Uint8Array) => {
  try {
    return { ...glbFacts(file), bytes: file.byteLength };
  } catch (error) {
    throw invalid(`${MODEL_FILE}: ${error instanceof Error ? error.message : "unreadable"}.`);
  }
};

/** Stores a model with its file; see `storeUpload` for what becomes of one already there. */
export const addModel = async (
  context: ORPCContext,
  input: z.infer<typeof referencesAddModelInput>,
  createdBy: string,
) => {
  const { credit, notes, usage, ...about } = input.model;
  const pictures = picturesOf(input);

  const file = await readUpload(context, input.model_url, {
    max: MAX_MODEL_BYTES,
    name: MODEL_FILE,
  });

  return await storeUpload(
    context,
    { ...about, createdBy, details: { ...factsOf(file), credit, notes, usage }, kind: "model" },
    [...pictures, { body: file, contentType: "model/gltf-binary", name: MODEL_FILE }],
  );
};
