import { z } from "zod";

const resourceMetadata = z.looseObject({ resource: z.string() });

/**
 * RFC 9728 metadata for a protected resource the OAuth plugin does not
 * describe itself: `mcp()` serves the document for `/mcp` alone, so this is
 * that document, built by the plugin from `authHandler`, naming `resource`
 * instead. Authorization server, scopes and token methods are shared.
 */
export const resourceMetadataFor = async (
  request: Request,
  resource: string,
  authHandler: (request: Request) => Promise<Response>,
) => {
  const mcpMetadata = await authHandler(
    new Request(new URL("/.well-known/oauth-protected-resource/mcp", request.url), {
      headers: request.headers,
    }),
  );

  if (!mcpMetadata.ok) {
    return mcpMetadata;
  }

  const headers = new Headers(mcpMetadata.headers);
  headers.delete("content-length");

  return Response.json(
    { ...resourceMetadata.parse(await mcpMetadata.json()), resource },
    { headers, status: mcpMetadata.status },
  );
};
