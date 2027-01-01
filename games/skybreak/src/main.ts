import "./style.css";
import {
  isEmbedded,
  notifyGameStarted,
  pauseGame,
  resumeGame,
  setPauseHandlers,
} from "@repo/embed";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";
import { battleAudio, cue, isMuted, select, toggleMute, unlock } from "./audio.ts";
import {
  clearControls,
  flushTaps,
  playKeys,
  poll,
  pressKey,
  readInput,
  setupTouch,
} from "./controls.ts";
import { cpuInput } from "./cpu.ts";
import { iconButton, icon } from "./icons.ts";
import {
  home,
  howTo,
  levels,
  lobby,
  modeList,
  pausePanel,
  playTips,
  results,
  roomForm,
  setup,
  stageList,
  tag,
} from "./menus.ts";
import type { Setup } from "./menus.ts";
import { Duel } from "./online.ts";
import { Arena } from "./render.ts";
import { createMatch, step } from "./sim.ts";
import { heroes, neutral } from "./types.ts";
import type { Match, Mode, CombatEvent } from "./types.ts";

const byId = (id: string) => {
  const el = document.querySelector<HTMLElement>(`#${id}`);

  if (!el) {
    throw new Error(`Missing element ${id}`);
  }

  return el;
};

const surface = () => {
  const canvas = byId("arena");

  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new TypeError("Missing canvas");
  }

  const ctx = canvas.getContext("2d", { alpha: false });

  if (!ctx) {
    throw new Error("Canvas 2D required");
  }

  const scale = Math.min(devicePixelRatio || 1, 1.6);
  canvas.width = 1280 * scale;
  canvas.height = 720 * scale;
  ctx.scale(scale, scale);

  return ctx;
};

const pen = surface();
const app = byId("app");
const toolbar = byId("toolbar");
const hud = byId("hud");
const menu = byId("menu");
const dialog = document.querySelector("dialog");

if (!dialog) {
  throw new Error("Missing modal");
}

const modal = dialog;

const settings: Setup = {
  editing: 0,
  fighters: ["kiro", "bao"],
  level: "normal",
  mode: "solo",
  stage: "summit",
};

type Screen = "home" | "setup" | "play";

type Overlay = "pause" | "guide" | "lobby" | "room" | "result" | "";

let screen: Screen = "home";
let overlay: Overlay = "";
let duel: Duel | null = null;
let lobbyKey = "";
let match: Match | null = null;
let arena = new Arena();
let countdown = 0;
let end = 0;
let paused = false;
let frame = 0;
let frozen = false;
let lastTime = 0;
let elapsed = 0;

const soundButton = () => {
  const muted = isMuted();

  return iconButton("sound", muted ? "muted" : "sound", muted ? "Unmute" : "Mute");
};

const renderBar = () => {
  if (screen === "play") {
    toolbar.innerHTML =
      !isEmbedded() && matchMedia("(any-pointer: coarse)").matches
        ? iconButton("pause", "pause", "Pause")
        : "";

    return;
  }

  const full = document.fullscreenElement;

  const expand = document.fullscreenEnabled
    ? iconButton("full", full ? "shrink" : "expand", full ? "Exit fullscreen" : "Fullscreen")
    : "";

  toolbar.innerHTML = soundButton() + expand;
};

document.addEventListener("fullscreenchange", renderBar);

const setScreen = (next: Screen) => {
  screen = next;
  app.dataset.screen = screen;
  renderBar();

  if (screen === "home") {
    menu.innerHTML = home();
    menu.querySelector(".mode")?.classList.add("active");
  } else {
    menu.innerHTML = screen === "setup" ? setup(settings) : "";
  }
};

const panel = (type: Overlay, body: string, closable = true) => {
  overlay = type;
  modal.innerHTML = `<div class="panel">${closable ? iconButton("close", "close", "Close") : ""}${body}</div>`;

  if (!modal.open) {
    modal.showModal();
  }

  modal.querySelector<HTMLElement>(".primary,.secondary")?.focus({ preventScroll: true });
};

const hidePanel = () => {
  overlay = "";
  modal.close();
  modal.innerHTML = "";
  clearControls();
};

const leave = (to: Screen) => {
  duel?.close();
  duel = null;
  match = null;
  end = 0;

  if (paused) {
    resumeGame();
  }

  paused = false;
  hidePanel();
  battleAudio(false);
  settings.editing = 0;
  setScreen(to);
};

