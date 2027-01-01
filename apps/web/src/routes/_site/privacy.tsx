import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { privacyDoc } from "#/content/privacy.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/privacy")({
  component: () => <Prose doc={privacyDoc} descriptionHidden />,
  head: () => docHead(privacyDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(privacyDoc) } },
});
