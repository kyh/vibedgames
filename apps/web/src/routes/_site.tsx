import { createFileRoute, Outlet } from "@tanstack/react-router";

import { GameChrome } from "#/components/game/game-chrome.tsx";
import { SiteNav } from "#/components/site/site-nav.tsx";

const SiteLayout = () => (
  <GameChrome>
    <Outlet />
    <SiteNav />
  </GameChrome>
);

export const Route = createFileRoute("/_site")({
  component: SiteLayout,
});
