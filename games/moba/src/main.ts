import type { Types } from "phaser";
import { Game, Scale, Scenes, WEBGL } from "phaser";
import { isEmbedded, probeWebGL, setPauseHandlers, showWebGLVeil } from "@repo/embed";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";

import { HERO_BY_ID } from "./data/heroes.ts";
import { hide as hidePauseOverlay, show as showPauseOverlay } from "./pause-overlay.ts";
import { createManifest } from "./playtest/manifest.ts";
import type { MobaDiagnostics } from "./playtest/manifest.ts";
import { setSoundPaused, soundDiagnostics } from "./render/audio.ts";
import { BootScene } from "./scenes/boot-scene.ts";
import { GameScene } from "./scenes/game-scene.ts";
import { HudScene } from "./scenes/hud-scene.ts";
import { MenuScene } from "./scenes/menu-scene.ts";

const config: Types.Core.GameConfig = {
  transparent: true,
  disableContextMenu: true,
  parent: "game",
  pixelArt: false,
  roundPixels: true,
  scale: {
    height: "100%",
    mode: Scale.RESIZE,
    width: "100%",
  },
  scene: [BootScene, MenuScene, GameScene, HudScene],
  type: WEBGL,
};

const fontTimeout = Promise.withResolvers<null>();

setTimeout(() => {
  fontTimeout.resolve(null);
}, 1500);

const fontReady = Promise.race([document.fonts.load('20px "Lilita One"'), fontTimeout.promise]);

declare global {
  interface Window {
    /** DEV-only hook for headless verification. */
    __game?: Game;
  }
}

const PLAYTEST_HERO = "stormcaller";

const publishPlaytestContract = (game: Game, activeGame: () => GameScene | null) => {
  const requested = new URLSearchParams(window.location.search).get("hero") ?? "";
  const heroId = HERO_BY_ID[requested] ? requested : PLAYTEST_HERO;
  let seed: number | undefined;
  let frozen = false;

  const startSolo = () => {
    game.scene.stop("Menu");
    game.scene.stop("Hud");
    game.scene.start("Game", { heroId, online: false, seed, skipToLane: true });
  };

  const publish = () => {
    publishTestHooks({
      seed: (next) => {
        seed = next;

        if (activeGame()) {
          startSolo();
        }
      },
      setPausedForScreenshot: (paused) => {
        if (paused === frozen || activeGame()?.isOnline() === true) {
          return;
        }

        frozen = paused;

        if (paused) {
          game.loop.sleep();
        } else {
          game.loop.wake();
        }
      },
      setState: (name) => {
        if (name === "active-play") {
          startSolo();
        }

        return { state: activeGame() || name === "active-play" ? "active-play" : "menu" };
      },
    });
    publishPlaytest<MobaDiagnostics & { audio: ReturnType<typeof soundDiagnostics> }>(
      createManifest(heroId),
    );
  };

  game.events.once("ready", () => {
    const menu = game.scene.getScene("Menu");

    if (game.scene.isActive("Menu") || activeGame()) {
      publish();
    } else {
      menu?.events.once(Scenes.Events.CREATE, publish);
    }
  });
};

const boot = async () => {
  document.body.classList.toggle("embedded", isEmbedded());

  await fontReady;
  const webgl = probeWebGL();

  if (!webgl.ok) {
    console.error(`WebGL unavailable: ${webgl.reason}`);
    showWebGLVeil(webgl);

    return;
  }

  const game = new Game(config);
  game.canvas.addEventListener("webglcontextlost", () => {
    console.error("WebGL context lost");
    showWebGLVeil(
      { blocked: false, ok: false, reason: "context lost" },
      "The browser stopped the graphics (usually low memory).",
    );
  });

  const activeGame = () => {
    const scene = game.scene.getScene("Game");

    return scene instanceof GameScene && game.scene.isActive("Game") ? scene : null;
  };

  const read = () => ({
    ...(activeGame()?.diagnostics() ?? {
      complete: false,
      frame: game.loop.frame,
      phase: "menu",
      score: 0,
    }),
    audio: soundDiagnostics(),
  });

  let seen: { frame: number; diag: ReturnType<typeof read> } | null = null;

  publishDiagnostics(() => {
    if (seen?.frame !== game.loop.frame) {
      seen = { diag: read(), frame: game.loop.frame };
    }

    return seen.diag;
  });

  if (import.meta.env.DEV) {
    window.__game = game;
  }

  if (import.meta.env.DEV || isPlaytestRequested()) {
    publishPlaytestContract(game, activeGame);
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

  let froze = false;
  setPauseHandlers({
    escapePauses: () => {
      const hud = game.scene.getScene("Hud");

      return !(hud instanceof HudScene && hud.escConsumed);
    },
    onPause: () => {
      const scene = activeGame();
      scene?.setControlsPaused(true);
      setSoundPaused(true);
      showPauseOverlay();

      if (scene?.isOnline() === true) {
        return;
      }

      froze = true;
      game.loop.sleep();
      game.sound.pauseAll();
    },
    onResume: () => {
      activeGame()?.setControlsPaused(false);
      setSoundPaused(false);
      hidePauseOverlay();

      if (!froze) {
        return;
      }

      froze = false;
      game.loop.wake();
      game.sound.resumeAll();
    },
  });
};

void boot();
