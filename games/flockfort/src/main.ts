import {
  inPage,
  isEmbedded,
  nextPaint,
  notifyGameStarted,
  readStored,
  requireWebGL,
  setPauseHandlers,
  watchContextLoss,
  writeStored,
} from "@repo/embed";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";
import "@fontsource/baloo-2/600.css";
import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import { MultiplayerClient } from "@vibedgames/multiplayer";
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
import { whenIdle } from "./later.ts";
import { pauseOverlay, setSolo } from "./pause-overlay.ts";
import { Stage } from "./render/stage.ts";
import { View } from "./render/view.ts";
import { COATS, FURS, SHEEP_BREEDS, WOLF_BREEDS, sheepBreed, wolfBreed } from "./shared/breeds.ts";
import type { Picks } from "./shared/breeds.ts";
import { FALLBACK_MS, ROOM_ID, SEATS } from "./shared/constants.ts";
import { Hud } from "./ui/hud.ts";
import { Studio } from "./ui/portraits.ts";

const PICKS_KEY = "flockfort:picks";
const NAME_KEY = "flockfort:name";
const SEAT_KEY = "flockfort:seat";
const AWAY_MS = 1500;

const FIRST = ["Woolly", "Clover", "Button", "Pom", "Fluff", "Barley", "Tansy", "Mop"];

const savedName = () => {
  const name = readStored(NAME_KEY);

  if (name !== null && name !== "") {
    return name;
  }

  const given = FIRST[Math.floor(Math.random() * FIRST.length)] ?? "Woolly";
  writeStored(NAME_KEY, given);

  return given;
};

const some = (n: number) => Math.floor(Math.random() * n);

const savedPicks = () => {
  const [sheep = "", coat = "", wolf = "", fur = ""] = (readStored(PICKS_KEY) ?? "").split(",");

  if (sheep === "") {
    return {
      coat: some(COATS),
      fur: some(FURS),
      sheep: SHEEP_BREEDS[some(SHEEP_BREEDS.length)] ?? "mason",
      wolf: WOLF_BREEDS[some(WOLF_BREEDS.length)] ?? "brute",
    } satisfies Picks;
  }

  return {
    coat: (Number(coat) || 0) % COATS,
    fur: (Number(fur) || 0) % FURS,
    sheep: sheepBreed(sheep),
    wolf: wolfBreed(wolf),
  } satisfies Picks;
};

const container = document.querySelector<HTMLElement>("#game");

if (!container) {
  throw new Error("missing #game container");
}

requireWebGL();

document.body.classList.toggle("touch", IS_TOUCH);

document.body.classList.toggle("embedded", isEmbedded());

const renderer = new THREE.WebGLRenderer({
  alpha: false,
  antialias: true,
  powerPreference: "high-performance",
  stencil: true,
});

container.append(renderer.domElement);

watchContextLoss(renderer.domElement);

await Promise.all([
  document.fonts.load("700 40px 'Baloo 2'", "Play").catch(() => null),
  document.fonts.load("800 40px 'Baloo 2'", "Flockfort").catch(() => null),
]);

const nameField = inPage(".name", HTMLInputElement);

if (nameField.value.trim() === "") {
  nameField.value = savedName();
}

await nextPaint();

const playtest = isPlaytestRequested();
const params = new URLSearchParams(window.location.search);
const roomParam = params.get("room");
let game: Game | null = null;

const join = () =>
  new MultiplayerClient({
    fallbackMs: FALLBACK_MS,
    maxPlayers: SEATS,
    offline: isPlaytestRequested(),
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
const name = nameField.value;

writeStored(NAME_KEY, name.trim());

const picks = savedPicks();

const studio = new Studio(renderer);

const hud = new Hud(studio, name, picks, {
  onCommand: (id) => {
    input.command(id);
  },
  onName: (text) => {
    game?.setName(text);
    writeStored(NAME_KEY, text.trim());
  },
  onDone: () => {
    begin();
  },
  onPick: (chosen) => {
    game?.choose(chosen);
    const { coat, fur, sheep, wolf } = chosen;
    writeStored(PICKS_KEY, [sheep, coat, wolf, fur].join(","));
  },
  onPlay: () => {
    unlockAudio();
    playClick();
    pick();
  },
  onRepick: () => {
    playClick();
    hud.picker.show(true);
  },
  onSlot: (slot) => {
    input.pick(slot);
  },
  onStep: (team) => {
    if (game) {
      game.picking = team;
      hud.showPicking(team !== null);
    }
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

const view: View = new View(stage, hud, (x, y) => {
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

game = new Game(view, client, input, hud, { name, picks, was: lastSeat() });

game.autopilot = params.has("auto");

hud.showTitle(true);

input.setTouchVisible(false);

const pick = () => {
  if (game === null || game.playing) {
    return;
  }

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  hud.picker.show(false);
};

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
    pick();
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
    if (hud.picker.open) {
      hud.picker.advance();
    } else {
      pick();
    }
  }

  if (!away) {
    game.frame(timer.getDelta());
  }

  if (frame === 0) {
    container.hidden = false;
    hud.ready();
    whenIdle([...studio.jobs, ...view.jobs]);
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
