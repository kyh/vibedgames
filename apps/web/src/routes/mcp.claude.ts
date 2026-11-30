import { createFileRoute } from "@tanstack/react-router";
import { mcpApps } from "virtual:mcp-apps";

import { createRpcContext } from "@/auth/server";
import { agentSkills } from "@/lib/agent-skills";
import { handleMcpRequest } from "@/lib/mcp";
import { mcpProfile } from "@/lib/mcp-profiles";

const handler = async ({ request }: { request: Request }) =>
  await handleMcpRequest(
    request,
    async (headers) => await createRpcContext(headers, mcpProfile("claude").resource),
    agentSkills,
    mcpApps,
    "claude",
  );

/** `/mcp`'s Claude profile (`mcp-profiles.ts`), bound to its own OAuth resource. */
export const Route = createFileRoute("/mcp/claude")({
  server: {
    handlers: {
      ANY: handler,
    },
  },
});
