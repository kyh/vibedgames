import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "@/components/site/prose";
import { installIndexDoc } from "@/content/install";
import { VARY } from "@/lib/content-negotiation";
import { docHead } from "@/lib/doc-route";
import { installResponse, wantsInstallPage } from "@/lib/install-response";

const INSTALL_VARY = `${VARY}, User-Agent`;

export const Route = createFileRoute("/install/")({
  component: () => <Prose doc={installIndexDoc} />,
  head: () => docHead(installIndexDoc),
  headers: () => ({ Vary: INSTALL_VARY }),
  server: {
    handlers: {
      GET: ({ request, next }) =>
        wantsInstallPage(request) ? next() : installResponse({ headers: { Vary: INSTALL_VARY } }),
    },
  },
});
