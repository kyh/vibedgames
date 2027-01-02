import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { contentTypeForPath } from "@repo/contract/games/content-types";

import { createClient } from "../apps/cli/src/lib/api.ts";

const USAGE = `Usage: node scripts/add-cover.ts <slug> <video>

  Uploads the cover video of a game the site features, straight to storage, and
  prints its address for that game's \`clip\` in
  packages/contract/src/games/featured-games.ts. The video is an MP4 or WebM:
  silent, 16:9, up to 10 MB. The game must be live.

  Signs in as \`vg\` does: an admin's \`vg login\`, or VG_TOKEN with an admin's API key.`;

const stop = (message: string) => {
  console.error(message);
  process.exitCode = 1;
};

const addCover = async (slug: string, file: string) => {
  const contentType = contentTypeForPath(file);

  if (contentType !== "video/mp4" && contentType !== "video/webm") {
    throw new Error(`${file} is not an MP4 or WebM video.`);
  }

  const body = readFileSync(file);

  const { cover_url: coverUrl, upload } = await createClient().games.cover({
    content_type: contentType,
    sha256: createHash("sha256").update(body).digest("hex"),
    size: body.byteLength,
    slug,
  });

  const response = await fetch(upload.url, { body, headers: upload.headers, method: "PUT" });

  if (!response.ok) {
    const said = await response.text();
    throw new Error(`the upload answered ${response.status}: ${said.slice(0, 300)}`);
  }

  console.error(`Uploaded to ${new URL(upload.url).host}`);
  console.log(coverUrl);
};

const [slug, file, ...rest] = process.argv.slice(2);

if (slug === undefined || file === undefined || rest.length > 0) {
  stop(USAGE);
} else {
  try {
    await addCover(slug, file);
  } catch (error) {
    stop(`Could not add the cover: ${error instanceof Error ? error.message : String(error)}`);
  }
}
