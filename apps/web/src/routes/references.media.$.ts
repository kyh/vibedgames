import { referenceMediaKey } from "@repo/service/references/reference-media";
import { createFileRoute } from "@tanstack/react-router";

import { getServerContext } from "#/auth/server.ts";
import { byteRange } from "#/lib/byte-range.ts";
import { jsonError } from "#/lib/json-error.ts";

const handler = async (request: Request, path: string) => {
  const key = referenceMediaKey(path);
  const { bucket } = getServerContext().r2;
  const found = key === null ? null : await bucket.head(key);

  if (key === null || !found) {
    return jsonError(404, "NOT_FOUND", "not found");
  }

  const headers = new Headers({
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=31536000, immutable",
    "content-type": found.httpMetadata?.contentType ?? "application/octet-stream",
  });

  const range = byteRange(request.headers.get("range"), found.size);

  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${found.size}`);

    return new Response(null, { headers, status: 416 });
  }

  const object = await bucket.get(key, range === null ? undefined : { range });

  if (!object) {
    return jsonError(404, "NOT_FOUND", "not found");
  }

  if (range === null) {
    headers.set("content-length", String(found.size));

    return new Response(object.body, { headers });
  }

  const { length, offset } = range;
  headers.set("content-length", String(length));
  headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${found.size}`);

  return new Response(object.body, { headers, status: 206 });
};

export const Route = createFileRoute("/references/media/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => await handler(request, params._splat ?? ""),
    },
  },
});
