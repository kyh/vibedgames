import { createFileRoute, Outlet } from "@tanstack/react-router";

import { Canvas } from "#/components/canvas/canvas.tsx";
import { GameChrome } from "#/components/game/game-chrome.tsx";
import { Nav } from "#/components/game/nav.tsx";

const SiteLayout = () => (
  <GameChrome>
    <Canvas />
    <Outlet />
    <Nav />
  </GameChrome>
);

export const Route = createFileRoute("/_site")({
  component: SiteLayout,
});
