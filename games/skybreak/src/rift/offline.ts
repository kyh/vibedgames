import {
  createMuteSetting,
  createSoundToggle,
  readStored,
  notifyGameStarted,
  pauseGame,
  resumeGame,
  setPauseHandlers,
  writeStored,
} from "@repo/embed";
import { bestBlitz, dailyBlitz, recordBlitz } from "../blitz.ts";
import { roster } from "./roster.ts";

const stages = [9, 4, 2, 7, 8, 3, 6, 5];
const key = "skybreak:rift-blitz";

type Duel = ReturnType<typeof dailyBlitz<string, number>>;

export interface Client {
  launch: (match: Duel) => void;
  mode: () => string;
  pause: () => void;
  audio: {
    readonly silent: boolean;
    unlock: () => void;
    volume: (...args: number[]) => { sfx: number; music: number; crowd: number; voice: number };
  };
  game: () => { clock: number; over?: { frame: number; winner: number | null } | null };
}

const node = (id: string) => {
  const el = document.querySelector(`#${id}`);

  if (!(el instanceof HTMLElement)) {
    throw new TypeError(`Missing Rift element ${id}`);
  }

  return el;
};

const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
const time = (seconds: number) => `${seconds.toFixed(2)}s`;

const installSound = ({ audio }: Client) => {
  const saved = createMuteSetting("skybreak");
  const other = node("rift-pause-sound");
  const levels = "skybreak:levels";

  const draw = () => {
    other.textContent = audio.silent ? "Sound Off" : "Sound On";

    if (saved.get() !== audio.silent) {
      saved.set(audio.silent);
    }
  };

  const mute = {
    get: () => audio.silent,
    set(muted: boolean) {
      if (muted && !audio.silent) {
        const { sfx, music, crowd, voice } = audio.volume();
        writeStored(levels, [sfx, music, crowd, voice].join(","));
        audio.volume(0, 0, 0, 0);
      } else if (!muted && audio.silent) {
        const prior = readStored(levels)?.split(",").map(Number);
        audio.volume(
          ...(prior?.length === 4 && prior.every(Number.isFinite)
            ? prior
            : [0.82, 0.54, 0.45, 0.74]),
        );
        audio.unlock();
      }

      draw();
    },
  };

  if (readStored("skybreak:sound") !== null) {
    mute.set(saved.get());
  }

  const icon = node("rift-sound");
  const { button } = createSoundToggle(node("rift-actions"), { mute });
  icon.replaceWith(button);
  button.id = "rift-sound";
  other.addEventListener("click", () => {
    mute.set(!mute.get());
  });
  node("volume").addEventListener(
    "click",
    () => {
      mute.set(false);
    },
    { capture: true },
  );

  return draw;
};

const installFullscreen = () => {
  const expand = node("rift-expand");

  if (!document.fullscreenEnabled) {
    expand.hidden = true;

    return;
  }

  const draw = () => {
    const active = Boolean(document.fullscreenElement);
    expand.title = active ? "Exit fullscreen" : "Enter fullscreen";
    expand.setAttribute("aria-label", expand.title);

    const path = active
      ? "M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"
      : "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6";

    expand.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  };

  expand.addEventListener("click", () => {
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();

    request.catch(() => {
      expand.hidden = true;
    });
  });
  document.addEventListener("fullscreenchange", draw);
  draw();
};

const qualityModes = {
  high: { label: "Full", next: "lite" },
  lite: { label: "Lite", next: "high" },
} as const;

const installGraphics = () => {
  const graphics = node("rift-quality");
  const mode = globalThis.riftQuality;
  const { label, next } = qualityModes[mode];
  graphics.textContent = label;
  graphics.title = `Switch to ${qualityModes[next].label} and reload`;
  graphics.setAttribute("aria-label", graphics.title);
  graphics.addEventListener("click", () => {
    writeStored("skybreak:rift-quality", next);
    const url = new URL(location.href);

    for (const name of Object.keys(qualityModes)) {
      url.searchParams.delete(name);
    }

    url.searchParams.set(next, "1");
    location.replace(url.href);
  });
};

const showFighter = (id: string, fighter: string) => {
  const img = node(id);

  if (!(img instanceof HTMLImageElement)) {
    throw new TypeError(`Missing Rift portrait ${id}`);
  }

  if (img.dataset.fighter !== fighter) {
    img.dataset.fighter = fighter;
    img.src = `assets/cast/${fighter}.jpg`;
  }
};

