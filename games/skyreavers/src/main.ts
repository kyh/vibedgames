import {
  notifyGameStarted,
  pauseGame,
  probeWebGL,
  setPauseHandlers,
  showWebGLVeil,
} from "@repo/embed";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";
import "@fontsource/russo-one/400.css";
import * as THREE from "three";

import { isMuted, play, setAudioPaused, setDrone, setMuted, unlockAudio } from "./audio/sfx.ts";
import { Game } from "./game.ts";
import type { Diagnostics } from "./game.ts";
import { IS_TOUCH, Input } from "./input.ts";
import { CREW_MAX, joinRoom } from "./net/session.ts";
import { pauseOverlay, setPauseOnline } from "./pause-overlay.ts";
import { Stage } from "./render/scene.ts";
import { HANGAR, LEVELS, SPECIALS } from "./sim/planes.ts";
import { CINEMATIC, Hud } from "./ui/hud.ts";
import { Menu } from "./ui/menu.ts";

const stored = (key: string) => {
  try {
    return window.localStorage.getItem(`skyreavers:${key}`);
  } catch {
    return null;
  }
};

const store = (key: string, value: string) => {
  try {
    window.localStorage.setItem(`skyreavers:${key}`, value);
  } catch {
    // WARNING: storage can be refused (private mode); choices then last for this visit only.
  }
};

const pick = (key: string, max: number, fallback: number) => {
  const n = Number(
    new URLSearchParams(window.location.search).get(key) ?? stored(key) ?? Number.NaN,
  );

  return Number.isInteger(n) && n >= 0 && n < max ? n : fallback;
};

const HANDLES = [
  "Rook",
  "Gale",
  "Spike",
  "Rivet",
  "Brass",
  "Talon",
  "Cinder",
  "Hex",
  "Jinx",
  "Vulture",
  "Kite",
  "Scrap",
];

const savedName = () => {
  const name = stored("name");

  if (name !== null && name !== "") {
    return name;
  }

  const made = `${HANDLES[Math.floor(Math.random() * HANDLES.length)] ?? "Ace"}${Math.floor(Math.random() * 90 + 10)}`;
  store("name", made);

  return made;
};

const container = document.querySelector<HTMLElement>("#game");
const ui = document.querySelector<HTMLElement>("#ui");

if (!container || !ui) {
  throw new Error("missing #game or #ui");
}

const webgl = probeWebGL();

if (!webgl.ok) {
  showWebGLVeil(webgl);
  throw new Error(`WebGL unavailable: ${webgl.reason}`);
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });

renderer.outputColorSpace = THREE.SRGBColorSpace;

container.append(renderer.domElement);

renderer.domElement.addEventListener("webglcontextlost", () => {
  showWebGLVeil(
    { blocked: false, ok: false, reason: "context lost" },
    "The browser stopped the graphics (usually low memory).",
  );
});

await document.fonts.load("400 40px 'Russo One'").catch(() => null);

const playtest = isPlaytestRequested();
const params = new URLSearchParams(window.location.search);
const roomParam = params.get("room");
const stage = new Stage(renderer);
const input = new Input(container);
const hud = new Hud(container);

hud.touch = IS_TOUCH;

const options = {
  level: pick("level", LEVELS.length, 1),
  name: savedName(),
  plane: pick("plane", HANGAR.length, 0),
  sensitivity: pick("handling", 3, 1),
  sky: pick("sky", 5, 0),
  special: pick("special", SPECIALS.length, 0),
};

input.sensitivity = options.sensitivity;

const game = new Game(stage, input, options);

game.autopilot = params.has("auto");

let paused = false;

const begin = () => {
  if (game.mode !== "title") {
    return;
  }

  unlockAudio();
  play("click");
  const level = LEVELS[options.level]?.name.toLowerCase() ?? "raider";

  const client = joinRoom({
    fallbackMs: 4000,
    maxPlayers: CREW_MAX,
    offline: playtest,
    onEvent: (event, payload, from) => {
      game.onEvent(event, payload, from);
    },
    room: roomParam === null || roomParam === "" ? `skyreavers-${level}` : roomParam,
  });

  game.attach(client);
  menu.show("flight");
  notifyGameStarted();
};

const menu = new Menu(ui, {
  click: () => {
    unlockAudio();
    play("rack", 0.8);
  },
  level: options.level,
  mute: { get: isMuted, set: setMuted },
  name: options.name,
  onAgain: () => {
    play("click");
    game.again();
  },
  onHangar: () => {
    play("click");
    game.leave();
    menu.show("title");
  },
  onLevel: (i) => {
    options.level = i;
    store("level", String(i));
  },
  onName: (name) => {
    options.name = name;
    store("name", name);
  },
  onPause: () => {
    pauseGame();
  },
  onPlane: (i) => {
    options.plane = i;
    store("plane", String(i));
  },
  onPlay: begin,
  onSky: (i) => {
    options.sky = i;
    store("sky", String(i));
  },
  onSpecial: (i) => {
    options.special = i;
    store("special", String(i));
  },
  plane: options.plane,
  sky: options.sky,
  special: options.special,
});

const resize = () => {
  const ratio = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 2 : 1.75);
  stage.resize(window.innerWidth, window.innerHeight, ratio);
  hud.resize(window.innerWidth, window.innerHeight, ratio);
};

resize();

window.addEventListener("resize", resize);

window.addEventListener("pointerdown", () => {
  unlockAudio();
});

