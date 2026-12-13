import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { installMcpDoc } from "#/content/install.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/install/mcp")({
  component: () => <Prose doc={installMcpDoc} />,
  head: () => docHead(installMcpDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(installMcpDoc) } },
});
