import { mkdtempSync, openAsBlob, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { MAX_UPLOAD_BODY } from "@repo/contract/games/games-schema";
import { create as tarCreate } from "tar";

import type { createClient } from "./api.ts";
import type { LocalFile } from "./media-args.ts";

type Client = ReturnType<typeof createClient>;

const mb = (bytes: number) => Math.ceil(bytes / (1024 * 1024));

/**
 * Upload one local file as a model input, through the signed URL on the API's
 * own host that `generate.upload` answers with. The returned file URL can be
 * reused across runs without re-uploading, for the 30 days the file is kept.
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

/** Uploads these paths, named as they are from `cwd`, as one tar. */
export const uploadTar = async (
  client: Client,
  paths: readonly string[],
  { cwd, gzip = false }: { cwd: string; gzip?: boolean },
) => {
  const dir = mkdtempSync(path.join(tmpdir(), "vg-upload-"));
  const filename = gzip ? "files.tgz" : "files.tar";
  const tarball = path.join(dir, filename);

  try {
    await tarCreate({ cwd, file: tarball, gzip, portable: true }, [...paths]);

    return await uploadFile(client, {
      contentType: gzip ? "application/gzip" : "application/x-tar",
      filename,
      path: tarball,
    });
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};
