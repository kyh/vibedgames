import { openAsBlob, statSync } from "node:fs";

import { MAX_FORWARD_UPLOAD_BYTES } from "@repo/contract/deploy/deploy-schema";

import type { createClient } from "./api.ts";
import type { LocalFile } from "./media-args.ts";

type Client = ReturnType<typeof createClient>;

const mb = (bytes: number) => Math.ceil(bytes / (1024 * 1024));

/**
 * Upload one local file as a model input. `generate.upload` opens a storage
 * slot and answers with a signed URL on the API's own host, which streams the
 * bytes on to it, so this only ever talks to the API. The returned file URL is
 * stable and can be reused across runs without re-uploading.
 */
export const uploadFile: (client: Client, file: LocalFile) => Promise<string> = async (
  client,
  file,
) => {
  const { size } = statSync(file.path);

  if (size > MAX_FORWARD_UPLOAD_BYTES) {
    throw new Error(
      `${file.filename} is ${mb(size)} MB, over the ${mb(MAX_FORWARD_UPLOAD_BYTES)} MB a local file can be uploaded; pass a URL generate returned instead, or, for a \`vg asset\` recipe, install its tool and run it locally.`,
    );
  }

  const slot = await client.generate.upload({
    contentType: file.contentType,
    fileName: file.filename,
  });

  const body = await openAsBlob(file.path, { type: file.contentType });
  const res = await fetch(slot.uploadUrl, { body, headers: slot.headers, method: "PUT" });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Upload failed for ${file.filename}: ${res.status} ${res.statusText} ${text}`);
  }

  return slot.fileUrl;
};
