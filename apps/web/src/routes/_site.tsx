import { createFileRoute, Outlet } from "@tanstack/react-router";

import { GameStage } from "#/components/canvas/game-stage.tsx";
import { TripProvider } from "#/components/dock/cartridge-trip.tsx";
import { SiteDock } from "#/components/dock/site-dock.tsx";
import { GameChrome } from "#/components/game/game-chrome.tsx";
import { PublicShell } from "#/components/site/public-shell.tsx";

const SiteLayout = () => (
  <GameChrome>
    <TripProvider>
      <PublicShell
        overlay={
          <>
            <GameStage />
            <SiteDock />
          </>
        }
      >
        <Outlet />
      </PublicShell>
    </TripProvider>
  </GameChrome>
);

export const Route = createFileRoute("/_site")({
  component: SiteLayout,
});