const refresh = () => {
  const today = dailyBlitz(roster, stages);
  const best = bestBlitz(key, today.day);
  showFighter("rift-you", today.fighter);
  showFighter("rift-rival", today.rival);
  node("rift-names").textContent = `${title(today.fighter)} vs ${title(today.rival)}`;
  node("rift-record").textContent =
    `1 life  ·  80%  ·  90s${best === null ? "" : `   /   Best ${time(best)}`}`;

  return today;
};

const blitzScore = (client: Client, day: string) => {
  const game = client.game();
  const elapsed = Math.max(1 / 60, 90 - game.clock / 60);
  const prior = bestBlitz(key, day);

  if (game.over?.winner === 0 && (prior === null || prior > elapsed)) {
    recordBlitz(key, day, elapsed);

    return `New best ${time(elapsed)}`;
  }

  return prior === null ? "Try again" : `Best ${time(prior)}`;
};

const installBlitz = (client: Client) => {
  const tile = node("rift-today");
  const score = node("rift-result");
  const daily = node("online");
  const retry = node("again");
  let active: Duel | null = null;

  const play = () => {
    active = refresh();
    score.hidden = true;
    client.launch(active);
  };

  daily.addEventListener(
    "click",
    (event) => {
      event.stopImmediatePropagation();
      play();
    },
    true,
  );
  retry.addEventListener(
    "click",
    (event) => {
      if (active) {
        event.stopImmediatePropagation();
        play();
      }
    },
    true,
  );

  const showToday = () => {
    tile.hidden = !daily.classList.contains("cur");
  };

  new MutationObserver(showToday).observe(daily, { attributeFilter: ["class"] });
  showToday();

  return (page: string) => {
    if (page === "results" && active) {
      score.textContent = `Daily Blitz   /   ${blitzScore(client, active.day)}`;
      retry.textContent = "Retry Blitz";
      node("tomenu").hidden = true;
      node("rewatch").hidden = true;
      score.hidden = false;
    } else {
      score.hidden = true;
    }

    if (page && !["pausemenu", "keyscreen", "results", "warnscreen"].includes(page)) {
      active = null;
    }
  };
};

const hideRemoteServices = () => {
  for (const id of [
    "news",
    "season",
    "playtest",
    "feedback",
    "pausefeedback",
    "tofeedback",
    "aboutfeedback",
    "addhome",
    "statsopen",
    "loreopen",
    "alertway",
    "repshare",
    "challenger",
    "takeon",
    "stopsearch",
    "searching",
  ]) {
    const el = document.querySelector(`#${id}`);

    if (el instanceof HTMLElement) {
      el.inert = true;
      el.classList.add("rift-remote");
    }
  }
};

const installPause = (client: Client, shell: HTMLElement) => {
  let hostPaused = false;
  setPauseHandlers({
    escapePauses: () => false,
    onPause() {
      const mode = client.mode();

      if (mode === "online") {
        queueMicrotask(() => {
          resumeGame();

          if (shell.hidden === true && client.mode() === "online") {
            client.pause();
          }
        });
      } else if (shell.hidden === true && ["practice", "match"].includes(mode)) {
        hostPaused = true;
        client.pause();

        if (client.mode() !== "pause") {
          resumeGame();
        }
      } else if (shell.dataset.on !== "pausemenu") {
        resumeGame();
      }
    },
    onResume() {
      if (hostPaused && shell.dataset.on === "pausemenu") {
        node("resume").click();
      }

      hostPaused = false;
    },
  });
};

export const installOffline = (client: Client) => {
  const shell = node("shell");
  const refreshSound = installSound(client);
  installFullscreen();
  installGraphics();
  hideRemoteServices();
  const blitz = installBlitz(client);
  installPause(client, shell);

  const sync = () => {
    const page = shell.dataset.on ?? "";
    const mode = client.mode();
    blitz(page);

    if (page === "title") {
      refresh();
      refreshSound();
    }

    if (page === "pausemenu" && mode !== "online") {
      pauseGame();
    } else if (!page && ["practice", "match", "online"].includes(mode)) {
      resumeGame();
      notifyGameStarted();
    } else if (page && page !== "keyscreen" && page !== "pausemenu") {
      resumeGame();
    }
  };

  new MutationObserver(sync).observe(shell, { attributeFilter: ["data-on"] });
  setInterval(() => {
    if (shell.dataset.on === "title") {
      refresh();
    }
  }, 60_000);
  sync();
  document.body.dataset.rift = "ready";
  node("rift-loader").remove();
};
