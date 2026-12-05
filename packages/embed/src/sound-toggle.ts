import type { MuteAccessor } from "./pause-shell.ts";
import { sealPointerEvents } from "./pointer-seal.ts";

const STYLE_ID = "vg-sound-toggle-css";

const CSS = `
.vg-sound-toggle {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  z-index: 5;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 999px;
  cursor: pointer;
  pointer-events: auto;
  color: #fff;
  background: rgba(0, 0, 0, 0.38);
  border: 1px solid rgba(255, 255, 255, 0.34);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  transition: transform 120ms ease, background-color 120ms ease;
}
.vg-sound-toggle[hidden] { display: none; }
.vg-sound-toggle:hover { background: rgba(0, 0, 0, 0.52); }
.vg-sound-toggle:active { transform: scale(0.92); }
.vg-sound-toggle:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.vg-sound-toggle svg { width: 22px; height: 22px; display: block; }
@media (prefers-reduced-motion: reduce) { .vg-sound-toggle { transition: none; } }
`;

const SVG_NS = "http://www.w3.org/2000/svg";
const SPEAKER = "M4 9.5h3.5L12 5.5v13l-4.5-4H4z";
const WAVES = ["M15.5 9a4.2 4.2 0 0 1 0 6", "M18 6.5a7.8 7.8 0 0 1 0 11"];
const CROSS = ["M16 9.5l5 5", "M21 9.5l-5 5"];

const icon = (muted: boolean) => {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  for (const d of [SPEAKER, ...(muted ? CROSS : WAVES)]) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);

    if (d === SPEAKER) {
      path.setAttribute("fill", "currentColor");
    }

    svg.append(path);
  }

  return svg;
};

const injectCss = () => {
  if (document.querySelector(`#${STYLE_ID}`)) {
    return;
  }

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.prepend(style);
};

export interface SoundToggleOptions {
  /** The game's muted state, the same accessor its pause shell and M key use. */
  mute: MuteAccessor;
  /**
   * Extra class for the game's own look. The default sits in the top-right
   * corner of `parent` (which must be positioned) and the game's CSS can move
   * or restyle it; the injected defaults load first, so any rule wins.
   */
  className?: string;
  /** The game's mute key, named in the tooltip. Default "M"; "" names none. */
  keyHint?: string;
}

/**
 * Mount a speaker button that mutes and unmutes the game, for a title or home
 * screen. It is a 44px target, labelled for screen readers, and it redraws when
 * something else flips the sound (the M key), so the two never disagree.
 *
 * A tap on it never reaches the game behind it, and a mouse click drops focus
 * afterwards so the next Space or Enter plays the game instead of toggling
 * sound again. Keyboard activation keeps focus, as a button should.
 */
export const createSoundToggle = (parent: HTMLElement, options: SoundToggleOptions) => {
  injectCss();

  const button = document.createElement("button");
  button.type = "button";
  button.className = ["vg-sound-toggle", options.className].filter(Boolean).join(" ");
  button.setAttribute("aria-label", "Sound");

  const keyHint = options.keyHint ?? "M";
  const hint = keyHint === "" ? "" : ` (${keyHint})`;
  let drawn: boolean | null = null;

  const draw = () => {
    const muted = options.mute.get();

    if (muted === drawn) {
      return;
    }

    drawn = muted;
    button.setAttribute("aria-pressed", String(!muted));
    button.title = `${muted ? "Sound off" : "Sound on"}${hint}`;
    button.replaceChildren(icon(muted));
  };

  button.addEventListener("click", (event) => {
    options.mute.set(!options.mute.get());
    draw();

    if (event.detail > 0) {
      button.blur();
    }
  });
  button.addEventListener("keydown", (event) => {
    event.stopPropagation();
  });
  button.addEventListener("keyup", (event) => {
    event.stopPropagation();
  });
  sealPointerEvents(button, { keepClick: () => true });

  let frame = 0;

  const poll = () => {
    draw();
    frame = button.isConnected ? requestAnimationFrame(poll) : 0;
  };

  draw();
  parent.append(button);
  frame = requestAnimationFrame(poll);

  return {
    button,
    destroy: () => {
      cancelAnimationFrame(frame);
      button.remove();
    },
  };
};
