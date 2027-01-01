import { metadataForResource, oauthResources } from "@repo/service/identity/oauth-resources";
import { createFileRoute } from "@tanstack/react-router";

import { auth } from "#/auth/server.ts";

const MCP_METADATA = "/.well-known/oauth-protected-resource/mcp";

/** RFC 9728 metadata for `/mcp/claude`: the OAuth plugin's for `/mcp`, naming this address. */
export const Route = createFileRoute("/.well-known/oauth-protected-resource/mcp/claude")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        await metadataForResource(
          await auth.handler(new Request(new URL(MCP_METADATA, request.url), request)),
          oauthResources(request.url).claude,
        ),
    },
  },
});
