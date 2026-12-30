import { createFileRoute } from "@tanstack/react-router";
import { mcpApps } from "virtual:mcp-apps";

import { createRpcContext } from "#/auth/server.ts";
import { agentSkills } from "#/lib/agent-skills.ts";
import { effectSheet } from "#/lib/effects.ts";
import { handleMcpRequest } from "#/lib/mcp.ts";

const handler = async ({ request }: { request: Request }) =>
  await handleMcpRequest(request, async (headers) => await createRpcContext(headers, "mcp"), {
    apps: mcpApps,
    effectSheet,
    skills: agentSkills,
  });

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: {
      ANY: handler,
    },
  },
});
