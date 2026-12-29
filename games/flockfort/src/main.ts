import { notifyGameStarted, probeWebGL, setPauseHandlers, showWebGLVeil } from "@repo/embed";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";
import "@fontsource/baloo-2/600.css";
import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import * as THREE from "three";

import {
  isMuted,
  playBoulder,
  playClick,
  setAudioPaused,
  setMuted,
  unlockAudio,
} from "./audio/sfx.ts";
import { Game } from "./game.ts";
import type { GameDiagnostics } from "./game.ts";
import { IS_TOUCH, Input } from "./input.ts";
import { joinRoom } from "./net/session.ts";
import { pauseOverlay, setSolo } from "./pause-overlay.ts";
import { stampsFor } from "./render/forts.ts";
import { loadModels } from "./render/models.ts";
import { COAT_NAMES } from "./render/palette.ts";
import { Stage } from "./render/stage.ts";
import { View } from "./render/view.ts";
import { FALLBACK_MS, ROOM_ID, SEATS } from "./shared/constants.ts";
import { Hud } from "./ui/hud.ts";
import { Studio } from "./ui/portraits.ts";

const LOOK_KEY = "flockfort:look";
const NAME_KEY = "flockfort:name";
const SEAT_KEY = "flockfort:seat";
const AWAY_MS = 1500;

const stored = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const store = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);

    return true;
  } catch {
    return false;
  }
};

const FIRST = ["Woolly", "Clover", "Button", "Pom", "Fluff", "Bramble", "Tansy", "Mop"];

const savedName = () => {
  const name = stored(NAME_KEY);

  if (name !== null && name !== "") {
    return name;
  }

  const given = FIRST[Math.floor(Math.random() * FIRST.length)] ?? "Woolly";
  store(NAME_KEY, given);

  return given;
};

const container = document.querySelector("#game");

if (!container) {
  throw new Error("missing #game container");
}

const webgl = probeWebGL();

if (!webgl.ok) {
  showWebGLVeil(webgl);
  throw new Error(`WebGL unavailable: ${webgl.reason}`);
}

document.body.classList.toggle("touch", IS_TOUCH);

const renderer = new THREE.WebGLRenderer({
  alpha: false,
  antialias: true,
  powerPreference: "high-performance",
});

container.append(renderer.domElement);

renderer.domElement.addEventListener("webglcontextlost", () => {
  showWebGLVeil(
    { blocked: false, ok: false, reason: "context lost" },
    "The browser stopped the graphics (usually low memory).",
  );
});

const [models] = await Promise.all([
  loadModels(),
  document.fonts.load("700 40px 'Baloo 2'").catch(() => null),
  document.fonts.load("800 40px 'Baloo 2'").catch(() => null),
]);

const playtest = isPlaytestRequested();
const params = new URLSearchParams(window.location.search);
const roomParam = params.get("room");
let game: Game | null = null;

const join = () =>
  joinRoom({
    fallbackMs: FALLBACK_MS,
    maxPlayers: SEATS,
    offline: playtest,
    onEvent: (event, payload, from) => {
      game?.onRoomEvent(event, payload, from);
    },
    room: roomParam === null || roomParam === "" ? ROOM_ID : roomParam,
  });

let client = join();

const lastSeat = () => {
  try {
    const seat = window.sessionStorage.getItem(SEAT_KEY) ?? "";
    window.sessionStorage.removeItem(SEAT_KEY);

    return seat;
  } catch {
    return "";
  }
};

window.addEventListener("pagehide", () => {
  try {
    window.sessionStorage.setItem(SEAT_KEY, client.playerId ?? "");
  } catch {
    paused = true;
  }
});

const input = new Input(renderer.domElement);
const stage = new Stage(renderer);
const stamps = stampsFor(models);
const name = savedName();
const savedLook = Number(stored(LOOK_KEY) ?? Number.NaN);

const look =
  Number.isInteger(savedLook) && savedLook >= 0 && savedLook < 8
    ? savedLook
    : Math.floor(Math.random() * 8);

const showLook = () => {
  const now = game?.currentLook ?? look;
  hud.setLook(`${COAT_NAMES[now] ?? "Poppy"} scarf`, now);
};

const studio = new Studio(renderer, models);

const hud = new Hud(studio, studio.pieces(stamps), name, {
  onCommand: (id) => {
    input.command(id);
  },
  onLook: (step) => {
    game?.cycleLook(step);
    store(LOOK_KEY, String(game?.currentLook ?? 0));
    showLook();
  },
  onName: (text) => {
    game?.setName(text);
    store(NAME_KEY, text.trim());
  },
  onPick: (slot) => {
    input.pick(slot);
  },
  onPlay: () => {
    begin();
  },
  sound: {
    get: isMuted,
    set: (muted) => {
      setMuted(muted);

      if (!muted) {
        unlockAudio();
      }
    },
  },
});

