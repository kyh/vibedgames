import { openAsBlob, statSync } from "node:fs";

import { MAX_UPLOAD_BODY } from "@repo/contract/games/games-schema";

import type { createClient } from "./api.ts";
import type { LocalFile } from "./media-args.ts";

type Client = ReturnType<typeof createClient>;

const mb = (bytes: number) => Math.ceil(bytes / (1024 * 1024));

/**
 * Upload one local file as a model input, through the signed URL on the API's
 * own host that `generate.upload` answers with. The returned file URL can be
 * reused across runs without re-uploading, for the 14 days the file is kept.
 */
export const uploadFile: (client: Client, file: LocalFile) => Promise<string> = async (
  client,
  file,
) => {
  const { size } = statSync(file.path);

  if (size > MAX_UPLOAD_BODY) {
    throw new Error(
      `${file.filename} is ${mb(size)} MB, over the ${mb(MAX_UPLOAD_BODY)} MB a local file can be uploaded; pass a URL generate returned instead, or, for a \`vg asset\` recipe, install its tool and run it locally.`,
    );
  }

  const slot = await client.generate.upload({
    content_type: file.contentType,
    file_name: file.filename,
  });

  const body = await openAsBlob(file.path, { type: file.contentType });
  const res = await fetch(slot.upload_url, { body, headers: slot.headers, method: "PUT" });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Upload failed for ${file.filename}: ${res.status} ${res.statusText} ${text}`);
  }

  return slot.file_url;
};
