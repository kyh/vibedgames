import { referenceMediaKey } from "@repo/service/references/reference-media";
import { createFileRoute } from "@tanstack/react-router";

import { getServerContext } from "#/auth/server.ts";
import { bucketResponse } from "#/lib/bucket-response.ts";

const headersFor = () => ({ "cache-control": "public, max-age=31536000, immutable" });

const handler = async (request: Request, path: string) =>
  await bucketResponse(getServerContext().r2.bucket, referenceMediaKey(path), {
    headersFor,
    request,
  });

export const Route = createFileRoute("/references/media/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => await handler(request, params._splat ?? ""),
      HEAD: async ({ params, request }) => await handler(request, params._splat ?? ""),
    },
  },
});
