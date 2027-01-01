import { createFileRoute } from "@tanstack/react-router";

import { ArticlePage } from "#/components/site/article-page.tsx";
import { privacyDoc } from "#/content/privacy.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/privacy")({
  component: () => <ArticlePage doc={privacyDoc} descriptionHidden />,
  head: () => docHead(privacyDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(privacyDoc) } },
});
