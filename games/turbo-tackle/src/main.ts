import {
  isEmbedded,
  notifyGameStarted,
  pauseGame,
  resumeGame,
  setPauseHandlers,
  showWebGLVeil,
} from "@repo/embed";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";

import { AudioEngine } from "./audio.ts";
import { Controls, keyCode } from "./controls.ts";
import { Scene } from "./render.ts";
import { REPLAY_START } from "./replay.ts";
import { GOAL_TIME, drivingInput, Match } from "./sim.ts";
import type { Difficulty, Sport } from "./sim.ts";
import { HEIGHT, MID_Y, WIDTH } from "./sport.ts";
import { setupTrailer } from "./trailer.ts";

const element = (id: string) => {
  const el = document.querySelector<HTMLElement>(`#${id}`);

  if (!el) {
    throw new Error(`Missing game element ${id}`);
  }

  return el;
};

const canvasContext = () => {
  const surface = document.querySelector<HTMLCanvasElement>("#hud");
  const context = surface?.getContext("2d");

  if (!context) {
    throw new Error("A canvas is required to play Turbo Tackle.");
  }

  context.imageSmoothingEnabled = false;

  return context;
};

const ctx = canvasContext();

document.body.classList.toggle("embedded", isEmbedded());

const audio = new AudioEngine();
const controls = new Controls(element("touch"), element("field"));
const sound = element("sound");
const expand = element("expand");
const pause = element("pause");
const field = element("field");
const camera = element("camera");
const status = element("status");
const step = 1 / 120;

type Screen = "courts" | "home" | "level" | "guide" | "playing" | "paused" | "final";

let sport: Sport = "soccer";
let twoPlayers = false;
const skip = element("skip");
let screen: Screen = "home";
let backTo: Screen = "home";
let game = new Match();
let scene: Scene | undefined;
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
let reduced = motion.matches;

const motionChange = (enabled: boolean) => {
  reduced = enabled;
  game.knockback = !enabled;
  scene?.motion(enabled);
  document.documentElement.classList.toggle("reduced-motion", enabled);
};

motion.addEventListener("change", (e) => {
  motionChange(e.matches);
});

const toggleCamera = (action: "track" | "wide" | "cycle") => {
  if (screen !== "playing" || !scene) {
    return;
  }

  const view = scene.toggleCamera(action);
  const next = { ball: "chase", chase: "wide", wide: "ball" };
  camera.setAttribute("aria-label", `Switch to ${next[view]} camera`);
  camera.classList.toggle("active", view === "wide");
  status.textContent = `${view} camera`;
};

let duo = false;
let frame = 0;
let previous = performance.now();
let elapsed = 0;
let frozen = false;
let menu: HTMLButtonElement[] = [];
let selected = 0;

const options = () => (screen === "paused" || screen === "final" ? "break" : screen);

const replayAvailable = () =>
  !reduced && game.phase === "goal" && game.phaseTime <= GOAL_TIME - REPLAY_START;

const show = (next: Screen) => {
  screen = next;
  const playing = next === "playing";

  const title =
    ["home", "courts", "level"].includes(next) || (next === "guide" && backTo === "home");

  element("home").hidden = !title;
  element("home").inert = next !== "home";
  element("overlay").hidden = playing || next === "home";
  field.hidden = title;
  camera.hidden = !playing;
  document.body.classList.toggle("celebrating", playing && game.phase === "goal");
  skip.hidden = !playing || !replayAvailable();
  document.body.classList.toggle("playing", playing);
  pause.hidden = !playing || (isEmbedded() && !document.fullscreenElement);
  const mode = duo ? "duo" : "solo";
  controls.setMode(playing ? mode : null);
  audio.setPlaying(playing);

  for (const id of ["guide", "level", "courts", "break"]) {
    element(id).hidden = options() !== id;
  }

  if (next === "paused" || next === "final") {
    const result = game.score[0] > game.score[1] ? "Blue wins!" : "Red wins!";
    element("score").textContent = game.score.join(" - ");
    element("headline").textContent = next === "paused" ? "Paused" : result;
    element("resume").hidden = next === "final";
    element("rematch").textContent = next === "final" ? "Rematch" : "Restart";
    element("rematch").classList.toggle("primary", next === "final");
    element("pause-help").hidden = next === "final";
  }

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  for (const button of menu) {
    button.classList.remove("selected");
  }

  menu = playing
    ? []
    : [...element(options()).querySelectorAll<HTMLButtonElement>("button:not([hidden])")];
  selected = Math.max(
    0,
    menu.findIndex((b) => b.classList.contains("primary")),
  );
  previous = performance.now();
};

