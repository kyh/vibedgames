import { createFileRoute } from "@tanstack/react-router";

import { OverviewPage } from "#/components/site/overview-page.tsx";
import { contactDoc } from "#/content/contact.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/contact")({
  component: () => <OverviewPage doc={contactDoc} rows />,
  head: () => docHead(contactDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(contactDoc) } },
});