const view: View = new View(stage, models, stamps, hud, (x, y) => {
  playBoulder(view.ear(x, y));
});

const resize = () => {
  stage.resize(
    window.innerWidth,
    window.innerHeight,
    Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.75 : 2),
  );
};

resize();

window.addEventListener("resize", resize);

game = new Game(view, client, input, hud, { look, name, was: lastSeat() });

game.autopilot = params.has("auto");

showLook();

hud.showTitle(true);

input.setTouchVisible(false);

const begin = () => {
  if (game === null || game.playing) {
    return;
  }

  unlockAudio();
  playClick();

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  hud.showTitle(false);
  input.clear();
  input.setTouchVisible(true);
  game.start();
  notifyGameStarted();
};

window.addEventListener("pointerdown", () => {
  unlockAudio();
});

window.addEventListener("keydown", (event) => {
  unlockAudio();

  if (event.code === "Enter" && !event.repeat && game !== null && !game.playing) {
    event.preventDefault();
    begin();
  }
});

let paused = false;

setPauseHandlers({
  onPause: () => {
    setSolo(game?.solo ?? false);
    game?.hold(true);
    pauseOverlay.show();
    paused = true;
    input.enabled = false;
    input.clear();
    setAudioPaused(true);
  },
  onResume: () => {
    pauseOverlay.hide();
    game?.hold(false);
    paused = false;
    input.enabled = true;
    setAudioPaused(false);
  },
});

let hiddenAt = 0;
let away = false;

document.addEventListener("visibilitychange", () => {
  setAudioPaused(document.hidden || paused);
  hiddenAt = performance.now();

  if (!document.hidden && away) {
    away = false;
    client = join();
    game?.rejoin(client);
  }
});

if (playtest || params.has("play")) {
  begin();
}

type Diagnostics = GameDiagnostics & {
  paused: boolean;
  frame: number;
  score: number;
  complete: boolean;
  player: { x: number; z: number } | null;
};

let frame = 0;

const snapshot = (g: Game) => {
  const d = g.diagnostics();

  return {
    ...d,
    complete: d.phase === "results",
    frame,
    paused,
    player: d.me ? { x: d.me.x, z: d.me.y } : null,
    score: Math.floor(d.me?.gold ?? 0),
  } satisfies Diagnostics;
};

let diag: Diagnostics = snapshot(game);

publishDiagnostics(() => diag);

const timer = new THREE.Timer();
let beatAt = performance.now();

setInterval(() => {
  const now = performance.now();
  const gap = Math.min(1.5, (now - beatAt) / 1000);
  beatAt = now;

  if (!document.hidden || away || client.connectionStatus !== "connected") {
    return;
  }

  if (game?.hostsOthers && now - hiddenAt > AWAY_MS) {
    away = true;
    client.destroy();

    return;
  }

  game?.frame(gap);
}, 250);

renderer.setAnimationLoop((time) => {
  beatAt = performance.now();
  timer.update(time);
  input.update();

  if (game === null) {
    return;
  }

  if (!game.playing && input.confirm()) {
    begin();
  }

  if (!away) {
    game.frame(timer.getDelta());
  }

  frame += 1;
  diag = snapshot(game);
});

if (import.meta.env.DEV || playtest) {
  publishTestHooks({
    seed: () => {
      game?.restart();
    },
    setState: (state) => {
      const known = state === "active-play" || state === "wolf";

      if (known) {
        begin();
        game?.restart(state);
      }

      return known ? { state } : undefined;
    },
  });

  publishPlaytest<Diagnostics>({
    actions: {
      act: { description: "Build in front of you, or bite if you are a wolf", keys: ["KeyF"] },
      leap: { description: "Leap over a wall", keys: ["Space"] },
    },
    goal: [
      "Six sheep against three wolves on a tile grid. A sheep fits a one-tile gap, a wolf needs two.",
      "As a sheep: build walls with one-tile gaps around you, stay away from wolves (threat is the distance to the nearest), and touch caught friends in the middle pen to free them.",
      "The flock wins if one sheep is free at the bell. As a wolf: bite through walls and catch everyone.",
    ].join(" "),
    minDisplacement: 1,
    move: {
      down: { description: "Walk down the screen", keys: ["KeyS"] },
      hold: { description: "Stand still", keys: [] },
      left: { description: "Walk left", keys: ["KeyA"] },
      right: { description: "Walk right", keys: ["KeyD"] },
      up: { description: "Walk up the screen", keys: ["KeyW"] },
    },
  });
}

if (import.meta.env.DEV) {
  Object.assign(window, { __flockfort: { client, game, stage, view } });
}
