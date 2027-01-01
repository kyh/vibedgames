import { createFileRoute } from "@tanstack/react-router";

import { ArticlePage } from "#/components/site/article-page.tsx";
import { docsDoc } from "#/content/docs.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/docs")({
  component: () => <ArticlePage doc={docsDoc} />,
  head: () => docHead(docsDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(docsDoc) } },
});
