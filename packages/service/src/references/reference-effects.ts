import type { referencesAddEffectInput } from "@repo/contract/references/references-schema";
import { effectFiles } from "@repo/contract/references/effect-files";
import { EFFECT_PICTURES, effectReference } from "@repo/contract/references/references-schema";
import { reference } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { bucketOf } from "./library-storage.ts";
import { referencePrefix } from "./reference-media.ts";
import { findReference, removeReference } from "./reference-store.ts";
import type { ReferenceRow } from "./reference-view.ts";

const CODE = "files.json";

const effectCode = effectReference.shape.files;

/** The effect's code, as its upload stored it. */
export const readCode = async (context: ORPCContext, row: ReferenceRow) => {
  const object = await bucketOf(context).bucket.get(`${referencePrefix(row.id)}${CODE}`);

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

const newVersionId = () => `effect-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;

/**
 * Stores an upload as a private version of its effect, in place of any earlier
 * one nobody has published. Its files go up first, so a row never points at
 * files that are not there.
 */
export const addEffect = async (
  context: ORPCContext,
  input: z.infer<typeof referencesAddEffectInput>,
  createdBy: string,
) => {
  const { code, preview, sheet } = checked(input);
  const { description, engine, id: slug, name, tags, timings, ...details } = input.effect;
  const r2 = bucketOf(context);
  const id = newVersionId();
  const prefix = referencePrefix(id);

  const put = async (file: string, body: string | Uint8Array, contentType: string) =>
    await r2.bucket.put(`${prefix}${file}`, body, { httpMetadata: { contentType } });

  const unpublished = await context.db.query.reference.findMany({
    where: { publishedAt: { isNull: true }, slug },
  });

  try {
    await Promise.all([
      put(CODE, JSON.stringify(code), "application/json"),
      put(EFFECT_PICTURES.preview, preview, "video/mp4"),
      put(EFFECT_PICTURES.sheet, sheet, "image/jpeg"),
    ]);

    await context.db.insert(reference).values({
      createdBy,
      description,
      details,
      engine,
      id,
      kind: "effect",
      name,
      slug,
      status: "ready",
      tags,
      timings,
    });
  } catch (error) {
    await deletePrefix({ prefix, r2 });
    throw error;
  }

  await Promise.all(
    unpublished.map(async (earlier) => {
      await removeReference(context, earlier.id);
    }),
  );

  return await findReference(context, id);
};
