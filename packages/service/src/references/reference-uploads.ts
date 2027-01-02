import { MAX_PICTURE_BYTES, REFERENCE_PICTURES } from "@repo/contract/references/references-schema";
import { reference } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import type { ORPCContext } from "../orpc.ts";
import { readBytesBounded } from "../generate/provider-io.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { keyOfStoredUrl, openFile, storageOf } from "../storage/stored-files.ts";
import { referencePrefix } from "./reference-media.ts";
import { findReference } from "./reference-store.ts";
import { syncSearch } from "./search-entries.ts";

const JPEG_START = [0xff, 0xd8, 0xff];
const MP4_BRAND = [0x66, 0x74, 0x79, 0x70];
const MP4_BRAND_AT = 4;

/** Whether a file has these bytes at a place in it. */
export const holds = (bytes: Uint8Array, wanted: readonly number[], at = 0) =>
  wanted.every((value, i) => bytes[at + i] === value);

export const invalid = (message: string) => new ORPCError("BAD_REQUEST", { message });

/** Reads a file `generate.upload` took in; any other address is refused. */
export const readUpload = async (
  context: ORPCContext,
  url: string,
  { max, name }: { max: number; name: string },
) => {
  if (keyOfStoredUrl(context, url) === null) {
    throw invalid(`Upload ${name} first, and pass the \`file_url\` generate upload returned.`);
  }

  const response = await openFile(context, url);

  if (!response.ok) {
    throw invalid(`${name} could not be read (${response.status}).`);
  }

  return await readBytesBounded(response, max, name);
};

interface UploadedFile {
  body: string | Uint8Array;
  contentType: string;
  name: string;
}

/** The two pictures every upload has, once they are what they say they are. */
export const picturesOf = (read: (name: string) => Uint8Array) => {
  const video = read(REFERENCE_PICTURES.preview);
  const frames = read(REFERENCE_PICTURES.sheet);

  if (Math.max(video.byteLength, frames.byteLength) > MAX_PICTURE_BYTES) {
    throw invalid(
      `${REFERENCE_PICTURES.preview} and ${REFERENCE_PICTURES.sheet} may be ${MAX_PICTURE_BYTES} bytes each.`,
    );
  }

  if (!holds(frames, JPEG_START)) {
    throw invalid(`${REFERENCE_PICTURES.sheet} is not a JPEG.`);
  }

  if (!holds(video, MP4_BRAND, MP4_BRAND_AT)) {
    throw invalid(`${REFERENCE_PICTURES.preview} is not an MP4.`);
  }

  return [
    { body: video, contentType: "video/mp4", name: REFERENCE_PICTURES.preview },
    { body: frames, contentType: "image/jpeg", name: REFERENCE_PICTURES.sheet },
  ] satisfies UploadedFile[];
};

type Upload = Pick<
  typeof reference.$inferInsert,
  | "createdBy"
  | "description"
  | "details"
  | "engine"
  | "game"
  | "id"
  | "kind"
  | "name"
  | "prefabs"
  | "tags"
  | "take"
  | "timings"
>;

/**
 * Stores an upload as its reference: a new one is private, and one the library
 * has serves the new files and text at once, public or not. The files go up
 * first and the replaced ones go last, so the row never points at files that
 * are not there.
 */
export const storeUpload = async (
  context: ORPCContext,
  { id, ...upload }: Upload,
  files: readonly UploadedFile[],
) => {
  const r2 = storageOf(context);
  const bundle = crypto.randomUUID();
  const prefix = referencePrefix(id, bundle);
  const values = { ...upload, bundle };
  const existing = await context.db.query.reference.findFirst({ where: { id } });

  if (existing && existing.kind !== upload.kind) {
    throw invalid(`"${id}" is already the id of a reference ${existing.kind}.`);
  }

  const store = async () => {
    try {
      await Promise.all(
        files.map(async ({ body, contentType, name }) => {
          await r2.bucket.put(`${prefix}${name}`, body, { httpMetadata: { contentType } });
        }),
      );

      const [[replaced]] = await context.db.batch([
        context.db.select({ bundle: reference.bundle }).from(reference).where(eq(reference.id, id)),
        context.db
          .insert(reference)
          .values({ ...values, id, status: "ready" })
          .onConflictDoUpdate({ set: values, target: reference.id }),
      ]);

      return replaced?.bundle ?? null;
    } catch (error) {
      await deletePrefix({ prefix, r2 });
      throw error;
    }
  };

  const replaced = await store();

  if (replaced !== null) {
    await deletePrefix({ prefix: referencePrefix(id, replaced), r2 });
  }

  await syncSearch(context);

  return await findReference(context, id);
};
