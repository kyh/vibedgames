import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import { EFFECT_PICTURES } from "@repo/contract/references/references-schema";

/** Where the site serves the library's media: `{clip}/{cut}/{file}` or `{effect version}/{file}` under it. */
export const REFERENCE_MEDIA_PATH = "/references/media";

const CLIP_FILES: ReadonlySet<string> = new Set(Object.values(REFERENCE_CLIP_FILES));
const EFFECT_FILES: ReadonlySet<string> = new Set(Object.values(EFFECT_PICTURES));
const CLIP = /^clip-[0-9a-f]{12}\/[\w-]{8,80}\/(?<file>[\w.]+)$/u;
const EFFECT = /^effect-[0-9a-f]{12}\/(?<file>[\w.]+)$/u;

const PREFIX = "references";

/** The R2 folder every file of a clip or an effect version, or of one cut of a clip, is under. */
export const referencePrefix = (id: string, cutId?: string) =>
  cutId === undefined ? `${PREFIX}/${id}/` : `${PREFIX}/${id}/${cutId}/`;

/** The R2 key behind a media path, or null when the path names no picture or recording. */
export const referenceMediaKey = (path: string) => {
  const isMedia =
    CLIP_FILES.has(CLIP.exec(path)?.groups?.file ?? "") ||
    EFFECT_FILES.has(EFFECT.exec(path)?.groups?.file ?? "");

  return isMedia ? `${PREFIX}/${path}` : null;
};
