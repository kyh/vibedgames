import { createFileRoute, Outlet } from "@tanstack/react-router";

import { GameStage } from "#/components/canvas/game-stage.tsx";
import { DockProvider } from "#/components/dock/dock-provider.tsx";
import { SiteDock } from "#/components/dock/site-dock.tsx";
import { GameChrome } from "#/components/game/game-chrome.tsx";
import { SiteNav } from "#/components/site/site-nav.tsx";

const SiteLayout = () => (
  <GameChrome>
    <DockProvider>
      <Outlet />
      <GameStage />
      <SiteDock />
    </DockProvider>
    <SiteNav />
  </GameChrome>
);

export const Route = createFileRoute("/_site")({
  component: SiteLayout,
});
