import type { ControlsManifest } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad";
import { neutral } from "./types.ts";
import type { Input, Player } from "./types.ts";

import { layouts, bindings } from "./keyboard.ts";

export const CONTROLS: ControlsManifest = [
  ...bindings().flatMap<ControlsManifest[number]>(([action = "", one = "", two = "", pad = ""]) => [
    { action, input: one, method: "keys" },
    { action: `P2 ${action}`, input: two, method: "keys" },
    { action, input: pad, method: "controller" },
  ]),
  { action: "Pause", input: "Esc", method: "keys" },
  { action: "Pause", input: "Start", method: "controller" },
  { action: "Move / aim", input: "Stick", method: "touch" },
  { action: "Strike / jump / special / dodge", input: "Buttons", method: "touch" },
];

const keys = new Set<string>();
const taps = new Set<string>();
const virtual = new Map<number, string>();

const pads = [0, 1].map(
  (index) =>
    new PhysicalGamepad({
      poll() {
        try {
          return [navigator.getGamepads?.()[index] ?? null];
        } catch {
          return [];
        }
      },
    }),
);

const code = (key: string) => key.replace("NumpadEnter", "Enter").replace("Numpad", "Digit");

export const pressKey = (key: string) => {
  keys.add(code(key));
  taps.add(code(key));
};

window.addEventListener(
  "keyup",
  (e) => {
    keys.delete(code(e.code));
  },
  true,
);

export const clearControls = () => {
  keys.clear();
  taps.clear();
  virtual.clear();
  stickX = 0;
  stickY = 0;
  stickId = null;

  for (const el of document.querySelectorAll("#touch .held")) {
    el.classList.remove("held");
  }

  document.querySelector<HTMLElement>("#thumb")?.style.removeProperty("transform");
};

export const poll = () => {
  for (const pad of pads) {
    pad.update();
  }

  return pads;
};

let stickX = 0;
let stickY = 0;
let stickId: number | null = null;

export const readInput = (player: Player, local: boolean) => {
  const keyboard = layouts[player];
  const pad = pads[player];
  const stick = pad?.getStick();
  const x = (stick?.dx ?? 0) + (player === 0 ? stickX : 0);
  const y = (stick?.dy ?? 0) + (player === 0 ? stickY : 0);

  const pressed = (key: keyof Input, button: string) => {
    const main = keyboard[key];
    const alias = layouts[1][key];

    return (
      keys.has(main) ||
      taps.has(main) ||
      (!local && (keys.has(alias) || taps.has(alias))) ||
      Boolean(pad?.isButtonDown(button)) ||
      (player === 0 && ([...virtual.values()].includes(key) || taps.has(key)))
    );
  };

  return {
    ...neutral,
    attack: pressed("attack", "x"),
    dodge: pressed("dodge", "rb"),
    grab: pressed("grab", "lb"),
    shield: pressed("shield", "lt") || Boolean(pad?.isButtonDown("rt")),
    smash: pressed("smash", "y"),
    down: pressed("down", "down") || y > 0.4,
    jump: pressed("jump", "a"),
    left: pressed("left", "left") || x < -0.28,
    right: pressed("right", "right") || x > 0.28,
    special: pressed("special", "b"),
    up: pressed("up", "up") || y < -0.4,
  };
};

export const flushTaps = () => {
  taps.clear();
};

export const setupTouch = (container: HTMLElement) => {
  container.innerHTML = `<div id="stick"><span id="thumb"></span></div>
  <button type="button" data-key="jump">Jump</button>
  <button type="button" data-key="attack">Strike</button>
  <button type="button" data-key="special">Special</button>
  <button type="button" data-key="shield">Shield</button>
  <button type="button" data-key="smash">Smash</button>
  <button type="button" data-key="grab">Grab</button>`;
  const stick = container.querySelector<HTMLElement>("#stick");
  const thumb = container.querySelector<HTMLElement>("#thumb");

  if (!(stick && thumb)) {
    return;
  }

  const move = (e: PointerEvent) => {
    if (e.pointerId !== stickId) {
      return;
    }

    const rect = stick.getBoundingClientRect();
    const dx = e.clientX - (rect.x + rect.width / 2);
    const dy = e.clientY - (rect.y + rect.height / 2);
    const range = rect.width * 0.36;
    const r = Math.max(range, Math.hypot(dx, dy));
    stickX = dx / r;
    stickY = dy / r;
    thumb.style.transform = `translate(${stickX * range}px,${stickY * range}px)`;
  };

  stick.addEventListener("pointerdown", (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    move(e);
  });
  stick.addEventListener("pointermove", move);
  stick.addEventListener("lostpointercapture", (e) => {
    if (stickId === e.pointerId) {
      stickId = null;
      stickX = 0;
      stickY = 0;
      thumb.style.transform = "";
    }
  });

  for (const button of container.querySelectorAll("button")) {
    button.addEventListener("pointerdown", (e) => {
      const { key } = button.dataset;

      if (key === undefined) {
        return;
      }

      virtual.set(e.pointerId, key);
      taps.add(key);
      button.classList.add("held");
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener("lostpointercapture", (e) => {
      virtual.delete(e.pointerId);
      button.classList.remove("held");
    });
  }

  container.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });
};
