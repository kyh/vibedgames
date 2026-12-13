import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "#/components/legal/legal-page.tsx";
import { termsDoc } from "#/content/terms.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/terms")({
  component: () => <LegalPage doc={termsDoc} />,
  head: () => docHead(termsDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(termsDoc) } },
});
