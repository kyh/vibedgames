import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { docsDoc } from "#/content/docs.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/docs")({
  component: () => <Prose doc={docsDoc} contents />,
  head: () => docHead(docsDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(docsDoc) } },
});
