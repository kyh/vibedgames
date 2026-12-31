import { contentTypeForPath } from "@repo/contract/games/content-types";
import { isSiteMediaKey } from "@repo/contract/site/site-media";
import { createFileRoute } from "@tanstack/react-router";
import { waitUntil } from "cloudflare:workers";

import { createRpcContext } from "#/auth/server.ts";
import { bucketResponse } from "#/lib/bucket-response.ts";
import { getCloudflareEnv } from "#/lib/cloudflare.ts";
import { jsonError } from "#/lib/json-error.ts";

const MAX_BYTES = 25 * 1024 * 1024;

const CACHE = "site-media";

const headersFor = () => ({ "cache-control": "public, max-age=31536000, immutable" });

const serve = async (request: Request, key: string) => {
  const bucket = getCloudflareEnv().ASSETS_BUCKET;

  if (!bucket || !isSiteMediaKey(key)) {
    return jsonError(404, "NOT_FOUND", "not found");
  }

  const { origin, pathname } = new URL(request.url);
  const whole = new Request(`${origin}${pathname}`);
  const range = request.headers.get("range");

  const cache = await caches.open(CACHE);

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

const adminRefusal = async (headers: Headers) => {
  const { oauthScopes, session } = await createRpcContext(headers);

  if (!session || oauthScopes !== null) {
    return jsonError(401, "UNAUTHORIZED", "an admin's API key is required");
  }

  return session.user.role === "admin"
    ? null
    : jsonError(403, "FORBIDDEN", "Only an admin changes the site's media");
};

const change = async (request: Request, key: string) => {
  const refused = await adminRefusal(request.headers);

  if (refused) {
    return refused;
  }

  const bucket = getCloudflareEnv().ASSETS_BUCKET;

  if (!bucket) {
    return jsonError(412, "PRECONDITION_FAILED", "this deployment has no media bucket");
  }

  if (!isSiteMediaKey(key)) {
    return jsonError(400, "BAD_REQUEST", "a key is {folder}/{name}.{YYYYMMDD}.{ext}");
  }

  if (request.method === "DELETE") {
    const { origin, pathname } = new URL(request.url);
    const cache = await caches.open(CACHE);
    await bucket.delete(key);
    await cache.delete(new Request(`${origin}${pathname}`));

    return new Response(null, { status: 204 });
  }

  const length = Number(request.headers.get("content-length") ?? "0");

  if (!Number.isSafeInteger(length) || length <= 0) {
    return jsonError(411, "LENGTH_REQUIRED", "content-length required");
  }

  if (length > MAX_BYTES) {
    return jsonError(413, "PAYLOAD_TOO_LARGE", `a file is at most ${MAX_BYTES} bytes`);
  }

  const stored = await bucket.put(key, await request.arrayBuffer(), {
    httpMetadata: { contentType: contentTypeForPath(key) },
    onlyIf: new Headers({ "if-none-match": "*" }),
  });

  return stored
    ? new Response(null, { status: 201 })
    : jsonError(
        409,
        "CONFLICT",
        `${key} is in use, and browsers keep it for a year: give this file a new key`,
      );
};

export const Route = createFileRoute("/media/$")({
  server: {
    handlers: {
      DELETE: async ({ params, request }) => await change(request, params._splat ?? ""),
      GET: async ({ params, request }) => await serve(request, params._splat ?? ""),
      HEAD: async ({ params, request }) => await serve(request, params._splat ?? ""),
      PUT: async ({ params, request }) => await change(request, params._splat ?? ""),
    },
  },
});
