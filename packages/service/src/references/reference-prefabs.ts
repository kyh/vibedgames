import { prefabFiles } from "@repo/contract/references/prefab-files";
import { prefabCode, prefabMeta } from "@repo/contract/references/references-schema";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { storageOf } from "../storage/stored-files.ts";
import type { ReferenceArchive } from "./reference-archive.ts";
import { referencePrefix } from "./reference-media.ts";
import { invalid, picturesOf, storeUpload } from "./reference-uploads.ts";
import type { ReferenceRow } from "./reference-view.ts";

const CODE = "files.json";

/** The prefab's code, as its upload stored it. */
export const readCode = async (context: ORPCContext, row: ReferenceRow) => {
  const { bucket } = storageOf(context);
  const object = await bucket.get(`${referencePrefix(row.id, row.bundle ?? "")}${CODE}`);

  if (!object) {
    throw new ORPCError("NOT_FOUND", { message: `The code of "${row.name}" is missing.` });
  }

  return prefabCode.parse(JSON.parse(new TextDecoder().decode(await object.arrayBuffer())));
};

const codeOf = (prefab: z.infer<typeof prefabMeta>, { readText }: ReferenceArchive) => {
  const read = () => {
    try {
      return prefabFiles(prefab, readText);
    } catch (error) {
      throw invalid(error instanceof Error ? error.message : "Its code is incomplete.");
    }
  };

  const code = prefabCode.safeParse(read());

  if (!code.success) {
    throw invalid(`Its code: ${z.prettifyError(code.error)}`);
  }

  return code.data;
};

/** Stores a prefab with its code; see `storeUpload` for what becomes of one already there. */
export const addPrefab = async (
  context: ORPCContext,
  archive: ReferenceArchive,
  createdBy: string,
) => {
  const prefab = archive.readAbout(prefabMeta);
  const { description, engine, id, name, tags, timings, ...details } = prefab;

  return await storeUpload(
    context,
    { createdBy, description, details, engine, id, kind: "prefab", name, tags, timings },
    [
      ...picturesOf(archive.read),
      {
        body: JSON.stringify(codeOf(prefab, archive)),
        contentType: "application/json",
        name: CODE,
      },
    ],
  );
};
