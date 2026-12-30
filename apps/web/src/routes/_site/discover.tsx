import { createFileRoute, Link } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";

import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/empty";

import { CartridgeShelf } from "#/components/discover/cartridge-shelf.tsx";
import { useInsertion } from "#/components/dock/insertion.tsx";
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
  const { category, q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { searchRef } = useInsertion();
  const games = filterGames({ category, query: q });

  const showAll = () => {
    void navigate({ replace: true, search: ({ game }) => ({ game }) });

    if (searchRef.current) {
      searchRef.current.value = "";
      searchRef.current.focus();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <TextFallback
        doc={discoverDoc}
        note="Playing on this page needs JavaScript. Every game is also a standalone page you can open directly."
      />
      <main className="px-4 pt-rail-text pb-36 md:pr-6 md:pl-rail-text">
        <CartridgeShelf games={games} />
        {games.length === 0 && <NoMatches onClear={showAll} />}
      </main>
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