const fullScreen = async () => {
  try {
    await (document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen({ navigationUI: "hide" }));
  } catch {
    // WARNING: Some browsers advertise fullscreen but deny it in embedded games.
    expand.hidden = true;
  }
};

const start = (two: boolean, difficulty: Difficulty, seed = Math.floor(Math.random() * 1e9)) => {
  game = new Match(difficulty, seed, sport);
  game.knockback = !reduced;

  if (!scene) {
    const canvas = document.querySelector<HTMLCanvasElement>("#world");

    if (!canvas?.getContext("webgl2", { alpha: false, antialias: false })) {
      showWebGLVeil({ blocked: false, ok: false, reason: "WebGL 2 required" });

      return;
    }

    canvas.addEventListener("webglcontextlost", () => {
      if (screen === "playing") {
        pauseGame();
      }

      showWebGLVeil({ blocked: false, ok: false, reason: "Graphics context lost" });
    });
    scene = new Scene(canvas, game);
    scene.motion(reduced);
  }

  scene.reset(game);
  frame = 0;
  elapsed = 0;
  duo = two;

  if (
    expand.hidden === false &&
    !document.fullscreenElement &&
    navigator.userActivation?.isActive
  ) {
    void fullScreen();
  }

  show("playing");
  resumeGame();
  notifyGameStarted();
  scene.draw(ctx, game, 0, duo);
  status.textContent = duo ? "Blue versus red" : "Blue versus CPU";
  audio.tick();
};

const guide = () => {
  backTo = screen;
  show("guide");
};

const back = () => {
  if (screen === "level") {
    show("courts");
  } else if (screen === "guide") {
    show(backTo);
  } else if (screen === "paused") {
    resumeGame();
  } else if (screen === "playing") {
    pauseGame();
  } else {
    show("home");
  }
};

const setSound = () => {
  sound.classList.toggle("muted", audio.muted);
  sound.setAttribute("aria-label", audio.muted ? "Unmute" : "Mute");
};

const toggleSound = () => {
  audio.toggle();
  setSound();
  audio.click();
};

setPauseHandlers({
  canResume: () => screen === "playing" || screen === "paused",
  escapePauses: () => screen === "playing",
  onPause: () => {
    if (screen === "playing") {
      show("paused");
    }
  },
  onResume: () => {
    if (screen === "paused") {
      show("playing");
    }
  },
});

element("solo").addEventListener("click", () => {
  twoPlayers = false;
  show("courts");
});

element("duo").addEventListener("click", () => {
  twoPlayers = true;
  show("courts");
});

const selectCourt = (choice: Sport) => () => {
  sport = choice;

  if (twoPlayers) {
    start(true, "normal");
  } else {
    element("objective").textContent = {
      basketball: "Shoot through the red hoop!",
      soccer: "Score in the red goal!",
      volleyball: "Land it on the red side!",
    }[choice];
    show("level");
  }
};

for (const choice of ["soccer", "basketball", "volleyball"] as const) {
  element(`play-${choice}`).addEventListener("click", selectCourt(choice));
}

const skipReplay = () => {
  if (game.phase === "goal" && skip.hidden === false) {
    game.phaseTime = 0;
    skip.hidden = true;
  }
};

skip.addEventListener("click", skipReplay);

element("help").addEventListener("click", guide);

element("pause-help").addEventListener("click", guide);

element("resume").addEventListener("click", resumeGame);

element("rematch").addEventListener("click", () => {
  start(duo, game.difficulty);
});

element("quit").addEventListener("click", () => {
  show("home");

  if (document.fullscreenElement) {
    void fullScreen();
  }
});

for (const button of document.querySelectorAll<HTMLButtonElement>(".back")) {
  button.addEventListener("click", back);
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-level]")) {
  const { level } = button.dataset;

  if (level === "easy" || level === "hard" || level === "normal") {
    button.addEventListener("click", () => {
      start(false, level);
    });
  }
}

pause.addEventListener("click", pauseGame);

camera.addEventListener("click", () => {
  toggleCamera("cycle");
});

sound.addEventListener("click", toggleSound);

expand.hidden = !document.fullscreenEnabled;

expand.addEventListener("click", () => {
  void fullScreen();
});

document.addEventListener("fullscreenchange", () => {
  const full = Boolean(document.fullscreenElement);
  document.body.classList.toggle("embedded", isEmbedded() && !full);
  expand.setAttribute("aria-label", full ? "Exit fullscreen" : "Fullscreen");
  pause.hidden = screen !== "playing" || (isEmbedded() && !full);

  if (!full && screen === "playing") {
    pauseGame();
  }
});