const titleKey = (event: KeyboardEvent) => {
  if (event.code === "Enter" || event.code === "NumpadEnter") {
    event.preventDefault();
    begin();
  } else if (event.code === "ArrowLeft" || event.code === "KeyA") {
    menu.setPlane((menu.plane + HANGAR.length - 1) % HANGAR.length);
    play("rack", 0.7);
  } else if (event.code === "ArrowRight" || event.code === "KeyD") {
    menu.setPlane((menu.plane + 1) % HANGAR.length);
    play("rack", 0.7);
  } else if (/^Digit[1-4]$/u.test(event.code) || event.code === "KeyC") {
    menu.setSpecial(event.code === "KeyC" ? (menu.special + 1) % 4 : Number(event.code.at(-1)) - 1);
    play("rack", 0.7);
  }
};

window.addEventListener("keydown", (event) => {
  unlockAudio();

  if (event.repeat || paused || menu.mediaOpen || event.target instanceof HTMLInputElement) {
    return;
  }

  if (event.code === "KeyV") {
    menu.cycleSky();

    return;
  }

  if (game.mode === "title") {
    titleKey(event);
  } else if (game.hudState().results && (event.code === "Enter" || event.code === "NumpadEnter")) {
    game.again();
  } else if (game.hudState().results && event.code === "KeyG") {
    game.leave();
    menu.show("title");
  }
});

setPauseHandlers({
  onPause: () => {
    setPauseOnline(game.mode !== "title" && game.client?.connectionStatus !== "offline");
    pauseOverlay.show();
    paused = true;
    input.enabled = false;
    input.clear();
    setAudioPaused(true);
    game.setFrozen(true);
  },
  onResume: () => {
    pauseOverlay.hide();
    paused = false;
    input.enabled = true;
    setAudioPaused(false);
    game.setFrozen(false);
  },
});

window.addEventListener("pagehide", () => {
  game.saveSeat();
});

document.addEventListener("visibilitychange", () => {
  setAudioPaused(document.hidden || paused);

  if (document.hidden) {
    setDrone(false, 0, false);
    game.saveSeat();

    if (game.mode !== "title" && game.client?.connectionStatus === "offline") {
      pauseGame();
    }
  }
});

const timer = new THREE.Timer();
let beatAt = performance.now();
let frameCount = 0;

let diag: Diagnostics & {
  frame: number;
  complete: boolean;
  player: { x: number; y: number; z: number } | null;
  auto: string[];
} = {
  ...game.diagnostics(),
  auto: [],
  complete: false,
  frame: 0,
  player: null,
};

const blankFrame = () => input.read(0);

setInterval(() => {
  const now = performance.now();
  const gap = Math.min(1.5, (now - beatAt) / 1000);
  beatAt = now;

  if (
    document.hidden &&
    game.client?.isHost === true &&
    game.alone &&
    game.mode !== "title" &&
    !(paused && game.frozen)
  ) {
    game.frame(gap, { ...blankFrame(), fire: false, special: false });
  }
}, 250);

renderer.setAnimationLoop((time) => {
  beatAt = performance.now();
  timer.update(time);
  const dt = timer.getDelta();
  const frame = input.read(dt);

  if (game.mode === "title" && !menu.mediaOpen && input.padConfirm()) {
    begin();
  }

  if (!(paused && game.frozen)) {
    game.frame(dt, frame);
  }

  frameCount += 1;

  if (game.mode === "title") {
    hud.clear();
  } else {
    const state = game.hudState();
    hud.draw(state);
    ui.toggleAttribute("data-cinematic", CINEMATIC.has(state.phase));

    if (state.results) {
      menu.setAgainLabel(state.host);
      menu.show("results");
    } else {
      menu.show("flight");
    }
  }

  const d = game.diagnostics();
  diag = {
    ...d,
    auto: game.advice(),
    complete: d.phase === "won" || d.phase === "lost",
    frame: frameCount,
    player: d.me ? { x: d.me.x, y: d.me.y, z: d.me.z } : null,
  };
});

publishDiagnostics(() => diag);

if (import.meta.env.DEV || playtest) {
  publishTestHooks({
    seed: () => {
      game.again();
    },
    setState: (name) => {
      if (name === "active-play") {
        begin();

        return { state: name };
      }

      const digit = /^stage-(?<n>\d)$/u.exec(name)?.groups?.n;

      if (digit !== undefined) {
        begin();
        const n = Number(digit);

        const tryJump = () => {
          if (!game.jumpTo(n)) {
            window.setTimeout(tryJump, 200);
          }
        };

        tryJump();
      }

      return digit === undefined ? undefined : { state: name };
    },
  });

  publishPlaytest<typeof diag>({
    goal: [
      "A co-op air raid flown from behind the plane. Break three patrol waves of enemy fighters, knock out three flak batteries on floating fortresses, then destroy the four engines and the core of the Dreadnought airship.",
      "Enemy fire and collisions cost hp; at 0 hp you lose a plane, and with none left you sit out until the next sector. game.target is the current objective; game.auto lists the keys a simple pilot would hold now.",
      "Use 'play' most of the time: it steers at the target, fires when aligned and pursues when far.",
    ].join(" "),
    minDisplacement: 20,
    move: {
      cruise: { description: "Fly straight ahead without firing", keys: [] },
      play: {
        description: "Fly at the target, shoot when it is in the sights, pursue when far",
        reflex: (d) => ({ keys: d?.auto ?? [] }),
      },
    },
  });
}

if (playtest || params.has("play")) {
  begin();
}
