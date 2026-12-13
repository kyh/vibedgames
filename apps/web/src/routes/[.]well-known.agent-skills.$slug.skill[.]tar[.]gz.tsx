import { createFileRoute } from "@tanstack/react-router";

import { getSkillArchive } from "#/lib/agent-skills.ts";

export const Route = createFileRoute("/.well-known/agent-skills/$slug/skill.tar.gz")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const archive = await getSkillArchive(params.slug);

        if (!archive) {
          return new Response("Not found", { status: 404 });
        }

        return new Response(archive, {
          headers: {
            "Cache-Control": "public, max-age=3600",
            "Content-Type": "application/gzip",
          },
        });
      },
    },
  },
});
