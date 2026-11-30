import { oauthResources } from "@repo/service/identity/oauth-resources";
import { createFileRoute } from "@tanstack/react-router";

import { auth } from "@/auth/server";
import { resourceMetadataFor } from "@/lib/protected-resource-metadata";

/** RFC 9728 metadata for `/mcp/claude` at the address its 401 challenge names. */
export const Route = createFileRoute("/.well-known/oauth-protected-resource/mcp/claude")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        await resourceMetadataFor(request, oauthResources(request.url).mcpClaude, auth.handler),
    },
  },
});
