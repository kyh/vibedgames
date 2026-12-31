import { isSiteMediaKey } from "@repo/contract/site/site-media";
import { createFileRoute } from "@tanstack/react-router";
import { waitUntil } from "cloudflare:workers";

import { bucketResponse } from "#/lib/bucket-response.ts";
import { getCloudflareEnv } from "#/lib/cloudflare.ts";
import { jsonError } from "#/lib/json-error.ts";

const headersFor = () => ({ "cache-control": "public, max-age=31536000, immutable" });

const handler = async (request: Request, key: string) => {
  const bucket = getCloudflareEnv().ASSETS_BUCKET;

  if (!bucket || !isSiteMediaKey(key)) {
    return jsonError(404, "NOT_FOUND", "not found");
  }

  const { origin, pathname } = new URL(request.url);
  const whole = new Request(`${origin}${pathname}`);
  const range = request.headers.get("range");

  const cache = await caches.open("site-media");

  const cached = await cache.match(
    range === null ? whole : new Request(whole, { headers: { range } }),
  );

  if (cached) {
    return new Response(request.method === "HEAD" ? null : cached.body, cached);
  }

  const keep = async () => {
    const file = await bucketResponse(bucket, key, { headersFor, request: whole });

    if (file.ok) {
      await cache.put(whole, file);
    }
  };

  const response = await bucketResponse(bucket, key, { headersFor, request });

  if (response.ok) {
    waitUntil(keep());
  }

  return response;
};

export const Route = createFileRoute("/media/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => await handler(request, params._splat ?? ""),
      HEAD: async ({ params, request }) => await handler(request, params._splat ?? ""),
    },
  },
});
