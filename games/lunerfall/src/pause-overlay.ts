import { controlGroups, createPauseShell, resumeGame } from "@repo/embed";
import type { ControlMethod } from "@repo/embed";
import { sfx } from "./audio/sfx.ts";
import { CONTROLS } from "./controls.ts";

const METHOD_LABELS = {
  camera: "camera",
  controller: "gamepad",
  keys: "keyboard",
  mouse: "mouse",
  touch: "touch",
} satisfies Record<ControlMethod, string>;

const MOON_LIT =
  "3em 1em,4em 1em,2em 2em,3em 2em,1em 3em,2em 3em,1em 4em,2em 4em,1em 5em," +
  "2em 5em,1em 6em,2em 6em,1em 7em,2em 7em,3em 7em,1em 8em,2em 8em,3em 8em," +
  "4em 8em,2em 9em,3em 9em,4em 9em,5em 9em,6em 9em,3em 10em,4em 10em,5em 10em,6em 10em";

const MOON_SHADE =
  "3em 3em,3em 4em,3em 5em,3em 6em,4em 7em,5em 8em,7em 9em,8em 9em,9em 9em,7em 10em,8em 10em";

const STARS_A =
  "8vw 12vh #f4f7fb,22vw 28vh #8b95a1,31vw 8vh #d8dee6,44vw 20vh #8b95a1," +
  "58vw 9vh #f4f7fb,71vw 24vh #d8dee6,84vw 14vh #8b95a1,93vw 30vh #f4f7fb," +
  "12vw 78vh #8b95a1,88vw 72vh #d8dee6";

const STARS_B =
  "15vw 18vh #d8dee6,27vw 6vh #f4f7fb,39vw 30vh #8b95a1,52vw 15vh #34e5c8," +
  "66vw 6vh #d8dee6,78vw 19vh #f4f7fb,91vw 8vh #8b95a1,6vw 34vh #d8dee6," +
  "34vw 82vh #8b95a1,64vw 76vh #f4f7fb";

const STYLE_ID = "lf-pause-style";

