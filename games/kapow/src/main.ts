import { notifyGameStarted, probeWebGL, setPauseHandlers, showWebGLVeil } from "@repo/embed";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";
import "@fontsource/bangers/400.css";
import * as THREE from "three";

import { isMuted, playClick, setAudioPaused, setMuted, unlockAudio } from "./audio/sfx.ts";
import { Game } from "./game.ts";
import type { GameDiagnostics } from "./game.ts";
import { IS_TOUCH, Input } from "./input.ts";
import { joinRoom } from "./net/session.ts";
import { pauseOverlay } from "./pause-overlay.ts";
import { SKINS } from "./render/characters.ts";
import { Stage } from "./render/stage.ts";
import { FALLBACK_MS, MAX_PEOPLE, ROOM_ID } from "./shared/constants.ts";
import { Hud } from "./ui/hud.ts";

const SKIN_KEY = "kapow:skin";
const NAME_KEY = "kapow:name";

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

const HANDLES = [
  "Boom",
  "Fizzy",
  "Wick",
  "Kaboom",
  "Sparky",
  "Dyna",
  "Pop",
  "Bang",
  "Puff",
  "Zing",
];

const savedName = () => {
  const name = stored(NAME_KEY);

  if (name !== null && name !== "") {
    return name;
  }

  const made = `${HANDLES[Math.floor(Math.random() * HANDLES.length)] ?? "Kid"}${Math.floor(Math.random() * 90 + 10)}`;
  store(NAME_KEY, made);

  return made;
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

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });

container.append(renderer.domElement);

renderer.domElement.addEventListener("webglcontextlost", () => {
  showWebGLVeil(
    { blocked: false, ok: false, reason: "context lost" },
    "The browser stopped the graphics (usually low memory).",
  );
});

await document.fonts.load("400 40px 'Bangers'").catch(() => null);

const playtest = isPlaytestRequested();
const params = new URLSearchParams(window.location.search);
const autoStart = playtest || params.has("play");
const roomParam = params.get("room");

let game: Game | null = null;

const client = joinRoom({
  fallbackMs: FALLBACK_MS,
  maxPlayers: MAX_PEOPLE,
  offline: playtest,
  onEvent: (event, payload, from) => {
    game?.onRoomEvent(event, payload, from);
  },
  room: roomParam === null || roomParam === "" ? ROOM_ID : roomParam,
});

const input = new Input();
const startSkin = Number(stored(SKIN_KEY) ?? Number.NaN);

const hud = new Hud({
  onAgain: () => {
    playClick();
    game?.again();
    notifyGameStarted();
  },
  onCycle: (step) => {
    game?.cycleSkin(step);
    hud.setPickName(game?.skinName ?? "");
    store(SKIN_KEY, String(game?.currentSkin ?? 0));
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
  onPlay: () => {
    begin();
  },
});

const stage = new Stage(renderer);

game = new Game(stage, client, input, hud, {
  name: savedName(),
  skin:
    Number.isInteger(startSkin) && startSkin >= 0 && startSkin < SKINS
      ? startSkin
      : Math.floor(Math.random() * SKINS),
});

hud.setPickName(game.skinName);

game.autopilot = params.has("auto");

hud.showTitle(true);

input.setTouchVisible(false);

const begin = () => {
  if (game === null || game.playing) {
    return;
  }

  unlockAudio();
  playClick();
  hud.showTitle(false);
  hud.showGame(true);
  input.setTouchVisible(true);
  game.start();
  notifyGameStarted();
};

const resize = () => {
  const ratio = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 2 : 1.75);
  stage.resize(window.innerWidth, window.innerHeight, ratio);
};

resize();

window.addEventListener("resize", resize);

window.addEventListener("pointerdown", () => {
  unlockAudio();
});

window.addEventListener("keydown", (event) => {
  unlockAudio();

  if (event.repeat) {
    return;
  }

  if (game !== null && !game.playing) {
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      begin();
    } else if (event.code === "ArrowLeft" || event.code === "KeyA") {
      hud.setPickName((game.cycleSkin(-1), game.skinName));
    } else if (event.code === "ArrowRight" || event.code === "KeyD") {
      hud.setPickName((game.cycleSkin(1), game.skinName));
    }
  }
});

let paused = false;

setPauseHandlers({
  onPause: () => {
    pauseOverlay.show();
    paused = true;
    input.enabled = false;
    input.clear();
    setAudioPaused(true);
  },
  onResume: () => {
    pauseOverlay.hide();
    paused = false;
    input.enabled = true;
    setAudioPaused(false);
  },
});

document.addEventListener("visibilitychange", () => {
  setAudioPaused(document.hidden || paused);
});

if (autoStart) {
  begin();
}

type Diagnostics = GameDiagnostics & {
  paused: boolean;
  auto: { dx: number; dy: number; bomb: boolean };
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
    auto: g.advice(),
    complete: d.phase === "results" || d.phase === "won" || d.phase === "dead",
    frame,
    paused,
    player: d.me ? { x: d.me.x, z: d.me.y } : null,
    score: d.me ? d.me.kills * 10 + (d.me.alive ? 1 : 0) : 0,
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

  if (document.hidden && client.isHost && client.connectionStatus === "connected") {
    game?.frame(gap);
  }
}, 250);

renderer.setAnimationLoop((time) => {
  beatAt = performance.now();
  timer.update(time);
  input.update();

  if (game !== null && !game.playing && input.confirm()) {
    begin();
  }

  if (game !== null && !game.playing) {
    const step = input.cycle();

    if (step !== 0) {
      game.cycleSkin(step);
      hud.setPickName(game.skinName);
    }
  }

  game?.frame(timer.getDelta());

  frame += 1;

  if (game !== null) {
    diag = snapshot(game);
  }
});

const KEY = new Map([
  ["-1,0", "ArrowLeft"],
  ["0,-1", "ArrowUp"],
  ["0,1", "ArrowDown"],
  ["1,0", "ArrowRight"],
]);

if (import.meta.env.DEV || playtest) {
  publishTestHooks({
    seed: () => {
      game?.restartForTest();
    },
    setState: (name) => {
      const supported = name === "active-play";

      if (supported) {
        begin();
      }

      return supported ? { state: name } : undefined;
    },
  });

  publishPlaytest<Diagnostics>({
    goal: [
      "A bomb battle royale on a grid: you are one of many kids, one life each, last one standing wins.",
      "Space sets a bomb at your feet; it blows up in a cross after 2.4 s and knocks out anyone in it, you included. Red dotted tiles show where set bombs will reach.",
      "Pink blocks start falling from the edge after about 38 s; being under one knocks you out, so drift to the middle over time.",
      "game.inDanger is true when your tile is in a coming blast. game.auto is a suggested move from a bot brain (dx, dy, bomb).",
      "Use 'play' most of the time: it follows the suggestion, bombs crates and rivals, and runs from blasts. Use 'hold' only to watch.",
    ].join(" "),
    minDisplacement: 1,
    move: {
      hold: { description: "Stand still", reflex: () => ({ keys: [] }) },
      play: {
        description:
          "Play like a decent player: open crates, grab pick-ups, bomb rivals, run from blasts",
        reflex: (d) => {
          if (!d || d.phase !== "playing") {
            return { keys: [] };
          }

          const keys: string[] = [];
          const key = KEY.get(`${d.auto.dx},${d.auto.dy}`);

          if (key !== undefined) {
            keys.push(key);
          }

          if (d.auto.bomb) {
            keys.push("Space");
          }

          return { keys };
        },
      },
    },
  });
}

if (import.meta.env.DEV) {
  Object.assign(window, { __kapow: { client, game, stage } });
}