const battle = (m: Match, time: number) => {
  if (paused) {
    resumeGame();
  }

  paused = false;
  hidePanel();
  setScreen("play");
  app.className = m.stage;
  hud.className = "";
  hud.innerHTML = playTips(settings.mode, poll()[0]?.connected ?? false);

  arena = new Arena();
  match = m;
  end = 0;
  countdown = time;
  battleAudio(true);
  notifyGameStarted();
};

const start = () => {
  if (settings.mode === "online") {
    panel("room", roomForm());

    return;
  }

  const training = settings.mode === "training";
  battle(createMatch(...settings.fighters, settings.stage, training), training ? 0 : 180);
};

const hostOrJoin = (code?: string) => {
  duel?.close();
  duel = new Duel(settings.fighters[0], code, settings.stage);
  lobbyKey = "";
  updateLobby(duel);
};

const updateLobby = (room: Duel) => {
  const key = room.status;

  if (lobbyKey === key) {
    return;
  }

  lobbyKey = key;
  panel("lobby", lobby(room.code, room.side === 1, key === "waiting", room.message));
};

const showResult = () => {
  if (!match || match.winner === null) {
    return;
  }

  const p = match.winner;
  const winner = p === "draw" ? null : match.fighters[p].hero;
  let label = p === "draw" ? "" : tag(settings.mode, p);

  if (duel) {
    label = duel.side === p ? "Your fighter" : "Rival";
  }

  panel("result", results(winner, label, duel?.voted ?? false, duel?.rivalVoted ?? false), false);
};

const pauseMenu = () => {
  panel("pause", soundButton() + pausePanel(Boolean(duel)));
};

const back = () => {
  if (overlay === "guide" && paused) {
    pauseMenu();

    return;
  }

  if (overlay === "pause") {
    resumeGame();

    return;
  }

  if (overlay === "lobby") {
    leave("setup");

    return;
  }

  if (overlay === "result") {
    leave("home");

    return;
  }

  if (overlay) {
    hidePanel();

    return;
  }

  if (screen === "setup") {
    leave("home");

    return;
  }

  if (screen === "play") {
    pauseGame();
  }
};

modal.addEventListener("cancel", (e) => {
  e.preventDefault();
});

modal.addEventListener("submit", (e) => {
  e.preventDefault();

  if (e.target instanceof HTMLFormElement) {
    const code = e.target.elements.namedItem("code");

    if (code instanceof HTMLInputElement) {
      hostOrJoin(code.value.toUpperCase());
    }
  }
});

const choose = (mode: Mode) => {
  settings.mode = mode;
  leave("setup");
};

const configure = (action: string) => {
  const mode = modeList.find((m) => m === action);

  if (mode) {
    choose(mode);

    return;
  }

  const hero = heroes.find((h) => h === action);
  const level = levels.find((l) => l === action);
  const stage = stageList.find((s) => s === action);

  if (hero) {
    settings.fighters[settings.editing] = hero;
  }

  if (level) {
    settings.level = level;
  }

  if (stage) {
    settings.stage = stage;
  }

  if (action === "edit0" || action === "edit1") {
    settings.editing = action === "edit0" ? 0 : 1;
  }

  const focus = document.activeElement instanceof HTMLButtonElement;
  menu.innerHTML = setup(settings);

  if (focus) {
    menu.querySelector<HTMLElement>(`[data-action="${action}"]`)?.focus({ preventScroll: true });
  }
};

const changeSound = (button: HTMLElement) => {
  toggleMute();
  select();
  renderBar();

  if (overlay === "pause") {
    button.outerHTML = soundButton();
    modal.querySelector<HTMLElement>('[data-action="sound"]')?.focus();
  }
};

const activate = async (action: string, button: HTMLElement) => {
  unlock();

  if (action !== "sound") {
    select();
  }

  switch (action) {
    case "help": {
      panel("guide", howTo());
      break;
    }

    case "full": {
      try {
        await (document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen());
      } catch {
        button.hidden = true;
      }

      break;
    }

    case "sound": {
      changeSound(button);
      break;
    }

    case "close": {
      back();
      break;
    }

    case "home": {
      leave("home");
      break;
    }

    case "pick": {
      leave("setup");
      break;
    }

    case "start":
    case "restart": {
      start();
      break;
    }

    case "pause": {
      pauseGame();
      break;
    }

    case "host": {
      hostOrJoin();
      break;
    }

    case "copy": {
      if (duel) {
        try {
          await navigator.clipboard.writeText(duel.code);
          button.innerHTML = icon("check");
        } catch {
          button.title = "Select the code to copy it";
        }
      }

      break;
    }

    case "rematch": {
      if (duel) {
        duel.rematch();
        showResult();
      } else {
        start();
      }

      break;
    }

    default: {
      configure(action);
      break;
    }
  }
};

