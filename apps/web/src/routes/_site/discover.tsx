import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useWebHaptics } from "web-haptics/react";

import { ScrollArea } from "@repo/ui/components/scroll-area";

import { GitHubLink, RegisterLink } from "#/components/auth/register-link.tsx";
import { TextFallback } from "#/components/site/text-fallback.tsx";
import { discoverDoc } from "#/content/discover.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { FadeInBlur } from "#/components/ui/fade-in-blur.tsx";
import { featuredGames, gameSearchSchema } from "#/components/game/data.ts";

const DiscoverPage = () => {
  const navigate = useNavigate();
  const { game: activeGame } = Route.useSearch();
  const { trigger } = useWebHaptics();

  return (
    <>
      <TextFallback
        doc={discoverDoc}
        note="The gallery below needs JavaScript. Every game is a standalone page you can open directly."
      />
      <RegisterLink />
      <header className="fixed bottom-16 left-0 z-10 flex max-w-dvw flex-col px-4">
        <FadeInBlur>
          <ScrollArea viewportClassName="scroll-area-fade flex max-h-[70vh] gap-4 pb-2 sm:flex-col">
            {featuredGames.map((game) => (
              <button
                type="button"
                key={game.slug}
                onMouseEnter={() => {
                  if (activeGame === game.slug) {
                    return;
                  }

                  void navigate({
                    replace: true,
                    search: { game: game.slug },
                    to: "/discover",
                  });
                }}
                onClick={() => {
                  void trigger("selection");
                  void navigate({ search: { game: game.slug }, to: "/" });
                }}
                className="hover:border-foreground relative aspect-video w-30 shrink-0 overflow-clip rounded-lg border border-transparent transition-colors"
              >
                <img
                  src={game.preview}
                  alt={game.name}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </button>
            ))}
          </ScrollArea>
        </FadeInBlur>
      </header>
      <GitHubLink />
    </>
  );
};

export const Route = createFileRoute("/_site/discover")({
  component: DiscoverPage,
  head: () => docHead(discoverDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(discoverDoc) } },
  validateSearch: gameSearchSchema,
});
