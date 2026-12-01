import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "@/components/site/prose";
import { installMcpDoc } from "@/content/install";
import { docHandler, docHead, varyHeaders } from "@/lib/doc-route";

export const Route = createFileRoute("/install/mcp")({
  component: () => <Prose doc={installMcpDoc} />,
  head: () => docHead(installMcpDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(installMcpDoc) } },
});
