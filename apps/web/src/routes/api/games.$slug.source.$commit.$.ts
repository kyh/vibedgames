import { serveSourceFile } from "@repo/service/games/game-source";
import { createFileRoute } from "@tanstack/react-router";

import { getServerContext } from "#/auth/server.ts";

export const Route = createFileRoute("/api/games/$slug/source/$commit/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { artifacts, db, signing } = getServerContext();

        return await serveSourceFile({
          artifacts,
          commit: params.commit,
          db,
          path: params._splat ?? "",
          query: new URL(request.url).searchParams,
          secret: signing?.secret,
          slug: params.slug,
        });
      },
    },
  },
});
