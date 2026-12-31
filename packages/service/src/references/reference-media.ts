import { REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";
import {
  MODEL_FILE,
  REFERENCE_PICTURES,
  SCREENSHOT_FILES,
} from "@repo/contract/references/references-schema";

import type { ORPCContext } from "../orpc.ts";
import { storageOf } from "../storage/stored-files.ts";

/** Where the site serves the library's media: `{reference}/{bundle}/{file}` under it. */
export const REFERENCE_MEDIA_PATH = "/references/media";

const MEDIA_FILES: ReadonlySet<string> = new Set([
  ...Object.values(REFERENCE_PICTURES),
  ...Object.values(REFERENCE_CLIP_FILES),
  ...Object.values(SCREENSHOT_FILES),
  MODEL_FILE,
]);

const MEDIA = /^[a-z][a-z0-9-]{1,63}\/[\w-]{8,80}\/(?<file>[\w.]+)$/u;
const PREFIX = "references";

/** The R2 folder every file of a reference is under, or of one bundle of it. */
export const referencePrefix = (id: string, bundle?: string) =>
  bundle === undefined ? `${PREFIX}/${id}/` : `${PREFIX}/${id}/${bundle}/`;

/** Where anyone can open one picture, recording or model of a reference. */
export const referenceMediaUrl = (
  context: ORPCContext,
  { bundle, id }: { bundle: string; id: string },
  file: string,
) => new URL(`${REFERENCE_MEDIA_PATH}/${id}/${bundle}/${file}`, storageOf(context).siteUrl).href;

/** The R2 key behind a media path, or null when the path names none of its public files. */
export const referenceMediaKey = (path: string) =>
  MEDIA_FILES.has(MEDIA.exec(path)?.groups?.file ?? "") ? `${PREFIX}/${path}` : null;