app.addEventListener("click", (e) => {
  if (!(e.target instanceof Element)) {
    return;
  }

  const b = e.target.closest("button");

  if (b?.dataset.action !== undefined) {
    void activate(b.dataset.action, b);
  }
});

const highlight = (el: Element) => {
  if (!el.classList.contains("mode") || el.classList.contains("active")) {
    return;
  }

  menu.querySelector(".active")?.classList.remove("active");
  el.classList.add("active");
  select(false);
};

for (const name of ["pointerover", "focusin"]) {
  menu.addEventListener(name, (e) => {
    if (e.target instanceof Element) {
      const b = e.target.closest("button");

      if (b) {
        highlight(b);
      }
    }
  });
}

const navigate = (direction: number) => {
  const container = overlay ? modal : menu;
  const buttons = [...container.querySelectorAll<HTMLElement>("button,input")];

  if (!buttons.length) {
    return;
  }

  let index =
    document.activeElement instanceof HTMLElement ? buttons.indexOf(document.activeElement) : -1;

  if (index < 0) {
    index = buttons.findIndex((b) => b.classList.contains("active"));
  }

  if (index < 0 && direction < 0) {
    index = 0;
  }

  const dest = buttons[(index + direction + buttons.length) % buttons.length];
  dest?.focus({ preventScroll: true });
};

const confirmSelection = () => {
  if (document.activeElement instanceof HTMLButtonElement) {
    document.activeElement.click();

    return;
  }

  const container = overlay ? modal : menu;
  container.querySelector<HTMLButtonElement>(".active, .primary")?.click();
};

const menuKey = (e: KeyboardEvent) => {
  if (e.code.startsWith("Arrow")) {
    e.preventDefault();
    navigate(e.code === "ArrowDown" || e.code === "ArrowRight" ? 1 : -1);
  }

  if (e.code === "Enter" || e.code === "Space") {
    e.preventDefault();

    if (!e.repeat) {
      confirmSelection();
    }
  }
};

window.addEventListener(
  "keydown",
  (e) => {
    unlock();

    if (e.code === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();

      if (!e.repeat) {
        back();
      }

      return;
    }

    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }

    if (screen === "play" && !overlay) {
      if (e.code === "KeyR" && match?.training === true && !e.repeat) {
        start();
      }

      if (playKeys.has(e.code) || e.code.startsWith("Numpad")) {
        e.preventDefault();

        if (!e.repeat) {
          pressKey(e.code);
        }
      }

      return;
    }

    menuKey(e);
  },
  true,
);

setPauseHandlers({
  escapePauses: () => false,
  onPause() {
    if (screen !== "play" || end > 0) {
      resumeGame();

      return;
    }

    paused = true;
    clearControls();
    battleAudio(true, true);
    pauseMenu();
  },
  onResume() {
    paused = false;
    hidePanel();
    battleAudio(Boolean(match));
  },
});

window.addEventListener("pointerdown", unlock, { passive: true });

const handlePad = () => {
  const pads = poll();

  for (const pad of pads) {
    if (!pad.connected) {
      continue;
    }

    if (pad.justPressed("start") && screen === "play") {
      back();
      continue;
    }

    if (screen === "play" && !overlay) {
      continue;
    }

    if (pad.justPressed("b")) {
      back();
    } else if (pad.justPressed("a")) {
      unlock();
      confirmSelection();
    } else if (pad.justPressed("up") || pad.justPressed("left")) {
      navigate(-1);
    } else if (pad.justPressed("down") || pad.justPressed("right")) {
      navigate(1);
    }
  }
};

const clearOnBlur = () => {
  clearControls();

  if (!duel && match && !end && !overlay) {
    pauseGame();
  }
};

window.addEventListener("blur", clearOnBlur);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearOnBlur();
  }
});

