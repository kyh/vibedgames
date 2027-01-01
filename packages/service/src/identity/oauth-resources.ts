import { z } from "zod";

/**
 * The protected resources Vibedgames issues OAuth access tokens for (RFC
 * 8707), on the host the request arrived at: `/mcp` for MCP clients,
 * `/mcp/claude` for the Claude directory's connector, `/api` for the REST and
 * RPC API. A token's `aud` names one, and each surface accepts only its own,
 * so a token granted for MCP cannot drive the API.
 */
export const oauthResources = (baseURL: string) => {
  const { origin } = new URL(baseURL);

  return { api: `${origin}/api`, claude: `${origin}/mcp/claude`, mcp: `${origin}/mcp` };
};

/** The issuer that signs those tokens: better-auth's base path on the same host. */
export const oauthIssuer = (baseURL: string) => `${new URL(baseURL).origin}/api/auth`;

const resourceMetadata = z.looseObject({ resource: z.string() });

/**
 * RFC 9728 metadata for a resource the MCP plugin does not serve: it answers
 * for its one `resource` (`/mcp`), and every other field holds for them all.
 * Claude refuses a connector whose `resource` is not the exact address it was given.
 */
export const metadataForResource = async (mcpMetadata: Response, resource: string) => {
  if (!mcpMetadata.ok) {
    return mcpMetadata;
  }

  const metadata = resourceMetadata.parse(await mcpMetadata.json());
  const headers = new Headers(mcpMetadata.headers);
  headers.delete("content-length");

  return Response.json({ ...metadata, resource }, { headers });
};
