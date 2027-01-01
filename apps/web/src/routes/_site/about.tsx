import { createFileRoute } from "@tanstack/react-router";

import { CartridgeRow } from "#/components/site/cartridge-row.tsx";
import { OverviewPage } from "#/components/site/overview-page.tsx";
import { aboutDoc } from "#/content/about.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

export const Route = createFileRoute("/_site/about")({
  component: () => (
    <OverviewPage doc={aboutDoc}>
      <CartridgeRow />
    </OverviewPage>
  ),
  head: () => docHead(aboutDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(aboutDoc) } },
});
