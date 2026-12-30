import type {
  ListedReference,
  ManagedReference,
  ReferenceDetail,
} from "@repo/contract/references/references-schema";
import type { reference } from "@repo/db/drizzle-schema";
import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import { EFFECT_PICTURES } from "@repo/contract/references/references-schema";

import type { ORPCContext } from "../orpc.ts";
import { siteUrl } from "./library-storage.ts";
import { REFERENCE_MEDIA_PATH } from "./reference-media.ts";

export type ReferenceRow = typeof reference.$inferSelect;

type ClipDetail = Omit<Extract<ReferenceDetail, { kind: "clip" }>, "guidance">;

type EffectDetail = Omit<Extract<ReferenceDetail, { kind: "effect" }>, "files" | "guidance">;

const effectDetail: (context: ORPCContext, row: ReferenceRow) => EffectDetail | null = (
  context,
  { description, details, engine, id, name, slug, tags, timings },
) => {
  if (details === null || engine === null || slug === null) {
    return null;
  }

  const at = (file: string) => siteUrl(context, `${REFERENCE_MEDIA_PATH}/${id}/${file}`);

  return {
    ...details,
    description,
    engine,
    id: slug,
    image_url: at(EFFECT_PICTURES.sheet),
    kind: "effect",
    name,
    tags,
    timings,
    video_url: at(EFFECT_PICTURES.preview),
  };
};

const clipDetail: (context: ORPCContext, row: ReferenceRow) => ClipDetail | null = (
  context,
  { cut, cutId, description, effects, game, id, name, tags, take, timings },
) => {
  if (cut === null || cutId === null) {
    return null;
  }

  const at = (file: string) => siteUrl(context, `${REFERENCE_MEDIA_PATH}/${id}/${cutId}/${file}`);

  return {
    description,
    duration_ms: cut.duration_ms,
    effects,
    fps: cut.fps,
    game: game === "" ? null : game,
    id,
    image_url: at(REFERENCE_CLIP_FILES.poster),
    kind: "clip",
    moment: { ...cut.moment, url: at(REFERENCE_CLIP_FILES.moment) },
    name,
    overview: { ...cut.overview, url: at(REFERENCE_CLIP_FILES.overview) },
    tags,
    take,
    timings,
    video_url: at(REFERENCE_CLIP_FILES.video),
  };
};

/** Everything a row says about its reference but an effect's code; null for a clip before its first cut. */
export const referenceDetail = (context: ORPCContext, row: ReferenceRow) =>
  row.kind === "effect" ? effectDetail(context, row) : clipDetail(context, row);

/** A reference as search and the gallery list it. */
export const listedReference: (
  detail: NonNullable<ReturnType<typeof referenceDetail>>,
) => ListedReference = (detail) => ({
  description: detail.description,
  engine: detail.kind === "effect" ? detail.engine : null,
  game: detail.kind === "clip" ? detail.game : null,
  id: detail.id,
  image_url: detail.image_url,
  kind: detail.kind,
  name: detail.name,
  tags: detail.tags,
  video_url: detail.video_url,
});

/** A reference as an admin sees it. */
export const managedReferenceView: (context: ORPCContext, row: ReferenceRow) => ManagedReference = (
  context,
  row,
) => ({
  created_at: row.createdAt,
  error: row.error,
  id: row.id,
  kind: row.kind,
  name: row.name,
  published_at: row.publishedAt,
  reference: referenceDetail(context, row),
  status: row.status,
  visibility: row.visibility,
});