const multiplayer = (room: Duel) => {
  const previous = room.rivalVoted;
  const events = room.tick(paused ? neutral : readInput(0, false));

  if (room.status === "error") {
    if (match) {
      leave("setup");
    }

    updateLobby(room);

    return events;
  }

  if (room.status === "connecting" || room.status === "waiting") {
    updateLobby(room);

    return events;
  }

  if (room.state) {
    if (!match || (end > 0 && room.status === "playing")) {
      battle(room.state, room.countdown);
    }

    match = room.state;
    ({ countdown } = room);
  }

  if (overlay === "result" && previous !== room.rivalVoted) {
    showResult();
  }

  return events;
};

const offline = (m: Match) => {
  if (countdown > 0) {
    if (countdown % 60 === 0) {
      select(false);
    }

    countdown -= 1;

    return [];
  }

  const local = settings.mode === "local";
  let rival = neutral;

  if (local) {
    rival = readInput(1, true);
  } else if (!m.training) {
    rival = cpuInput(m, settings.level);
  }

  step(m, readInput(0, local), rival);

  return m.events;
};

const tick = () => {
  frame += 1;
  handlePad();

  if (frozen || (paused && !duel)) {
    return;
  }

  let events: CombatEvent[] = [];

  if (duel) {
    events = multiplayer(duel);
  } else if (match && !end) {
    events = offline(match);
  }

  flushTaps();

  if (!match) {
    return;
  }

  if (match.tick > 330 && !match.training && !hud.className) {
    hud.className = "hiddenTips";
  }

  arena.update(match, events);

  for (const event of events) {
    cue(event);
  }

  if (match.winner !== null) {
    end += 1;

    if (end === 1 && paused) {
      resumeGame();
    }

    if (end === 52) {
      battleAudio(false);
      showResult();
    }
  }
};

const loop = (now: number) => {
  elapsed += Math.min(100, now - lastTime);
  lastTime = now;

  while (elapsed >= 1000 / 60) {
    tick();
    elapsed -= 1000 / 60;
  }

  if (match && (!paused || duel)) {
    arena.draw(pen, match, settings.mode, duel?.side ?? 0, countdown, end);
  }

  requestAnimationFrame(loop);
};

setupTouch(byId("touch"));

for (let i = 0; i < 23; i += 1) {
  const leaf = document.createElement("i");
  leaf.style.top = `${((i * 43) % 118) - 22}%`;
  leaf.style.animationDuration = `${7 + (i % 8)}s`;
  leaf.style.animationDelay = `-${i * 1.61}s`;
  byId("wind").append(leaf);
}

setScreen("home");

requestAnimationFrame(loop);

publishDiagnostics(() => {
  const side = duel?.side ?? 0;
  const f = match?.fighters[side];
  const enemy = match?.fighters[side === 0 ? 1 : 0];

  return {
    action: f?.action,
    complete: end > 0,
    countdown,
    damage: f?.damage,
    enemyDamage: enemy?.damage,
    enemyStocks: enemy?.stocks,
    enemyX: enemy?.x,
    enemyY: enemy?.y,
    frame,
    mode: settings.mode,
    overlay,
    paused,
    player: f ? { x: f.x, y: f.y } : null,
    score: enemy ? 3 - enemy.stocks : 0,
    screen,
    side,
    stage: match?.stage,
    stocks: f?.stocks,
    tick: match?.tick,
    winner: match?.winner,
  };
});

if (isPlaytestRequested()) {
  const loadTestScene = (name: string) => {
    if (duel || !["menu", "active-play", "training", "finish", "local"].includes(name)) {
      return false;
    }

    leave("home");

    if (name === "menu") {
      return true;
    }

    settings.mode = name === "training" || name === "local" ? name : "solo";
    const m = createMatch(...settings.fighters, settings.stage, settings.mode === "training");

    if (name === "finish") {
      m.fighters[1].stocks = 1;
      m.fighters[1].y = 842;
    }

    battle(m, 0);

    return true;
  };

  publishTestHooks({
    setPausedForScreenshot(value) {
      if (!duel) {
        frozen = value;
      }
    },
    setReducedMotion(value) {
      arena.reduced = value;
    },
    setState(name) {
      return loadTestScene(name) ? { state: name } : undefined;
    },
  });
  publishPlaytest({
    actions: {
      hit: { description: "Strike", keys: ["KeyJ"] },
      jump: { description: "Jump", keys: ["Space"] },
      special: { description: "Special", keys: ["KeyK"] },
    },
    goal: "Launch the rival out of bounds three times. Close in, strike and use a special. Jump back to the stage after knockback.",
    move: {
      left: { description: "Move left", keys: ["KeyA"] },
      right: { description: "Move right", keys: ["KeyD"] },
    },
  });
}
