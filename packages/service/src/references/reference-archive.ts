import { parseJson } from "@repo/contract/json";
import {
  MAX_ARCHIVE_BYTES,
  MAX_MODEL_BYTES,
  MODEL_FILE,
  REFERENCE_META,
  REFERENCE_PICTURES,
} from "@repo/contract/references/references-schema";
import { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { forEachBundleFile } from "../games/bundle-extract.ts";
import { keyOfStoredUrl, openFile } from "../storage/stored-files.ts";
import { invalid } from "./reference-uploads.ts";

const LAYOUT =
  "Pack one folder, named after its id and holding prefab.json or model.json, with the shared code beside it: `tar -czf ring.tgz ring warm.ts`.";

const KNOWN: ReadonlySet<string> = new Set([
  ...Object.values(REFERENCE_META),
  ...Object.values(REFERENCE_PICTURES),
  MODEL_FILE,
]);

const isKept = (path: string) => path.endsWith(".ts") || KNOWN.has(path.split("/").at(-1) ?? "");

const unpack = async (context: ORPCContext, url: string) => {
  if (keyOfStoredUrl(context, url) === null) {
    throw invalid("Upload the archive first, and pass the `file_url` generate upload returned.");
  }

  const { body, ok, status } = await openFile(context, url);

  if (!ok || body === null) {
    throw invalid(`The archive could not be read (${status}).`);
  }

  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  let size = 0;

  await forEachBundleFile(body, { maxFileBytes: MAX_MODEL_BYTES }, async ({ bytes, path }) => {
    if (isKept(path)) {
      size += bytes.byteLength;

      if (size > MAX_ARCHIVE_BYTES) {
        throw invalid(`The archive unpacks to over ${MAX_ARCHIVE_BYTES} bytes.`);
      }

      files.set(path, bytes);
    }

    await Promise.resolve();
  });

  return files;
};

const folderIn = (files: ReadonlyMap<string, Uint8Array>) => {
  const found = [...files.keys()].flatMap((path) => {
    const [folder = "", name, ...deeper] = path.split("/");
    const isMeta = name === REFERENCE_META.model || name === REFERENCE_META.prefab;

    return isMeta && deeper.length === 0 ? [{ folder, meta: name }] : [];
  });

  const [only, another] = found;

  if (only === undefined || another !== undefined) {
    throw invalid(`The archive holds ${found.length} references. ${LAYOUT}`);
  }

  return only;
};

/**
 * The folder of one prefab or model, as its archive holds it: `read` gives a file of the folder,
 * `readAbout` its JSON, and `readText` a file beside it, or null when there is none.
 */
export const openArchive = async (context: ORPCContext, url: string) => {
  const files = await unpack(context, url);
  const { folder, meta } = folderIn(files);

  const read = (name: string) => {
    const file = files.get(`${folder}/${name}`);

    if (file === undefined) {
      throw invalid(`${folder} has no ${name}.`);
    }

    return file;
  };

  const readJson = () => {
    try {
      return parseJson(new TextDecoder().decode(read(meta)));
    } catch {
      throw invalid(`${folder}/${meta} is not valid JSON.`);
    }
  };

  return {
    meta,
    read,
    readAbout: <T extends { id: string }>(schema: z.ZodType<T>) => {
      const about = schema.safeParse(readJson());

      if (!about.success) {
        throw invalid(`${folder}/${meta}: ${z.prettifyError(about.error)}`);
      }

      if (about.data.id !== folder) {
        throw invalid(`${folder} holds "${about.data.id}": name the folder after its id.`);
      }

      return about.data;
    },
    readText: (path: string) => {
      const file = files.get(path);

      return file === undefined ? null : new TextDecoder().decode(file);
    },
  };
};

export type ReferenceArchive = Awaited<ReturnType<typeof openArchive>>;
