import "./style.css";

import {
  notifyGameStarted,
  probeWebGL,
  resumeGame,
  setPauseHandlers,
  showWebGLVeil,
} from "@repo/embed";
import { isPlaytestRequested } from "@vibedgames/playtest";

import { bootStrikeforce } from "./core/strikeforce-core.js";
import type { GameState, StrikeforceGame } from "./core/types.ts";
import { Garrison } from "./garrison/garrison.ts";
import { Match } from "./net/match.ts";
import { BOTS } from "./net/rules.ts";
import { openRoom } from "./net/session.ts";
import { installPlaytest } from "./playtest.ts";
import { loadSoldierRig } from "./soldier/soldier-rig.ts";

declare global {
  interface Window {
    /** Dev-only handle for tools/two-client.mts. */
    __strikeforce?: { match: Match };
    /** The core's game object, which strikeforce-core.js publishes as it boots. */
    __G?: StrikeforceGame;
    /** True once the core has drawn its first two frames. */
    __ready?: boolean;
  }
}

const webgl = probeWebGL();

if (!webgl.ok) {
  showWebGLVeil(webgl);
  throw new Error(`WebGL unavailable: ${webgl.reason}`);
}

const params = new URLSearchParams(location.search);
const solo = isPlaytestRequested() || params.has("bench") || params.has("show");

const botFill = isPlaytestRequested()
  ? 0
  : Math.max(0, Math.min(16, Number(params.get("bots") ?? BOTS.fill) || 0));

const match = new Match(async () => await openRoom(params, { solo }), { botFill });

if (import.meta.env.DEV) {
  window.__strikeforce = { match };
}

let game: StrikeforceGame | null = null;
let prevState: GameState = "title";

setPauseHandlers({
  escapePauses: () => false,
  onPause: () => game?.game.pause(),
  onResume: () => game?.game.resume(),
});

match.watchState((state, g) => {
  game = g;

  if (state === "intro" || state === "playing") {
    notifyGameStarted();
  }

  if (prevState === "paused" && state === "playing") {
    resumeGame();
  }

  prevState = state;
});

const boot = async () => {
  await loadSoldierRig();
  await bootStrikeforce(match, { enemies: (g) => new Garrison(g) });

  if (game) {
    installPlaytest(game, match);
  }
};

void boot();
