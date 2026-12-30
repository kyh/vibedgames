import { createFileRoute, Outlet } from "@tanstack/react-router";

import { GameStage } from "#/components/canvas/game-stage.tsx";
import { TripProvider } from "#/components/dock/cartridge-trip.tsx";
import { SiteDock } from "#/components/dock/site-dock.tsx";
import { GameChrome } from "#/components/game/game-chrome.tsx";
import { SiteNav } from "#/components/site/site-nav.tsx";

const SiteLayout = () => (
  <GameChrome>
    <TripProvider>
      <Outlet />
      <GameStage />
      <SiteDock />
    </TripProvider>
    <SiteNav />
  </GameChrome>
);

export const Route = createFileRoute("/_site")({
  component: SiteLayout,
});
