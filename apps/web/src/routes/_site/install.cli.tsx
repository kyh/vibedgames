import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { installCliDoc } from "#/content/install.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/install/cli")({
  component: () => <Prose doc={installCliDoc} />,
  head: () => docHead(installCliDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(installCliDoc) } },
});
