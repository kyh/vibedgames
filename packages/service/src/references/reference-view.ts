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

type CaptureDetail = Extract<Detail, { kind: "capture" }>;

type PrefabDetail = Extract<Detail, { kind: "prefab" }>;

type ModelDetail = Extract<Detail, { kind: "model" }>;

const prefabDetail: (context: ORPCContext, row: ReferenceRow) => PrefabDetail | null = (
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
    kind: "prefab",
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

const captureDetail: (context: ORPCContext, row: ReferenceRow) => CaptureDetail | null = (
  context,
  { bundle, cut, description, details, game, id, name, prefabs, tags, take, timings },
) => {
  if (bundle === null) {
    return null;
  }

  const at = (file: string) => referenceMediaUrl(context, { bundle, id }, file);

  const { credit, screenshot } =
    details !== null && "screenshot" in details ? details : { credit: null, screenshot: null };

  const about = {
    credit,
    description,
    game: game === "" ? null : game,
    id,
    kind: "capture",
    name,
    prefabs,
    tags,
    take,
    timings,
  } as const;

  if (screenshot !== null) {
    return { ...about, image_url: at(screenshot), recording: null, video_url: null };
  }

  return cut === null
    ? null
    : {
        ...about,
        image_url: at(REFERENCE_CLIP_FILES.poster),
        recording: {
          duration_ms: cut.duration_ms,
          fps: cut.fps,
          moment: { ...cut.moment, url: at(REFERENCE_CLIP_FILES.moment) },
          overview: { ...cut.overview, url: at(REFERENCE_CLIP_FILES.overview) },
        },
        video_url: at(REFERENCE_CLIP_FILES.video),
      };
};

/** Everything a row says about its reference but a prefab's code; null for a recording before its first cut. */
export const referenceDetail = (context: ORPCContext, row: ReferenceRow) => {
  switch (row.kind) {
    case "prefab": {
      return prefabDetail(context, row);
    }

    case "model": {
      return modelDetail(context, row);
    }

    default: {
      return captureDetail(context, row);
    }
  }
};

/** A reference as search and the gallery list it. */
export const listedReference: (detail: Detail) => ListedReference = (detail) => ({
  credit: detail.credit,
  description: detail.description,
  engine: detail.kind === "prefab" ? detail.engine : null,
  game: detail.kind === "capture" ? detail.game : null,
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
