import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "@/components/site/prose";
import { installCliDoc } from "@/content/install";
import { docHandler, docHead, varyHeaders } from "@/lib/doc-route";

export const Route = createFileRoute("/install/cli")({
  component: () => <Prose doc={installCliDoc} />,
  head: () => docHead(installCliDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(installCliDoc) } },
});
