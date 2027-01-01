import { createFileRoute } from "@tanstack/react-router";
import { mcpApps } from "virtual:mcp-apps";

import { createRpcContext } from "#/auth/server.ts";
import { agentSkills } from "#/lib/agent-skills.ts";
import { handleClaudeMcpRequest } from "#/lib/mcp-claude.ts";

const handler = async ({ request }: { request: Request }) =>
  await handleClaudeMcpRequest(
    request,
    async (headers) => await createRpcContext(headers, "claude"),
    agentSkills,
    mcpApps,
  );

export const Route = createFileRoute("/mcp/claude")({
  server: {
    handlers: {
      ANY: handler,
    },
  },
});