document.addEventListener(
  "click",
  (event) => {
    if (event.target instanceof Element && event.target.closest("button:not(#touch button)")) {
      audio.unlock();

      if (!event.target.closest("#sound")) {
        audio.click();
      }
    }
  },
  true,
);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && screen === "playing") {
    pauseGame();
  }
});

const navigate = (delta: number) => {
  if (!menu.length) {
    return;
  }

  menu[selected]?.classList.remove("selected");
  selected = (selected + menu.length + delta) % menu.length;
  const active = menu[selected];
  active?.classList.add("selected");
  active?.focus({ preventScroll: true });
};

const keys = (event: KeyboardEvent) => {
  const code = keyCode(event);

  if (event.repeat || event.ctrlKey || event.metaKey) {
    return;
  }

  if (code === "Escape") {
    if (["guide", "courts", "level", "final"].includes(screen)) {
      back();
    }

    return;
  }

  if (skip.hidden === false && ["Space", "Enter"].includes(code)) {
    event.preventDefault();
    skipReplay();

    return;
  }

  if (code === "KeyC") {
    toggleCamera("track");
  }

  if (["KeyV", "KeyT"].includes(code)) {
    toggleCamera("wide");
  }

  if (code === "KeyM") {
    toggleSound();
  }

  if (code === "KeyF" && expand.hidden === false) {
    void fullScreen();
  }

  if (screen === "playing") {
    return;
  }

  if (["ArrowDown", "ArrowRight"].includes(code)) {
    navigate(1);
  }

  if (["ArrowUp", "ArrowLeft"].includes(code)) {
    navigate(-1);
  }

  if (["Enter", "Space"].includes(code)) {
    event.preventDefault();
    event.stopPropagation();
    const active = document.activeElement;

    if (active instanceof HTMLButtonElement) {
      active.click();
    } else {
      menu[selected]?.click();
    }
  }
};

window.addEventListener(
  "keydown",
  (event) => {
    if (!trailer.dialog.open) {
      keys(event);
    }
  },
  true,
);

const pollPad = () => {
  controls.update();
  const { pad } = controls;

  if (!pad.connected) {
    return;
  }

  if (trailer.dialog.open) {
    if (pad.justPressed("b") || pad.justPressed("start")) {
      trailer.dialog.close();
    } else if (pad.justPressed("a")) {
      trailer.toggle();
    }

    return;
  }

  const matchButton = (button: string) =>
    controls.matchPressed(button, duo && (screen === "playing" || screen === "paused"));

  if (skip.hidden === false && matchButton("a")) {
    skipReplay();

    return;
  }

  if (matchButton("y")) {
    toggleCamera("track");
  }

  if (matchButton("lb")) {
    toggleCamera("wide");
  }

  if (matchButton("start")) {
    if (screen === "playing" || screen === "paused") {
      back();
    } else {
      menu[selected]?.click();
    }

    return;
  }

  if (screen === "playing") {
    return;
  }

  const move = controls.menuStep();

  if (move !== 0) {
    navigate(move);
  }

  if (pad.justPressed("a")) {
    menu[selected]?.click();
  }

  if (pad.justPressed("b")) {
    back();
  }
};

const simulate = (dt: number) => {
  if (!scene) {
    return;
  }

  elapsed += dt;

  while (elapsed >= step) {
    const before = game.phase === "kickoff" ? Math.ceil(game.phaseTime * 1.5) : 0;
    game.step(step, drivingInput(controls.read(0)), duo ? drivingInput(controls.read(1)) : null);

    if (reduced && game.phase === "goal" && game.phaseTime <= GOAL_TIME - REPLAY_START) {
      game.phaseTime = 0;
    }

    scene.tape.record(game);
    elapsed -= step;
    frame += 1;

    if (game.phase === "kickoff" && before !== Math.ceil(game.phaseTime * 1.5)) {
      audio.tick();
    }

    const live = !replayAvailable();

    for (const event of live ? game.events : []) {
      scene.event(event);
      audio.event(event);

      if (event.type === "goal" || event.type === "over") {
        status.textContent = `Blue ${game.score[0]}, Red ${game.score[1]}`;
      }
    }

    if (game.phase === "over") {
      pauseGame();
      show("final");
      break;
    }
  }

  document.body.classList.toggle("celebrating", game.phase === "goal");
  skip.hidden = !replayAvailable();
  audio.update(game.phase === "play" && (game.cars[0].boosting || (duo && game.cars[1].boosting)));
  scene.draw(ctx, game, dt, duo);

  for (const event of scene.echoes) {
    audio.event(event);
  }
};

