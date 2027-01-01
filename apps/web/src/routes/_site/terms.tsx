import { createFileRoute } from "@tanstack/react-router";

import { ArticlePage } from "#/components/site/article-page.tsx";
import { termsDoc } from "#/content/terms.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/terms")({
  component: () => <ArticlePage doc={termsDoc} descriptionHidden />,
  head: () => docHead(termsDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(termsDoc) } },
});
