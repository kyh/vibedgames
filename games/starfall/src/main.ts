import { requireWebGL, watchContextLoss } from "@repo/embed";
import type { Types } from "phaser";
import { BlendModes, Core, Game, Renderer, Scale, WEBGL } from "phaser";

import { BootScene } from "./scenes/boot-scene.ts";
import { GameScene } from "./scenes/game-scene.ts";
import { reseed } from "./shared/rng.ts";

const bootParams = new URLSearchParams(location.search);
const trailerMode = bootParams.has("trailer");

const seedParam = bootParams.get("seed");

if (seedParam !== null && seedParam !== "" && Number.isFinite(Number(seedParam))) {
  reseed(Number(seedParam));
} else if (trailerMode) {
  reseed(7);
}

const config: Types.Core.GameConfig = {
  parent: "game",
  scale: {
    height: "100%",
    mode: Scale.RESIZE,
    width: "100%",
  },
  scene: [BootScene, GameScene],
  transparent: true,
  type: WEBGL,
};

declare global {
  interface Window {
    /** DEV-only hook for headless verification. */
    __game?: Game;
  }
}

const ONE = 1;

requireWebGL();

const game = new Game(config);

const addLightPlainly = () => {
  if (game.renderer instanceof Renderer.WebGL.WebGLRenderer) {
    const add = game.renderer.blendModes[BlendModes.ADD];

    if (add) {
      add.func = [ONE, ONE, ONE, ONE];
    }
  }
};

game.events.once(Core.Events.READY, addLightPlainly);

watchContextLoss(game.canvas);

if (import.meta.env.DEV) {
  window.__game = game;
}

if (trailerMode) {
  void (async () => {
    const { bootTrailerDirector } = await import("./trailer/trailer-director.ts");
    bootTrailerDirector(game);
  })();
}

let settle: ReturnType<typeof setTimeout> | undefined;

const refreshScale = () => {
  clearTimeout(settle);
  settle = setTimeout(() => {
    game.scale.refresh();
  }, 150);
};

window.addEventListener("resize", refreshScale);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    refreshScale();
  }
});
