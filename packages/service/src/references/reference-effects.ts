import type { referencesAddEffectInput } from "@repo/contract/references/references-schema";
import { effectFiles } from "@repo/contract/references/effect-files";
import { EFFECT_PICTURES, effectReference } from "@repo/contract/references/references-schema";
import { reference } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { bucketOf } from "./library-storage.ts";
import { referencePrefix } from "./reference-media.ts";
import { findReference } from "./reference-store.ts";
import type { ReferenceRow } from "./reference-view.ts";
import { syncSearch } from "./search-entries.ts";

const CODE = "files.json";

const effectCode = effectReference.shape.files;

/** The effect's code, as its upload stored it. */
export const readCode = async (context: ORPCContext, row: ReferenceRow) => {
  const { bucket } = bucketOf(context);
  const object = await bucket.get(`${referencePrefix(row.id, row.bundle ?? "")}${CODE}`);

  if (!object) {
    throw new ORPCError("NOT_FOUND", { message: `The code of "${row.name}" is missing.` });
  }

  return effectCode.parse(JSON.parse(new TextDecoder().decode(await object.arrayBuffer())));
};

const bytesOf = (base64: string) =>
  Uint8Array.from(atob(base64), (character) => character.codePointAt(0) ?? 0);

const JPEG_START = [0xff, 0xd8, 0xff];
const MP4_BRAND = [0x66, 0x74, 0x79, 0x70];
const MP4_BRAND_AT = 4;

const holds = (bytes: Uint8Array, wanted: readonly number[], at = 0) =>
  wanted.every((value, i) => bytes[at + i] === value);

const invalid = (message: string) => new ORPCError("BAD_REQUEST", { message });

const checked = ({ effect, files, preview, sheet }: z.infer<typeof referencesAddEffectInput>) => {
  const pictures = { preview: bytesOf(preview), sheet: bytesOf(sheet) };

  if (!holds(pictures.sheet, JPEG_START)) {
    throw invalid(`${EFFECT_PICTURES.sheet} is not a JPEG.`);
  }

  if (!holds(pictures.preview, MP4_BRAND, MP4_BRAND_AT)) {
    throw invalid(`${EFFECT_PICTURES.preview} is not an MP4.`);
  }

  const given = new Map(files.map(({ content, path }) => [path, content]));

  try {
    return { ...pictures, code: effectFiles(effect, (path) => given.get(path) ?? null) };
  } catch (error) {
    throw invalid(error instanceof Error ? error.message : "Its code is incomplete.");
  }
};

const newBundleId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 12);

/**
 * Stores an upload as its effect: a new one is private, and one the library
 * has serves the new files and text at once, public or not. The files go up
 * first and the replaced ones go last, so the row never points at files that
 * are not there.
 */
export const addEffect = async (
  context: ORPCContext,
  input: z.infer<typeof referencesAddEffectInput>,
  createdBy: string,
) => {
  const { code, preview, sheet } = checked(input);
  const { description, engine, id, name, tags, timings, ...details } = input.effect;
  const r2 = bucketOf(context);
  const bundle = newBundleId();
  const prefix = referencePrefix(id, bundle);
  const values = { bundle, createdBy, description, details, engine, name, tags, timings };

  const put = async (file: string, body: string | Uint8Array, contentType: string) =>
    await r2.bucket.put(`${prefix}${file}`, body, { httpMetadata: { contentType } });

  const store = async () => {
    try {
      await Promise.all([
        put(CODE, JSON.stringify(code), "application/json"),
        put(EFFECT_PICTURES.preview, preview, "video/mp4"),
        put(EFFECT_PICTURES.sheet, sheet, "image/jpeg"),
      ]);

      const [[replaced]] = await context.db.batch([
        context.db.select({ bundle: reference.bundle }).from(reference).where(eq(reference.id, id)),
        context.db
          .insert(reference)
          .values({ ...values, id, kind: "effect", status: "ready" })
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
