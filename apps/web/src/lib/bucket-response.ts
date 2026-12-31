import { byteRange } from "@repo/contract/games/byte-range";
import type { R2BucketLike } from "@repo/service/orpc";

import { jsonError } from "#/lib/json-error.ts";

/**
 * Answers a GET or HEAD with one R2 object, whole or the range asked for.
 * `headersFor` adds to its length and type what the caller's files need.
 */
export const bucketResponse = async (
  bucket: R2BucketLike,
  key: string | null,
  {
    headersFor,
    request,
  }: { headersFor: (contentType: string) => Record<string, string>; request: Request },
) => {
  const found = key === null ? null : await bucket.head(key);

  if (key === null || !found) {
    return jsonError(404, "NOT_FOUND", "not found");
  }

  const contentType = found.httpMetadata?.contentType ?? "application/octet-stream";

  const headers = new Headers({
    ...headersFor(contentType),
    "accept-ranges": "bytes",
    "content-type": contentType,
  });

  const range = byteRange(request.headers.get("range"), found.size);

  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${found.size}`);

    return new Response(null, { headers, status: 416 });
  }

  const { length, offset } = range ?? { length: found.size, offset: 0 };
  headers.set("content-length", String(length));

  if (range !== null) {
    headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${found.size}`);
  }

  const status = range === null ? 200 : 206;

  if (request.method === "HEAD") {
    return new Response(null, { headers, status });
  }

  const object = await bucket.get(key, range === null ? undefined : { range });

  return object
    ? new Response(object.body, { headers, status })
    : jsonError(404, "NOT_FOUND", "not found");
};