const CSS = `
#lf-pause {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  color: #f4f7fb;
  font-family: "Luner Pixel", monospace;
  text-align: center;
  /* Moonlit night scrim — bluer at the top of the sky, near-black at the
     ground, translucent enough that a live co-op/versus arena reads through. */
  background: linear-gradient(
    180deg,
    rgba(13, 20, 33, 0.86),
    rgba(7, 10, 17, 0.8) 46%,
    rgba(5, 7, 11, 0.88)
  );
}
.lf-pause-stars,
.lf-pause-stars::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  width: 2px;
  height: 2px;
  pointer-events: none;
  background: transparent;
}
.lf-pause-stars {
  box-shadow: ${STARS_A};
  animation: lf-pause-twinkle 3.2s ease-in-out infinite;
}
.lf-pause-stars::after {
  box-shadow: ${STARS_B};
  animation: lf-pause-twinkle 3.2s ease-in-out -1.6s infinite;
}
@keyframes lf-pause-twinkle {
  0%, 100% { opacity: 0.9; }
  50% { opacity: 0.25; }
}
.lf-pause-panel {
  position: relative;
  box-sizing: border-box;
  width: min(100%, 520px);
  zoom: var(--ui, 1);
  max-height: 100%;
  overflow-y: auto;
  padding: clamp(12px, 4vh, 28px) clamp(16px, 4vw, 32px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(8px, 2.6vh, 18px);
  background: linear-gradient(180deg, rgba(15, 21, 34, 0.96), rgba(8, 11, 18, 0.96));
  /* Chunky pixel border: steel-blue wall, night gap, faint teal rim — then a
     hard (unblurred) drop like a sprite's cast shadow. */
  border: 3px solid #33445e;
  box-shadow:
    0 0 0 3px #05070b,
    0 0 0 4px rgba(52, 229, 200, 0.28),
    6px 8px 0 rgba(0, 0, 0, 0.45);
}
/* 3px page-colour squares over each border corner — pixel-rounded corners. */
.lf-pause-notch {
  position: absolute;
  width: 3px;
  height: 3px;
  background: #05070b;
}
.lf-pause-notch-tl { top: -3px; left: -3px; }
.lf-pause-notch-tr { top: -3px; right: -3px; }
.lf-pause-notch-bl { bottom: -3px; left: -3px; }
.lf-pause-notch-br { bottom: -3px; right: -3px; }
.lf-pause-moon {
  position: relative;
  flex: none; /* zero-content flex item — without this an overflowing panel shrinks it to 0 */
  left: -4em; /* the shadow grid draws below-RIGHT of the anchor; recentre optically */
  width: 1em;
  height: 1em;
  font-size: 3px; /* 1em = one moon pixel */
  margin: 3px 0 24px; /* clears the 12em shadow grid drawn below-right */
  background: transparent;
  box-shadow: ${MOON_LIT.split(",")
    .map((p) => `${p} #e9eef6`)
    .join(",")},
    ${MOON_SHADE.split(",")
      .map((p) => `${p} #aebbd1`)
      .join(",")};
  animation: lf-pause-moonbob 2.6s steps(2, jump-none) infinite alternate;
}
@keyframes lf-pause-moonbob {
  from { transform: translateY(0); }
  to { transform: translateY(-3px); }
}
.lf-pause-title {
  font-size: 32px;
  line-height: 1;
  color: #34e5c8;
}
#lf-pause.lf-pause-live { background: rgba(5, 7, 11, 0.3); }
.lf-pause-live .lf-pause-stars { display: none; }
.lf-pause-note {
  font-size: 16px;
  line-height: 1.2;
  color: #ffd15c;
}
.lf-pause-controls {
  width: 100%;
  display: grid;
  gap: 12px;
}
.lf-pause-method {
  font-size: 12px;
  text-transform: uppercase;
  color: #8b95a1;
}
.lf-pause-rows {
  display: grid;
  grid-template-columns: repeat(2, max-content 1fr);
  gap: 8px 10px;
  align-items: center;
  margin-top: 8px;
}
.lf-pause-key {
  justify-self: end;
  padding: 3px 7px 5px;
  border: 2px solid #33445e;
  background: #141922;
  box-shadow: inset 0 -2px 0 #0a0c11; /* pixel key-cap bevel */
  color: #ffd15c;
  font-size: 12px;
  white-space: nowrap;
}
.lf-pause-action {
  justify-self: start;
  text-align: left;
  font-size: 12px;
  text-transform: uppercase;
  color: #d8dee6;
}
.lf-pause-buttons {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 10px;
  width: 100%;
}
.lf-pause-buttons button {
  min-height: 48px;
  padding: 8px 14px 12px;
  border: 4px solid #070b13;
  border-radius: 0;
  background: #26364b;
  box-shadow:
    inset 3px 3px #627c99,
    inset -4px -5px #142031;
  color: #f1f5fa;
  font: 16px "Luner Pixel", monospace;
  cursor: pointer;
}
.lf-pause-buttons .lf-pause-resume {
  background: #34e5c8;
  box-shadow:
    inset 3px 3px #b5ffdf,
    inset -4px -5px #148976;
  color: #072923;
}
.lf-pause-buttons button:hover { filter: brightness(1.14); }
.lf-pause-buttons button:focus-visible { outline: 3px solid #ffd15c; outline-offset: 2px; }
#lf-pause .vg-pause-sound {
  position: absolute;
  bottom: max(12px, env(safe-area-inset-bottom));
  left: max(12px, env(safe-area-inset-left));
  margin: 0;
  zoom: var(--ui, 1);
  border-radius: 0;
  background: rgba(11, 14, 20, 0.92);
  border: 2px solid #33445e;
  box-shadow: 0 0 0 2px #05070b, 3px 4px 0 rgba(0, 0, 0, 0.45);
  font: 12px "Luner Pixel", monospace;
  text-transform: uppercase;
  color: #d8dee6;
}
@media (min-height: 640px) and (min-width: 640px) {
  .lf-pause-key, .lf-pause-action, .lf-pause-method { font-size: 16px; }
}
@media (max-height: 520px) {
  #lf-pause { padding: 10px; }
  .lf-pause-panel { min-height: 100%; justify-content: center; }
  .lf-pause-moon { display: none; }
  .lf-pause-title { font-size: 24px; }
  .lf-pause-rows { gap: 5px 10px; }
  #lf-pause .vg-pause-sound {
    top: 25px;
    bottom: auto;
    left: max(25px, calc(50% - 245px));
  }
}
@media (orientation: portrait) and (pointer: coarse) {
  #lf-pause { display: none; }
}
@media (max-width: 480px) {
  .lf-pause-rows { grid-template-columns: max-content 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .lf-pause-stars, .lf-pause-stars::after, .lf-pause-moon {
    animation: none;
  }
}
`;

const el = (tag: string, className: string, text?: string) => {
  const node = document.createElement(tag);
  node.className = className;

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
};

const button = (className: string, text: string, act: () => void) => {
  const node = document.createElement("button");
  node.type = "button";
  node.className = className;
  node.textContent = text;
  node.addEventListener("click", act);

  return node;
};

/** The way out of what is paused, what it is called there, and whether it plays on behind the menu. */
export type PauseExit = Readonly<{ label: string; act: () => void; live: string | null }>;

const renderPanel = (overlay: HTMLElement, exit: PauseExit | null) => {
  overlay.id = "lf-pause";
  const live = exit?.live ?? null;
  overlay.classList.toggle("lf-pause-live", live !== null);
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  overlay.append(el("span", "lf-pause-stars"));

  const panel = el("div", "lf-pause-panel");

  for (const corner of ["tl", "tr", "bl", "br"]) {
    panel.append(el("span", `lf-pause-notch lf-pause-notch-${corner}`));
  }

  panel.append(
    el("span", "lf-pause-moon"),
    el("div", "lf-pause-title", live === null ? "PAUSED" : "MENU"),
  );

  if (live !== null) {
    panel.append(el("div", "lf-pause-note", live));
  }

  const groups = controlGroups(CONTROLS, { coarse });

  if (groups.length > 0) {
    const controls = el("div", "lf-pause-controls");

    for (const group of groups) {
      controls.append(el("div", "lf-pause-method", METHOD_LABELS[group.method]));
      const rows = el("div", "lf-pause-rows");
      const byAction = new Map<string, string[]>();

      for (const entry of group.entries) {
        const inputs = byAction.get(entry.action);

        if (inputs) {
          if (!inputs.includes(entry.input)) {
            inputs.push(entry.input);
          }
        } else {
          byAction.set(entry.action, [entry.input]);
        }
      }

      for (const [action, inputs] of byAction) {
        const keys = inputs.join(" / ");
        rows.append(
          el("span", "lf-pause-key", keys),
          el("span", "lf-pause-action", keys === action.toUpperCase() ? "" : action),
        );
      }

      controls.append(rows);
    }

    panel.append(controls);
  }

  const buttons = el("div", "lf-pause-buttons");
  buttons.append(button("lf-pause-resume", "RESUME", resumeGame));

  if (exit) {
    let asked = false;

    const leave = button("", exit.label, () => {
      if (asked) {
        resumeGame();
        exit.act();
      } else {
        asked = true;
        leave.textContent = "SURE?";
      }
    });

    buttons.append(leave);
  }

  panel.append(buttons);
  overlay.append(panel);
};

/**
 * Build Lunerfall's pause overlay. Control rows re-render from the shared
 * manifest fresh on every show(), so plugging a pad in mid-run adds its rows
 * on the next pause.
 */
export const createLunerfallPauseOverlay = (exitOf: () => PauseExit | null) =>
  createPauseShell({
    css: CSS,
    fadeMs: 220,
    mute: {
      get: () => sfx.muted,
      set: (next) => {
        if (next !== sfx.muted) {
          sfx.toggleMute();
        }

        if (!next) {
          sfx.unlock();
        }
      },
    },
    render: (overlay) => {
      renderPanel(overlay, exitOf());
    },
    styleId: STYLE_ID,
  });
