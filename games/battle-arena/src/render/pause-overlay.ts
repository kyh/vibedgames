import { controlGroups, createPauseShell, resumeGame } from "@repo/embed";
import type { ControlMethod, MuteAccessor } from "@repo/embed";
import { CONTROLS } from "../controls.ts";
import { backToLobby } from "../scenes/lobby-link.ts";
import { ensureTheme } from "./ui-theme.ts";

export interface PauseOverlay {
  /** Mount the overlay. Idempotent while shown. */
  show: () => void;
  /** Unmount (fade out). Idempotent while hidden. */
  hide: () => void;
}

export interface PauseOverlayOpts {
  /**
   * Whether the world keeps running behind the overlay (a live online match —
   * main.ts never freezes those). Read fresh on every show() so one overlay
   * serves both offline (frozen) and online (live) matches.
   */
  isLive?: () => boolean;
  /** Sound toggle rendered by the shell; the one place a phone can unmute. */
  mute?: MuteAccessor;
}

const METHOD_LABEL = {
  camera: "Camera",
  controller: "Controller",
  keys: "Keyboard",
  mouse: "Mouse",
  touch: "Touch",
} satisfies Record<ControlMethod, string>;

const GROUP_CSS = `
.ba-p-groups{display:flex;flex-wrap:wrap;gap:16px 34px;justify-content:center;align-items:flex-start;
  margin:18px 4px 4px;text-align:left}
.ba-p-g{min-width:206px;flex:0 1 auto}
.ba-p-gt{font:400 14px var(--ba-display);text-align:center;color:var(--ba-berry-deep);margin-bottom:9px}
.ba-p-rows{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center}
.ba-p-k{justify-self:end;font:900 12px var(--ba-body);color:var(--ba-ink);background:#fff;
  border:2px solid var(--ba-bark);border-bottom-width:4px;border-radius:8px;padding:1px 7px;white-space:nowrap}
.ba-p-a{font:800 14px var(--ba-body)}
/* Compact strip variant (the lobby): same chips and method headers, flowing
   inline instead of stacking into a card. */
.ba-p-strip{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px 14px}
.ba-p-strip .ba-p-gt{margin:0;padding:0 2px;font-size:13px}
.ba-p-strip .ba-p-a{font-size:13px}
.ba-p-e{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
@media (max-width:520px){
  .ba-p-g{min-width:0;width:100%}
  .ba-p-groups{gap:12px}
}`;

const CONTROL_STYLE_ID = "ba-controls-style";

/** Inject the shared control-card styles (pause tablet AND lobby help). */
export const ensureControlCardStyle = () => {
  if (document.querySelector(`#${CONTROL_STYLE_ID}`)) {
    return;
  }

  const style = document.createElement("style");
  style.id = CONTROL_STYLE_ID;
  style.textContent = GROUP_CSS;
  document.head.append(style);
};

/**
 * The grouped keycap card the pause tablet renders — method columns of
 * key→action rows. Null when nothing is visible for the current context.
 */
export const buildControlsCard = (coarse: boolean) => {
  const groups = controlGroups(CONTROLS, { coarse });

  if (groups.length === 0) {
    return null;
  }

  const wrap = document.createElement("div");
  wrap.className = "ba-p-groups";

  for (const group of groups) {
    const g = document.createElement("div");
    g.className = "ba-p-g";
    const gt = document.createElement("div");
    gt.className = "ba-p-gt";
    gt.textContent = METHOD_LABEL[group.method];
    const rows = document.createElement("div");
    rows.className = "ba-p-rows";

    for (const entry of group.entries) {
      const key = document.createElement("span");
      key.className = "ba-p-k";
      key.textContent = entry.input;
      const action = document.createElement("span");
      action.className = "ba-p-a";
      action.textContent = entry.action;
      rows.append(key, action);
    }

    g.append(gt, rows);
    wrap.append(g);
  }

  return wrap;
};

/**
 * The compact inline variant for the lobby: the same method headers and gold
 * keycap chips as the pause tablet, flowing as one wrapped strip so it never
 * crowds champion select. Null when nothing is visible.
 */
