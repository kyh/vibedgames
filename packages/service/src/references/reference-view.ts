import type {
  ListedReference,
  ManagedReference,
} from "@repo/contract/references/references-schema";
import type { reference } from "@repo/db/drizzle-schema";
import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import { MODEL_FILE, REFERENCE_PICTURES } from "@repo/contract/references/references-schema";

import type { ORPCContext } from "../orpc.ts";
import { referenceMediaUrl } from "./reference-media.ts";

export type ReferenceRow = typeof reference.$inferSelect;

type Detail = NonNullable<ManagedReference["reference"]>;

type ClipDetail = Extract<Detail, { kind: "clip" }>;

type EffectDetail = Extract<Detail, { kind: "effect" }>;

type ModelDetail = Extract<Detail, { kind: "model" }>;

const effectDetail: (context: ORPCContext, row: ReferenceRow) => EffectDetail | null = (
  context,
  { bundle, description, details, engine, id, name, tags, timings },
) => {
  if (bundle === null || details === null || !("controls" in details) || engine === null) {
    return null;
  }

  const at = (file: string) => referenceMediaUrl(context, { bundle, id }, file);

  return {
    ...details,
    description,
    engine,
    id,
    image_url: at(REFERENCE_PICTURES.sheet),
    kind: "effect",
    name,
    tags,
    timings,
    video_url: at(REFERENCE_PICTURES.preview),
  };
};

const modelDetail: (context: ORPCContext, row: ReferenceRow) => ModelDetail | null = (
  context,
  { bundle, description, details, id, name, tags, timings },
) => {
  if (bundle === null || details === null || !("animations" in details)) {
    return null;
  }

  const at = (file: string) => referenceMediaUrl(context, { bundle, id }, file);

  return {
    ...details,
    description,
    id,
    image_url: at(REFERENCE_PICTURES.sheet),
    kind: "model",
    model_url: at(MODEL_FILE),
    name,
    tags,
    timings,
    video_url: at(REFERENCE_PICTURES.preview),
  };
};

const clipDetail: (context: ORPCContext, row: ReferenceRow) => ClipDetail | null = (
  context,
  { bundle, cut, description, effects, game, id, name, tags, take, timings },
) => {
  if (bundle === null || cut === null) {
    return null;
  }

  const at = (file: string) => referenceMediaUrl(context, { bundle, id }, file);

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
export const referenceDetail = (context: ORPCContext, row: ReferenceRow) => {
  switch (row.kind) {
    case "effect": {
      return effectDetail(context, row);
    }

    case "model": {
      return modelDetail(context, row);
    }

    default: {
      return clipDetail(context, row);
    }
  }
};

/** A reference as search and the gallery list it. */
export const listedReference: (detail: Detail) => ListedReference = (detail) => ({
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
  reference: referenceDetail(context, row),
  status: row.status,
  visibility: row.visibility,
});
