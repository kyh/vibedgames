import { createFileRoute } from "@tanstack/react-router";

import { installResponse } from "#/lib/install-response.ts";

export const Route = createFileRoute("/install")({
  server: {
    handlers: {
      GET: () => installResponse(),
    },
  },
});