export const buildControlsStrip = (coarse: boolean) => {
  const groups = controlGroups(CONTROLS, { coarse });

  if (groups.length === 0) {
    return null;
  }

  const strip = document.createElement("div");
  strip.className = "ba-p-strip";

  for (const group of groups) {
    const gt = document.createElement("span");
    gt.className = "ba-p-gt";
    gt.textContent = METHOD_LABEL[group.method];
    strip.append(gt);

    for (const entry of group.entries) {
      const item = document.createElement("span");
      item.className = "ba-p-e";
      const key = document.createElement("span");
      key.className = "ba-p-k";
      key.textContent = entry.input;
      const action = document.createElement("span");
      action.className = "ba-p-a";
      action.textContent = entry.action;
      item.append(key, action);
      strip.append(item);
    }
  }

  return strip;
};

const CSS = `
.ba-pause{display:flex;flex-direction:column;align-items:center;justify-content:center;
  padding:calc(20px + env(safe-area-inset-top,0px)) calc(20px + env(safe-area-inset-right,0px))
    calc(20px + env(safe-area-inset-bottom,0px)) calc(20px + env(safe-area-inset-left,0px));
  background:rgba(40,24,10,.5);color:var(--ba-ink);font:800 14px var(--ba-body);text-align:center}
.ba-p-panel{width:min(92vw,640px);max-height:min(92vh,680px);display:flex;flex-direction:column;align-items:center;padding:22px 28px 20px}
.ba-p-panel>*{flex:none}
.ba-p-panel>.ba-p-groups{flex:0 1 auto;min-height:0;overflow-y:auto}
.ba-p-title{font:400 clamp(38px,7vw,58px)/1 var(--ba-display);color:var(--ba-gold);
  -webkit-text-stroke:10px var(--ba-bark-deep);paint-order:stroke fill}
.ba-p-sub{font:900 16px var(--ba-body);margin-top:10px}
.ba-p-btns{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;margin-top:20px}
.ba-pause .vg-pause-sound{background:var(--ba-bark);border:3px solid #fff;font:900 14px var(--ba-body);color:#fff}
@media (max-width:520px){
  .ba-p-panel{padding:18px 14px 14px}
}
@media (max-height:500px){
  .ba-pause{padding-block:8px}
  .ba-p-panel{max-height:calc(100vh - 78px);padding:12px 20px 14px}
  .ba-p-title{font-size:34px;-webkit-text-stroke-width:8px}
  .ba-p-sub{margin-top:4px}
  .ba-p-btns{margin-top:12px}
}`;

const pauseButton = (label: string, tone: string, onPress: () => void) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `ba-btn ${tone}`;
  button.textContent = label;
  button.addEventListener("click", onPress);

  return button;
};

const renderPanel = (overlay: HTMLElement, opts: PauseOverlayOpts) => {
  ensureTheme();
  ensureControlCardStyle();
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const live = opts.isLive?.() ?? false;

  const panel = document.createElement("div");
  panel.className = "ba-p-panel ba-sign";

  const title = document.createElement("div");
  title.className = "ba-p-title";
  title.textContent = "PAUSED";

  const sub = document.createElement("div");
  sub.className = "ba-p-sub";
  sub.textContent = live ? "The match goes on without you" : "The match is waiting for you";

  panel.append(title, sub);

  const card = buildControlsCard(coarse);

  if (card) {
    panel.append(card);
  }

  const buttons = document.createElement("div");
  buttons.className = "ba-p-btns";
  const resume = pauseButton("RESUME", "green", resumeGame);
  buttons.append(resume, pauseButton("LEAVE MATCH", "blue", backToLobby));
  panel.append(buttons);
  overlay.append(panel);
  requestAnimationFrame(() => {
    resume.focus({ preventScroll: true });
  });
};

/**
 * Build Battle Arena's pause overlay. Any pointerup or non-Escape keyup while
 * it is up resumes; content (control groups, live/frozen sub-line, coarse/fine
 * resume hint) re-renders fresh on every show().
 */

export const createPauseOverlay = (opts: PauseOverlayOpts = {}) => {
  const shell = createPauseShell({
    className: "ba-pause",
    css: CSS,
    fadeMs: 220,
    mute: opts.mute,
    render: (root) => {
      renderPanel(root, opts);
    },
    styleId: "ba-pause-style",
  });

  return {
    hide: shell.hide,
    show: () => {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }

      shell.show();
    },
  };
};
