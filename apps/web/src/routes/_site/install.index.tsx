import { createFileRoute } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { installIndexDoc } from "#/content/install.ts";
import { notAcceptableResponse, VARY } from "#/lib/content-negotiation.ts";
import { docHead } from "#/lib/doc-route.ts";
import { installResponse } from "#/lib/install-response.ts";
import { installView } from "#/lib/install-view.ts";

const INSTALL_VARY = `${VARY}, User-Agent`;

export const Route = createFileRoute("/_site/install/")({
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
