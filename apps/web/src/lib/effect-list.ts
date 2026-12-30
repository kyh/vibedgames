import { effectMeta } from "@repo/contract/references/references-schema";
import { z } from "zod";

const ROOT = "../../../../references/effects/";

const metas = import.meta.glob<unknown>("../../../../references/effects/*/effect.json", {
  eager: true,
  import: "default",
});

const sheetUrls = import.meta.glob<string>("../../../../references/effects/*/sheet.jpg", {
  eager: true,
  import: "default",
  query: "?url",
});

const videoUrls = import.meta.glob<string>("../../../../references/effects/*/preview.mp4", {
  eager: true,
  import: "default",
  query: "?url",
});

/** Every effect in `references/effects` with the site paths of its pictures, but not its code. */
export const effectList = Object.values(metas).map((raw) => {
  const meta = effectMeta.parse(raw);

  return {
    ...meta,
    imagePath: z.string().parse(sheetUrls[`${ROOT}${meta.id}/sheet.jpg`]),
    videoPath: z.string().parse(videoUrls[`${ROOT}${meta.id}/preview.mp4`]),
  };
});
