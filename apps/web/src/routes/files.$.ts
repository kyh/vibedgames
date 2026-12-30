import { storedFileKey } from "@repo/service/storage/stored-files";
import { createFileRoute } from "@tanstack/react-router";

import { getServerContext } from "#/auth/server.ts";
import { bucketResponse } from "#/lib/bucket-response.ts";

const PLAYABLE = /^(?:audio|image|video)\//u;

const headersFor = (contentType: string) => ({
  "access-control-allow-origin": "*",
  "cache-control": "public, max-age=3600",
  "content-disposition": PLAYABLE.test(contentType) ? "inline" : "attachment",
  "cross-origin-resource-policy": "cross-origin",
  "x-robots-tag": "noindex",
});

const handler = async (request: Request, path: string) =>
  await bucketResponse(getServerContext().r2.bucket, storedFileKey(path), { headersFor, request });

export const Route = createFileRoute("/files/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => await handler(request, params._splat ?? ""),
      HEAD: async ({ params, request }) => await handler(request, params._splat ?? ""),
    },
  },
});
