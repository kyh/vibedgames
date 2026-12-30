import { createFileRoute, Outlet } from "@tanstack/react-router";

import { InsertionProvider } from "#/components/dock/insertion.tsx";
import { SiteDock } from "#/components/dock/site-dock.tsx";
import { GameChrome } from "#/components/game/game-chrome.tsx";
import { SiteNav } from "#/components/site/site-nav.tsx";

const SiteLayout = () => (
  <GameChrome>
    <InsertionProvider>
      <Outlet />
      <SiteDock />
    </InsertionProvider>
    <SiteNav />
  </GameChrome>
);

export const Route = createFileRoute("/_site")({
  component: SiteLayout,
});