const loop = (now: number) => {
  const dt = Math.max(0, Math.min(0.1, (now - previous) / 1000));
  previous = now;
  pollPad();

  if (screen === "playing" && !frozen) {
    simulate(dt);
  }

  requestAnimationFrame(loop);
};

publishDiagnostics(() => ({
  arena: { height: HEIGHT, width: WIDTH },
  ball: { ...game.ball },
  camera: scene?.view,
  complete: game.phase === "over",
  difficulty: game.difficulty,
  duo,
  effects: scene?.effects,
  frame,
  muted: audio.muted,
  opponent: { ...game.cars[1] },
  overtime: game.overtime,
  phase: game.phase,
  player: field.hidden === false ? { ...game.cars[0] } : null,
  sport: game.sport,
  phaseTime: game.phaseTime,
  score: game.score[0],
  scores: [...game.score],
  screen: trailer.dialog.open ? "trailer" : screen,
  time: game.time,
}));

if (import.meta.env.DEV || isPlaytestRequested()) {
  const setupAttack = (aerial: boolean) => {
    game.time = aerial ? 57 : 14;
    Object.assign(game.cars[0], {
      angle: aerial ? -0.32 : 0.12,
      canDash: aerial,
      vx: 121,
      vy: aerial ? -40 : 16,
      vz: aerial ? 86 : 0,
      x: WIDTH - 102,
      y: MID_Y + (aerial ? 30 : -21),
      z: aerial ? 10 : 0,
    });
    Object.assign(game.cars[1], {
      angle: -2.1,
      vx: -50,
      vy: -65,
      x: WIDTH - 18,
      y: MID_Y + (aerial ? 85 : -45),
    });
    Object.assign(game.ball, {
      vx: aerial ? 76 : 37,
      vy: aerial ? -25 : 4,
      vz: aerial ? 83 : 0,
      x: WIDTH - 60,
      y: MID_Y + (aerial ? 17 : -16),
      z: aerial ? 21 : 0,
    });
  };

  const setTestState = (name: string) => {
    if (name === "tick" && frozen && screen === "playing") {
      simulate(1 / 60);

      return true;
    }

    if (name === "soccer" || name === "volleyball" || name === "basketball") {
      sport = name;
      start(false, "normal", 31);

      return true;
    }

    if (!["active-play", "shot", "aerial", "breakaway", "overtime", "last-second"].includes(name)) {
      return false;
    }

    start(false, "normal", 31);
    game.phase = "play";
    game.phaseTime = 0;

    if (name === "aerial" || name === "breakaway") {
      setupAttack(name === "aerial");
    }

    if (name === "shot") {
      Object.assign(game.cars[1], { x: WIDTH - 301, y: MID_Y - 95 });
      Object.assign(game.cars[0], { vx: 136, x: WIDTH - 228 });
      game.ball.x = WIDTH - 182;
    }

    if (name === "last-second") {
      game.score[0] = 2;
    }

    if (name === "overtime" || name === "last-second") {
      game.time = 0.1;
    }

    scene?.draw(ctx, game, 0, false);

    return true;
  };

  publishTestHooks({
    seed: (n) => {
      start(duo, game.difficulty, n);
    },
    setPausedForScreenshot: (paused) => {
      frozen = paused;
    },
    setReducedMotion: motionChange,
    setState: (name) => (setTestState(name) ? { state: name } : undefined),
  });
  publishPlaytest({
    actions: {
      boost: { description: "Hold to accelerate or fly after jumping", keys: ["ShiftLeft"] },
      camera: { description: "Switch to ball cam or toggle free chase", keys: ["KeyC"] },
      jump: { description: "Jump, then jump again to dash", keys: ["Space"] },
      slide: { description: "Hold while turning to powerslide", keys: ["KeyE"] },
      wide: { description: "Toggle the default high diagonal view", keys: ["KeyV"] },
    },
    goal: "Steer blue to score in the red net, through the red hoop or on the other side of the volleyball net. Defend your half.",
    move: {
      down: { description: "Brake and reverse", keys: ["KeyS"] },
      left: { description: "Steer left", keys: ["KeyA"] },
      right: { description: "Steer right", keys: ["KeyD"] },
      up: { description: "Drive forward", keys: ["KeyW"] },
    },
  });
}

setSound();

show("home");

const trailer = setupTrailer();

requestAnimationFrame(loop);
