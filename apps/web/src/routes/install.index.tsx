import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "@/components/site/prose";
import { installIndexDoc } from "@/content/install";
import { notAcceptableResponse, VARY } from "@/lib/content-negotiation";
import { docHead } from "@/lib/doc-route";
import { installResponse } from "@/lib/install-response";
import { installView } from "@/lib/install-view";

const INSTALL_VARY = `${VARY}, User-Agent`;

export const Route = createFileRoute("/install/")({
  component: () => <Prose doc={installIndexDoc} />,
  head: () => docHead(installIndexDoc),
  headers: () => ({ Vary: INSTALL_VARY }),
  server: {
    handlers: {
      GET: ({ request, next }) => {
        const view = installView(request);

        if (view === "not-acceptable") {
          return notAcceptableResponse(request);
        }

        return view === "page" ? next() : installResponse({ headers: { Vary: INSTALL_VARY } });
      },
    },
  },
});
