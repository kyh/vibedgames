import {
  controlHints,
  isEmbedded,
  notifyGameStarted,
  pauseGame,
  resumeGame,
  setPauseHandlers,
  showWebGLVeil,
  probeWebGL,
} from "@repo/embed";
import { publishDiagnostics, publishTestHooks, isPlaytestRequested } from "@vibedgames/playtest";
import "./style.css";
import { el, card, skills, icon, kit } from "./kit.ts";
import { Match, heroes, heroIds } from "./sim.ts";
import type { Hero } from "./sim.ts";
import { CONTROLS, Controller } from "./controls.ts";
import { GameAudio } from "./sound.ts";
import { inspectHero } from "./inspect.ts";
import { preloadHeroes } from "./models.ts";
import { View } from "./view.ts";
import { Hud } from "./hud.ts";
import { mapPicker } from "./map-picker.ts";

type Screen = "lobby" | "help" | "play" | "pause" | "end";

let screen: Screen = "lobby";
let choice: Hero = 0;
let game = new Match(0);
let view: View | undefined;
let previous = 0;
let accumulated = 0;
let frozen = false;
let frame = 0;
let wrapperPaused = false;
const step = 1 / 60;
const audio = new GameAudio();

const maps = mapPicker(() => {
  audio.menu(false);
});

const input = new Controller(pauseGame);
const hud = new Hud();
const overlay = el("overlay");
const surface = el("world");

if (!(overlay instanceof HTMLDialogElement && surface instanceof HTMLCanvasElement)) {
  throw new TypeError("Missing game surfaces");
}

const dialog = overlay;
const canvas = surface;
const preference = matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = preference.matches;

const setReducedMotion = (enabled: boolean) => {
  reducedMotion = enabled;
  document.body.classList.toggle("reduced", enabled);
  el("motion").textContent = enabled ? "Low motion" : "Full motion";
  el("motion").setAttribute("aria-pressed", String(enabled));
};

setReducedMotion(reducedMotion);

el("motion").addEventListener("click", () => {
  setReducedMotion(!reducedMotion);
});

preference.addEventListener("change", (e) => {
  setReducedMotion(e.matches);
});

document.body.classList.toggle("embedded", isEmbedded());

for (const element of document.querySelectorAll<HTMLElement>("[data-icon]")) {
  element.innerHTML = icon(element.dataset.icon ?? "");
}

el("game").classList.toggle("touch", input.touch);

el("touch").hidden = !input.touch;

const roster = el("roster");

roster.innerHTML = heroIds.map(card).join("");

const cards = [...document.querySelectorAll<HTMLButtonElement>(".hero")];

const select = (id: Hero) => {
  choice = id;
  inspector.select(id);

  for (const [index, node] of cards.entries()) {
    node.setAttribute("aria-pressed", String(index === choice));
  }

  el("skills").innerHTML = skills(choice);
  audio.menu(false);
};

const inspector = inspectHero(roster, select, () => reducedMotion);

for (const id of heroIds) {
  cards[id]?.addEventListener("click", () => {
    audio.unlock();
    select(id);
  });
}

select(0);

const paintSound = () => {
  const symbol = icon(audio.muted ? "mute" : "speaker");
  el("sound").innerHTML = symbol;
  el("sound").setAttribute("aria-pressed", String(!audio.muted));
  el("audio").innerHTML = symbol + (audio.muted ? "Muted" : "Sound");
};

const toggle = () => {
  audio.toggle();
  paintSound();
  audio.menu(false);
};

paintSound();

el("sound").addEventListener("click", toggle);

el("audio").addEventListener("click", toggle);

const slider = el("sensitivity");

if (slider instanceof HTMLInputElement) {
  slider.addEventListener("input", () => {
    input.sensitivity = slider.valueAsNumber / 100;
  });
}

