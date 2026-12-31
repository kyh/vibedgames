import { isMediaUrl } from "@repo/contract/generate/media-hosts";
import { ORPCError } from "@orpc/server";

import type { ORPCContext } from "../orpc.ts";

type StorageContext = Pick<ORPCContext, "r2">;

const FILE_PATH = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/\w[\w.-]*$/u;
const SITE_PATH = "/files/";

/** The R2 key behind a `/files/{path}` path, or null when no file can be there. */
export const storedFileKey = (path: string) => (FILE_PATH.test(path) ? `files/${path}` : null);

/** The deployment's file storage; throws where none is configured. */
export const storageOf = ({ r2 }: StorageContext) => {
  if (!r2) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "File storage is not configured on the server.",
    });
  }

  return r2;
};

/** The R2 key of a file this deployment stores, or null for any other URL. */
export const keyOfStoredUrl = ({ r2 }: StorageContext, url: string) => {
  if (!r2 || !URL.canParse(url)) {
    return null;
  }

  const { origin, pathname } = new URL(url);

  return origin === new URL(r2.siteUrl).origin && pathname.startsWith(SITE_PATH)
    ? storedFileKey(pathname.slice(SITE_PATH.length))
    : null;
};

const safeName = (fileName: string) =>
  fileName
    .replaceAll(/[^\w.-]/gu, "_")
    .slice(-128)
    .replace(/^[.-]+/u, "") || "file";

/** A place for one new file: its R2 key, and the public, unguessable URL that serves it. */
export const newStoredFile = (context: StorageContext, fileName: string) => {
  const path = `${crypto.randomUUID()}/${safeName(fileName)}`;

  return {
    key: `files/${path}`,
    url: new URL(`${SITE_PATH}${path}`, storageOf(context).siteUrl).href,
  };
};

/** Stores bytes the server made (a processed asset) and returns the URL the next step reads them at. */
export const storeFile = async (
  context: StorageContext,
  file: { bytes: Uint8Array<ArrayBuffer>; contentType: string; fileName: string },
) => {
  const { key, url } = newStoredFile(context, file.fileName);

  await storageOf(context).bucket.put(key, file.bytes, {
    httpMetadata: { contentType: file.contentType },
  });

  return url;
};

/** Whether a step may read this URL: a file stored here, or one a model wrote on a media host. */
export const isReadableUrl = (context: StorageContext, url: string) =>
  isMediaUrl(url) || keyOfStoredUrl(context, url) !== null;

/**
 * Opens a readable URL. A file stored here comes straight from R2: a Worker's
 * `fetch` of its own zone skips the Worker and goes to an origin we don't have.
 */
export const openFile = async (context: StorageContext, url: string) => {
  const key = keyOfStoredUrl(context, url);

  if (key === null) {
    return await fetch(url);
  }

  const object = await storageOf(context).bucket.get(key);

  return object === null
    ? new Response(null, { status: 404 })
    : new Response(object.body, { headers: { "content-length": String(object.size) } });
};
