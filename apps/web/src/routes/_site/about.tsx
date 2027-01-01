import { createFileRoute } from "@tanstack/react-router";

import { CartridgeRow } from "#/components/site/cartridge-row.tsx";
import { Prose } from "#/components/site/prose.tsx";
import { aboutDoc } from "#/content/about.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/about")({
  component: () => (
    <Prose doc={aboutDoc}>
      <CartridgeRow />
    </Prose>
  ),
  head: () => docHead(aboutDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(aboutDoc) } },
});