const total = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const show = (next: "pause" | "help" | "end") => {
  screen = next;
  input.deactivate();
  const complete = next === "end";
  dialog.classList.toggle("finished", complete);
  dialog.classList.toggle("won", complete && game.winner === 0);
  const help = next === "help";
  const title = dialog.querySelector("h2");
  const p = game.player;

  if (title) {
    if (complete) {
      title.textContent = game.winner === 0 ? "Victory" : "Defeat";
    } else {
      title.textContent = help ? "Controls" : "Paused";
    }
  }

  el("settings").hidden = complete;
  el("instructions").hidden = complete;
  el("how").hidden = complete;
  el("summary").hidden = !complete;
  el("back").hidden = help;
  const proceed = el("proceed");

  if (complete) {
    el("squads").innerHTML = game.actors
      .map((a) => {
        const face = cards[a.hero]?.style.getPropertyValue("--portrait");

        return `<span class="squad-icon" title="${heroes[a.hero].name}" style="--portrait:${face}"></span>`;
      })
      .join("");
    el("summary").innerHTML =
      `<strong><span class="blue">${game.score[0]}</span> – <span class="red">${game.score[1]}</span></strong><div class="results-name">${heroes[p.hero].name}</div>${total(p.captures, "capture")} &nbsp; / &nbsp; ${total(p.kills, "elimination")} &nbsp; / &nbsp; ${total(p.deaths, "death")}`;
    proceed.textContent = "Rematch";
  } else {
    const h = kit(choice);
    el("instructions").innerHTML = controlHints(CONTROLS)
      .map(([key, action]) => {
        const name = action.replace("skill 1", h.shift[1]).replace("skill 2", h.ability[1]);

        return `<div class="binding"><b>${key}</b> ${name}</div>`;
      })
      .join("");
    proceed.textContent = help ? "Got it" : "Resume";
  }

  dialog.showModal();
  proceed.focus({ preventScroll: true });
};

const lobby = () => {
  screen = "lobby";
  inspector.close();
  maps.dialog.close();
  dialog.close();
  input.deactivate();
  el("game").hidden = true;
  el("lobby").hidden = false;

  if (wrapperPaused) {
    resumeGame();
  }
};

const activate = () => {
  screen = "play";
  previous = 0;
  input.activate();
  audio.unlock();
  notifyGameStarted();
};

const launch = el("deploy");
const caption = launch.innerHTML;
let ready = false;

const prepare = async () => {
  launch.setAttribute("disabled", "");
  launch.setAttribute("aria-busy", "true");
  launch.textContent = "Loading";

  try {
    await preloadHeroes();
    launch.innerHTML = caption;
    ready = true;
    el("inspect").removeAttribute("disabled");
  } catch {
    launch.textContent = "Retry";
  } finally {
    launch.removeAttribute("aria-busy");
    launch.removeAttribute("disabled");
  }
};

void prepare();

const start = (seed?: number) => {
  if (!ready) {
    if (!launch.hasAttribute("disabled")) {
      void prepare();
    }

    return;
  }

  if (!view) {
    const graphics = probeWebGL();

    if (!graphics.ok) {
      showWebGLVeil(graphics);

      return;
    }
  }

  maps.dialog.close();
  dialog.close();
  audio.unlock();
  audio.menu(true);
  inspector.close();
  game = new Match(choice, seed, maps.selection);
  canvas.setAttribute("aria-label", game.court.name);
  frame = 0;
  accumulated = 0;
  frozen = false;
  input.reset();
  el("game").hidden = false;
  el("lobby").hidden = true;
  activate();
  view ??= new View(canvas);
  view.reset(game);
  hud.reset(game.player);
  view.draw(game, 0, reducedMotion);
  hud.draw(game, view.camera, 0, reducedMotion);
};

const handleProceed = () => {
  if (screen === "end") {
    start();
  } else if (screen === "help") {
    lobby();
  } else if (screen === "pause") {
    resumeGame();
  }
};

setPauseHandlers({
  escapePauses: () => screen === "play",
  onPause: () => {
    wrapperPaused = true;

    if (screen === "play") {
      show("pause");
    }
  },
  onResume: () => {
    wrapperPaused = false;

    if (screen === "pause") {
      dialog.close();
      activate();
    }
  },
});

dialog.addEventListener("cancel", (e) => {
  e.preventDefault();

  if (screen === "help" || screen === "end") {
    lobby();
  }
});

el("help").addEventListener("click", () => {
  show("help");
});

el("proceed").addEventListener("click", handleProceed);

el("deploy").addEventListener("click", () => {
  start();
});

