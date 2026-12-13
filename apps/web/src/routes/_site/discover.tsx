import { createFileRoute, Link } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { useRef } from "react";

import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/empty";

import { GameGrid } from "#/components/discover/game-grid.tsx";
import { SearchDock } from "#/components/discover/search-dock.tsx";
import { discoverSearchSchema, filterGames } from "#/components/game/data.ts";
import { TextFallback } from "#/components/site/text-fallback.tsx";
import { discoverDoc } from "#/content/discover.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";

const NoMatches = ({ onClear }: { onClear: () => void }) => (
  <Empty className="min-h-[60dvh]">
    <EmptyHeader>
      <EmptyTitle>No games match</EmptyTitle>
      <EmptyDescription>
        Try another word or category, or <Link to="/build">build it yourself</Link>.
      </EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button variant="secondary" onClick={onClear}>
        Show all games
      </Button>
    </EmptyContent>
  </Empty>
);

const DiscoverPage = () => {
  const { category, game, q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const games = filterGames({ category, query: q });

  const filter = (change: { category?: typeof category; q?: string }) => {
    void navigate({ replace: true, search: (prev) => ({ ...prev, ...change }) });
  };

  const emptyInput = () => {
    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.focus();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <TextFallback
        doc={discoverDoc}
        note="Playing on this page needs JavaScript. Every game is also a standalone page you can open directly."
      />
      <main className="px-1 pt-rail pb-36 md:pt-[calc(var(--spacing-rail)-5px)] md:pr-[5px] md:pl-[calc(var(--spacing-rail)-5px)]">
        <GameGrid games={games} activeSlug={game} />
        {games.length === 0 && (
          <NoMatches
            onClear={() => {
              emptyInput();
              filter({ category: undefined, q: undefined });
            }}
          />
        )}
      </main>
      <SearchDock
        inputRef={inputRef}
        query={q}
        category={category}
        resultCount={games.length}
        onQueryChange={(value) => {
          filter({ q: value === "" ? undefined : value });
        }}
        onCategoryChange={(value) => {
          filter({ category: value });
        }}
        onClearQuery={() => {
          emptyInput();
          filter({ q: undefined });
        }}
      />
    </MotionConfig>
  );
};

export const Route = createFileRoute("/_site/discover")({
  component: DiscoverPage,
  head: () => docHead(discoverDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(discoverDoc) } },
  validateSearch: discoverSearchSchema,
});
