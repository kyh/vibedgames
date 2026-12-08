import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "#/components/legal/legal-page.tsx";
import { privacyDoc } from "#/content/privacy.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/privacy")({
  component: () => <LegalPage doc={privacyDoc} />,
  head: () => docHead(privacyDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(privacyDoc) } },
});
