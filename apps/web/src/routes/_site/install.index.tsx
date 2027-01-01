import { createFileRoute, redirect } from "@tanstack/react-router";

import { notAcceptableResponse, VARY } from "#/lib/content-negotiation.ts";
import { installResponse } from "#/lib/install-response.ts";
import { installView } from "#/lib/install-view.ts";

const INSTALL_VARY = `${VARY}, User-Agent`;

const GUIDE = "/install/cli";

export const Route = createFileRoute("/_site/install/")({
  beforeLoad: () => {
    redirect({ throw: true, to: GUIDE });
  },
  server: {
    handlers: {
      GET: ({ request }) => {
        const view = installView(request);

        if (view === "not-acceptable") {
          return notAcceptableResponse(request);
        }

        return view === "page"
          ? new Response(null, {
              headers: { "Cache-Control": "no-store", Location: GUIDE, Vary: INSTALL_VARY },
              status: 307,
            })
          : installResponse({ headers: { Vary: INSTALL_VARY } });
      },
    },
  },
});
