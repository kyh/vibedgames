import { serveSourceFile } from "@repo/service/games/game-source";
import { createFileRoute } from "@tanstack/react-router";

import { getServerContext } from "#/auth/server.ts";

const getOnly = () => new Response(null, { headers: { allow: "GET, HEAD" }, status: 405 });

export const Route = createFileRoute("/api/games/$slug/source/$commit/$")({
  server: {
    handlers: {
      ANY: getOnly,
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
