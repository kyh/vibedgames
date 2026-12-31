import type { referencesAddModelInput } from "@repo/contract/references/references-schema";
import { MAX_MODEL_BYTES, MODEL_FILE } from "@repo/contract/references/references-schema";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { readBytesBounded } from "../generate/provider-io.ts";
import { keyOfStoredUrl, openFile } from "../storage/stored-files.ts";
import { glbFacts } from "./glb-facts.ts";
import { invalid, picturesOf, storeUpload } from "./reference-uploads.ts";

const readModel = async (context: ORPCContext, url: string) => {
  if (keyOfStoredUrl(context, url) === null) {
    throw invalid("Upload the model first, and pass the `fileUrl` generate upload returned.");
  }

  const response = await openFile(context, url);

  if (!response.ok) {
    throw invalid(`${MODEL_FILE} could not be read (${response.status}).`);
  }

  return await readBytesBounded(response, MAX_MODEL_BYTES, MODEL_FILE);
};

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
  const file = await readModel(context, input.model_url);

  return await storeUpload(
    context,
    { ...about, createdBy, details: { ...factsOf(file), credit, notes, usage }, kind: "model" },
    [...pictures, { body: file, contentType: "model/gltf-binary", name: MODEL_FILE }],
  );
};
