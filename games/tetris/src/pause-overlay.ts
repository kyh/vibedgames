import { controlGroups, createPauseShell, PAUSE_OVERLAY_Z, sealPointerEvents } from "@repo/embed";
import type { ControlGroup } from "@repo/embed";

import { CONTROLS, METHOD_LABEL } from "./controls.ts";
import { isMuted, setMuted } from "./fx/sfx.ts";

const LINE = "rgba(120,134,200,";
const INK = "rgba(215,220,240,";

const CSS = `
.tetris-pause {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 24px calc(16px + env(safe-area-inset-right, 0px))
    calc(24px + env(safe-area-inset-bottom, 0px)) calc(16px + env(safe-area-inset-left, 0px));
  background: rgba(14, 15, 26, 0.72);
  backdrop-filter: blur(7px);
  -webkit-backdrop-filter: blur(7px);
  color: #d7dcf0;
  font-family: ui-monospace, "SF Mono", Menlo, monospace;
  text-align: center;
}
`;

/** One legend-style row: method label + keycap-chip entries, wrap-centred.
 *  Shared with the title legend (#legend) so both instruction surfaces speak
 *  the same visual language. */
export const groupRow = (group: ControlGroup, coarse: boolean) => {
  const row = document.createElement("div");
  row.style.cssText =
    "display:flex;flex-wrap:wrap;justify-content:center;align-items:center;" +
    `gap:7px 14px;font-size:${coarse ? 11 : 12}px;letter-spacing:0.4px;color:${INK}0.72)`;

  const label = document.createElement("b");
  label.textContent = METHOD_LABEL[group.method];
  label.style.cssText =
    "color:#8ea2ff;font-weight:600;font-size:11px;letter-spacing:2px;" +
    "text-transform:uppercase;margin-right:2px";
  row.append(label);

  for (const entry of group.entries) {
    const item = document.createElement("span");
    item.style.cssText = "white-space:nowrap";
    const key = document.createElement("kbd");
    key.textContent = entry.input;
    key.style.cssText =
      `font:inherit;color:#8ea2ff;background:rgba(20,22,36,0.66);border:1px solid ${LINE}0.28);` +
      "border-radius:5px;padding:1px 6px;margin-right:6px";
    item.append(key, document.createTextNode(entry.action));
    row.append(item);
  }

  return row;
};

const rule = (margin: string) => {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText =
    `width:min(64vw,380px);height:1px;margin:${margin};position:relative;` +
    `background:linear-gradient(90deg,transparent,${LINE}0.6),transparent)`;

  return el;
};

const renderContent = (overlay: HTMLElement) => {
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  const grid = document.createElement("div");
  grid.setAttribute("aria-hidden", "true");
  const gridMask = "radial-gradient(ellipse 62% 56% at 50% 46%,#000 30%,transparent 78%)";
  grid.style.cssText =
    "position:absolute;inset:-1px;pointer-events:none;" +
    `background-image:linear-gradient(${LINE}0.11) 1px,transparent 1px),` +
    `linear-gradient(90deg,${LINE}0.11) 1px,transparent 1px);` +
    `background-size:44px 44px;background-position:center;` +
    `mask-image:${gridMask};-webkit-mask-image:${gridMask}`;

  const title = document.createElement("div");
  title.textContent = "PAUSED";
  title.style.cssText =
    "position:relative;font:800 clamp(34px,7vw,64px)/1.1 system-ui,sans-serif;color:#fff;" +
    "letter-spacing:0.08em;text-indent:0.08em;" +
    "text-shadow:0 4px 0 rgba(0,0,0,0.4),0 0 32px rgba(120,134,255,0.4)";

  const hint = document.createElement("div");
  hint.textContent = coarse ? "tap anywhere to resume" : "click or press any key to resume";
  hint.style.cssText =
    `position:relative;margin-top:12px;font-size:${coarse ? 13 : 15}px;color:${INK}0.85);` +
    "text-shadow:0 2px 0 rgba(0,0,0,0.45)";

  const legend = document.createElement("div");
  legend.style.cssText =
    "position:relative;display:flex;flex-direction:column;align-items:center;" +
    "gap:13px;max-width:min(92vw,640px)";

  for (const group of controlGroups(CONTROLS)) {
    legend.append(groupRow(group, coarse));
  }

  overlay.append(grid, title, hint, rule("24px 0 20px"), legend);
};

/** show(): mount the overlay; hide(): fade it out. Both idempotent. */
export const { show, hide } = createPauseShell({
  className: "tetris-pause",
  css: CSS,
  fadeMs: 220,
  mute: { get: isMuted, set: setMuted },
  render: renderContent,
  styleId: "tetris-pause-style",
});

let recovery: { root: HTMLElement; unseal: () => void } | null = null;

/** Graphics cannot resume yet. This surface owns no shell keys or pad polling. */
export const showRecovery = () => {
  if (recovery) {
    return;
  }

  const root = document.createElement("div");
  root.id = "tetris-graphics-recovery";
  root.setAttribute("role", "status");
  root.setAttribute("aria-live", "polite");
  root.style.cssText =
    `position:fixed;inset:0;z-index:${PAUSE_OVERLAY_Z};display:grid;place-content:center;` +
    "padding:24px;background:rgba(14,15,26,.96);color:#d7dcf0;text-align:center;" +
    "font:14px/1.6 ui-monospace,monospace;user-select:none;touch-action:none";
  const title = document.createElement("strong");
  title.textContent = "GRAPHICS INTERRUPTED";
  title.style.cssText = "font-size:clamp(20px,5vw,32px);color:#8ea2ff;letter-spacing:.05em";
  const hint = document.createElement("div");
  hint.textContent = "Waiting for the display to recover.";
  root.append(title, hint);
  recovery = { root, unseal: sealPointerEvents(root) };
  document.body.append(root);
};

export const hideRecovery = () => {
  if (!recovery) {
    return;
  }

  recovery.unseal();
  recovery.root.remove();
  recovery = null;
};
