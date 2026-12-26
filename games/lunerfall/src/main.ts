import type { Types } from "phaser";
import { Game, Scale, WEBGL } from "phaser";
import { pauseGame, probeWebGL, setPauseHandlers, showWebGLVeil } from "@repo/embed";

import { sfx } from "./audio/sfx.ts";
import { BASE_H, BASE_W, GUESSED_VIEW } from "./config.ts";
import { createLunerfallPauseOverlay } from "./pause-overlay.ts";
import { BootScene } from "./scenes/boot-scene.ts";
import { installTestHooks } from "./sys/diag.ts";
import { GameScene } from "./scenes/game-scene.ts";
import { SelectScene } from "./scenes/select-scene.ts";

declare global {
  interface Window {
    __game?: Game;
  }
}

const config: Types.Core.GameConfig = {
  backgroundColor: "#05070b",
  parent: "game",
  pixelArt: true,
  roundPixels: true,
  scale: {
    autoCenter: Scale.CENTER_BOTH,
    height: BASE_H,
    mode: Scale.FIT,
    width: BASE_W,
  },
  scene: [BootScene, SelectScene, GameScene],
  type: WEBGL,
};

const webgl = probeWebGL();

if (!webgl.ok) {
  showWebGLVeil(webgl);
  throw new Error(`WebGL unavailable: ${webgl.reason}`);
}

const game = new Game(config);

game.canvas.addEventListener("webglcontextlost", () => {
  console.error("WebGL context lost");
  showWebGLVeil(
    { blocked: false, ok: false, reason: "context lost" },
    "The browser stopped the graphics (usually low memory).",
  );
});

window.__game = game;

installTestHooks(game);

const params = new URLSearchParams(window.location.search);

if (params.has("trailer")) {
  void (async () => {
    const m = await import("./trailer/trailer-director.ts");
    m.initTrailer(game);
  })();
}

const activeGame = () => {
  const scene = game.scene.getScene("game");

  return game.scene.isActive("game") && scene instanceof GameScene ? scene : null;
};

let froze = false;

const pauseOverlay = createLunerfallPauseOverlay(() => {
  const scene = activeGame();

  if (!scene || scene.over) {
    return null;
  }

  return scene.isOnline()
    ? {
        act: () => {
          scene.leaveOnline();
        },
        label: scene.isVersus() || !scene.alone ? "LEAVE" : "END RUN",
      }
    : {
        act: () => {
          scene.forfeit();
        },
        label: "END RUN",
      };
});

const pauseIfAlone = () => {
  const scene = activeGame();

  if (scene && !scene.isOnline() && !scene.over && !params.has("trailer")) {
    pauseGame();
  }
};

window.addEventListener("blur", pauseIfAlone);

window
  .matchMedia("(orientation: portrait) and (pointer: coarse)")
  .addEventListener("change", (turned) => {
    if (turned.matches) {
      pauseIfAlone();
    } else if (GUESSED_VIEW && !activeGame()) {
      window.location.reload();
    }
  });

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pauseIfAlone();
  }
});

setPauseHandlers({
  escapePauses: () => {
    const scene = activeGame();

    return scene !== null && !scene.isVersus() && !scene.over;
  },
  onPause: () => {
    sfx.setPaused(true);
    activeGame()?.setControlsPaused(true);
    pauseOverlay.show();

    if (activeGame()?.isOnline() === true) {
      return;
    }

    froze = true;
    game.loop.sleep();
  },
  onResume: () => {
    sfx.setPaused(false);
    activeGame()?.setControlsPaused(false);
    pauseOverlay.hide();

    if (!froze) {
      return;
    }

    froze = false;
    game.loop.wake();
  },
});
