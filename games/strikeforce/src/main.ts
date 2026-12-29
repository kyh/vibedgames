import "./style.css";

import {
  createSoundToggle,
  notifyGameStarted,
  probeWebGL,
  resumeGame,
  setPauseHandlers,
  showWebGLVeil,
} from "@repo/embed";
import { isPlaytestRequested } from "@vibedgames/playtest";

import { bootStrikeforce } from "./core/strikeforce-core.js";
import type { GameAudio, GameState, StrikeforceGame } from "./core/types.ts";
import { Garrison } from "./garrison/garrison.ts";
import { Match } from "./net/match.ts";
import { BOTS } from "./net/rules.ts";
import { openRoom } from "./net/session.ts";
import { installPlaytest } from "./playtest.ts";
import { loadSoldierRig } from "./soldier/soldier-rig.ts";

declare global {
  interface Window {
    /** Dev-only handle for tools/two-client.mts. */
    __strikeforce?: { match: Match };
    /** The core's game object, which strikeforce-core.js publishes as it boots. */
    __G?: StrikeforceGame;
    /** True once the core has drawn its first two frames. */
    __ready?: boolean;
  }
}

const webgl = probeWebGL();

if (!webgl.ok) {
  showWebGLVeil(webgl);
  throw new Error(`WebGL unavailable: ${webgl.reason}`);
}

const params = new URLSearchParams(location.search);
const solo = isPlaytestRequested() || params.has("bench") || params.has("show");

const botFill = isPlaytestRequested()
  ? 0
  : Math.max(0, Math.min(16, Number(params.get("bots") ?? BOTS.fill) || 0));

const match = new Match(async () => await openRoom(params, { solo }), { botFill });

if (import.meta.env.DEV) {
  window.__strikeforce = { match };
}

let game: StrikeforceGame | null = null;
let prevState: GameState = "title";

const SETTINGS_KEY = "strikeforce.settings.v1";
const MUTED_KEY = "strikeforce:muted";
const DEFAULT_VOLUME = 0.8;

const readStored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStored = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);

    return true;
  } catch {
    return false;
  }
};

const storedVolume = () => {
  try {
    const saved: unknown = JSON.parse(readStored(SETTINGS_KEY) ?? "null");
    const level = saved instanceof Object && "volume" in saved ? Number(saved.volume) : Number.NaN;

    return Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
};

let muted = readStored(MUTED_KEY) !== "0";
let volume = storedVolume();
let hookedAudio: Partial<GameAudio> | null = null;

const hookVolume = (audio: Partial<GameAudio>) => {
  const own = audio.setVolume;

  if (own === undefined || hookedAudio === audio) {
    return;
  }

  hookedAudio = audio;
  audio.setVolume = (level) => {
    volume = level;
    own(muted ? 0 : level);
  };

  audio.setVolume(volume);
};

const soundToggle = createSoundToggle(document.body, {
  className: "sk-sound",
  mute: {
    get: () => muted,
    set: (next) => {
      muted = next;
      writeStored(MUTED_KEY, next ? "1" : "0");
      hookedAudio?.setVolume?.(volume);
    },
  },
});

setPauseHandlers({
  escapePauses: () => false,
  onPause: () => game?.game.pause(),
  onResume: () => game?.game.resume(),
});

match.watchState((state, g) => {
  game = g;
  hookVolume(g.audio);
  soundToggle.button.hidden = state !== "title" && state !== "paused";

  if (state === "intro" || state === "playing") {
    notifyGameStarted();
  }

  if (prevState === "paused" && state === "playing") {
    resumeGame();
  }

  prevState = state;
});

const boot = async () => {
  await loadSoldierRig();

  if (params.has("viewer")) {
    soundToggle.button.hidden = true;
    const { startViewer } = await import("./viewer.ts");
    startViewer();

    return;
  }

  await bootStrikeforce(match, { enemies: (g) => new Garrison(g) });

  if (window.__G) {
    hookVolume(window.__G.audio);
  }

  if (game) {
    installPlaytest(game, match);
  }
};

void boot();
