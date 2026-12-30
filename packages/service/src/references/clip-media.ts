import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";

/** Where the site serves clip media: `{CLIP_MEDIA_PATH}/{clip}/{cut}/{file}`. */
export const CLIP_MEDIA_PATH = "/references/media";

const FILES: ReadonlySet<string> = new Set(Object.values(REFERENCE_CLIP_FILES));
const MEDIA = /^(?<clip>clip-[0-9a-f]{12})\/(?<cut>[\w-]{8,80})\/(?<file>[\w.]+)$/u;

const PREFIX = "references";

/** The R2 folder every file of a clip, or of one cut of it, is under. */
export const clipPrefix = (id: string, cutId?: string) =>
  cutId === undefined ? `${PREFIX}/${id}/` : `${PREFIX}/${id}/${cutId}/`;

/** The R2 key behind a media path, or null when the path names no clip file. */
export const clipMediaKey = (path: string) => {
  const parts = MEDIA.exec(path)?.groups;

  return parts !== undefined && FILES.has(parts.file ?? "") ? `${PREFIX}/${path}` : null;
};
