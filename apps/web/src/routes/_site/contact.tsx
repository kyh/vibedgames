import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { contactDoc } from "#/content/contact.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/contact")({
  component: () => <Prose doc={contactDoc} />,
  head: () => docHead(contactDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(contactDoc) } },
});
