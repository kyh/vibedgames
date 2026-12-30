import type {
  ManagedEffect,
  referencesAddEffectInput,
} from "@repo/contract/references/references-schema";
import type { referenceEffect } from "@repo/db/drizzle-schema";
import { effectFiles } from "@repo/contract/references/effect-files";
import {
  EFFECT_PICTURES,
  effectMeta,
  effectReference,
} from "@repo/contract/references/references-schema";
import { referenceEffect as effects } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { and, eq, ne } from "drizzle-orm";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { bucketOf, siteUrl } from "./library-storage.ts";
import { REFERENCE_MEDIA_PATH, referencePrefix } from "./reference-media.ts";

type EffectRow = typeof referenceEffect.$inferSelect;

const CODE = "files.json";

const effectCode = effectReference.shape.files;

/** An effect as search and the admin page list it: everything but its code. */
export const effectDetail: (context: ORPCContext, row: EffectRow) => ManagedEffect["effect"] = (
  context,
  row,
) => {
  const at = (file: string) => siteUrl(context, `${REFERENCE_MEDIA_PATH}/${row.id}/${file}`);

  return {
    ...effectMeta.parse(row.meta),
    image_url: at(EFFECT_PICTURES.sheet),
    type: "effect",
    video_url: at(EFFECT_PICTURES.preview),
  };
};

export const managedEffectOf: (context: ORPCContext, row: EffectRow) => ManagedEffect = (
  context,
  row,
) => ({
  created_at: row.createdAt,
  effect: effectDetail(context, row),
  id: row.id,
  state: row.state,
});

/** The effect's code, as its upload stored it. */
export const readCode = async (context: ORPCContext, row: EffectRow) => {
  const object = await bucketOf(context).bucket.get(`${referencePrefix(row.id)}${CODE}`);

  if (!object) {
    throw new ORPCError("NOT_FOUND", { message: `The code of "${row.slug}" is missing.` });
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

const findVersion = async (context: ORPCContext, id: string) => {
  const row = await context.db.query.referenceEffect.findFirst({ where: { id } });

  if (!row) {
    throw new ORPCError("NOT_FOUND", { message: `No effect version "${id}".` });
  }

  return row;
};

export const removeEffect = async (context: ORPCContext, id: string) => {
  const row = await findVersion(context, id);

  await deletePrefix({ prefix: referencePrefix(row.id), r2: bucketOf(context) });
  await context.db.delete(effects).where(eq(effects.id, row.id));
};

/** Stores an upload as the effect's draft, in place of any earlier draft. */
export const addEffect = async (
  context: ORPCContext,
  input: z.infer<typeof referencesAddEffectInput>,
  createdBy: string,
) => {
  const { code, preview, sheet } = checked(input);
  const { bucket } = bucketOf(context);
  const id = newVersionId();
  const at = (file: string) => `${referencePrefix(id)}${file}`;

  await Promise.all([
    bucket.put(at(CODE), JSON.stringify(code), {
      httpMetadata: { contentType: "application/json" },
    }),
    bucket.put(at(EFFECT_PICTURES.preview), preview, {
      httpMetadata: { contentType: "video/mp4" },
    }),
    bucket.put(at(EFFECT_PICTURES.sheet), sheet, { httpMetadata: { contentType: "image/jpeg" } }),
  ]);

  const slug = input.effect.id;

  const earlier = await context.db.query.referenceEffect.findMany({
    where: { slug, state: "draft" },
  });

  await context.db
    .insert(effects)
    .values({ createdBy, id, meta: input.effect, slug, state: "draft" });

  await Promise.all(
    earlier.map(async (draft) => {
      await removeEffect(context, draft.id);
    }),
  );

  return await findVersion(context, id);
};

/** Makes one version the live one and keeps the version it replaces as `old`, or hides it. */
export const publishEffect = async (context: ORPCContext, id: string, published: boolean) => {
  const row = await findVersion(context, id);

  if (published) {
    await context.db.batch([
      context.db
        .update(effects)
        .set({ state: "old" })
        .where(and(eq(effects.slug, row.slug), eq(effects.state, "live"), ne(effects.id, id))),
      context.db.update(effects).set({ state: "live" }).where(eq(effects.id, id)),
    ]);
  } else if (row.state === "live") {
    await context.db.update(effects).set({ state: "old" }).where(eq(effects.id, id));
  }

  return await findVersion(context, id);
};
