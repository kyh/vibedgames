import { MODEL_FILE, modelMeta } from "@repo/contract/references/references-schema";

import type { ORPCContext } from "../orpc.ts";
import { glbFacts } from "./glb-facts.ts";
import type { ReferenceArchive } from "./reference-archive.ts";
import { invalid, picturesOf, storeUpload } from "./reference-uploads.ts";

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
  archive: ReferenceArchive,
  createdBy: string,
) => {
  const { credit, notes, usage, ...about } = archive.readAbout(modelMeta);
  const file = archive.read(MODEL_FILE);

  return await storeUpload(
    context,
    { ...about, createdBy, details: { ...factsOf(file), credit, notes, usage }, kind: "model" },
    [
      ...picturesOf(archive.read),
      { body: file, contentType: "model/gltf-binary", name: MODEL_FILE },
    ],
  );
};
