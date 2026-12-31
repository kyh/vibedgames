import { createFileRoute } from "@tanstack/react-router";

import { referencesDoc } from "#/content/references.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

const Closed = () => null;

/** The library with nothing open. It draws nothing: the library itself is the route above, which stays put as references open and close. */
export const Route = createFileRoute("/_site/references/")({
  component: Closed,
  head: () => docHead(referencesDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(referencesDoc) } },
});
