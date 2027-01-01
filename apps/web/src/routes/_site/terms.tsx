import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { termsDoc } from "#/content/terms.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/terms")({
  component: () => <Prose doc={termsDoc} descriptionHidden />,
  head: () => docHead(termsDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(termsDoc) } },
});