el("pause").addEventListener("click", pauseGame);

el("back").addEventListener("click", lobby);

const heroKey = (e: KeyboardEvent) => {
  let selected = heroIds[e.key === "0" ? 9 : Number(e.key) - 1];

  if (e.code.startsWith("Arrow")) {
    const columns = getComputedStyle(roster).gridTemplateColumns.split(" ").length;

    const stride =
      inspector.active() || e.code === "ArrowLeft" || e.code === "ArrowRight" ? 1 : columns;

    const direction = e.code === "ArrowLeft" || e.code === "ArrowUp" ? -1 : 1;
    selected = heroIds[(choice + direction * stride + heroIds.length) % heroIds.length];
  }

  return selected;
};

window.addEventListener("keydown", (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) {
    return;
  }

  if (e.code === "KeyM") {
    toggle();
  }

  if (screen !== "lobby" || maps.dialog.open) {
    return;
  }

  if (e.code === "Escape" && inspector.active()) {
    inspector.close();
    el("inspect").focus();

    return;
  }

  const selected = heroKey(e);

  if (selected !== undefined) {
    e.preventDefault();
    select(selected);

    if (!inspector.active() && e.target instanceof HTMLButtonElement) {
      cards[selected]?.focus({ preventScroll: true });
    }
  }

  if (
    e.code === "Enter" &&
    (!(e.target instanceof HTMLButtonElement) || e.target.classList.contains("hero"))
  ) {
    e.preventDefault();
    start();
  }
});

window.addEventListener("blur", () => {
  if (screen === "play") {
    pauseGame();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && screen === "play") {
    pauseGame();
  }
});

window.addEventListener("resize", () => {
  hud.resize();
  view?.resize();

  if (view && screen !== "lobby") {
    view.draw(game, 0, reducedMotion);
    hud.draw(game, view.camera, 0, reducedMotion);
  }
});

canvas.addEventListener("webglcontextlost", () => {
  if (screen === "play") {
    pauseGame();
  }

  dialog.close();
  showWebGLVeil({ blocked: false, ok: false, reason: "context lost" });
});

const loop = (time: number) => {
  requestAnimationFrame(loop);

  if (screen !== "play" || !view || frozen) {
    return;
  }

  const dt = previous === 0 ? 0 : Math.min(0.125, (time - previous) / 1000);
  previous = time;
  accumulated += dt;

  while (accumulated >= step && game.winner === null) {
    game.step(step, input.read(game, step));
    frame += 1;
    accumulated -= step;

    for (const event of game.events) {
      if (event.actor === 0 && event.type === "respawn") {
        input.reset();
      }

      view.event(game, event);
      hud.event(game, event);
      audio.event(game, event);
    }

    game.events.length = 0;
  }

  view.draw(game, dt, reducedMotion);
  hud.draw(game, view.camera, dt, reducedMotion);

  if (game.winner !== null) {
    audio.win(game.winner === 0);
    show("end");
  }
};

requestAnimationFrame(loop);

const playerSnapshot = () => {
  const { rammed, ...state } = game.player;

  return { ...state, rammed: [...rammed] };
};

publishDiagnostics(() => ({
  complete: screen === "end",
  enemyScore: game.score[1],
  entities: game.actors.length,
  flags: game.flags.map((f) => ({ ...f })),
  frame,
  hero: heroes[choice].name,
  lineup: screen === "lobby" ? [] : game.actors.map((a) => heroes[a.hero].name),
  map: maps.selection.name,
  muted: audio.muted,
  player: screen === "lobby" ? null : playerSnapshot(),
  reducedMotion,
  remaining: game.remaining,
  renderer: view?.stats(),
  score: game.score[0],
  screen,
}));

if (import.meta.env.DEV || isPlaytestRequested()) {
  const states = new Map<string, () => void>([
    ["active-play", start],
    ["menu", lobby],
  ]);

  publishTestHooks({
    seed: start,
    setPausedForScreenshot(stop) {
      frozen = stop;
      previous = 0;
    },
    setReducedMotion,
    setState(state) {
      const enter = states.get(state);
      enter?.();

      return enter ? { state } : undefined;
    },
  });
}
