import { controlHints } from "@repo/embed";
import type { ControlsManifest } from "@repo/embed";
import { PhysicalGamepad, stickDirection4 } from "@vibedgames/gamepad/dom";

import type { Input, Team } from "./sim.ts";
import { touchPad } from "./touch.ts";
import "./touch.css";

const bindings = [
  { action: "drive", codes: ["KeyW", "ArrowUp"], key: "W", pad: "rt" },
  { action: "brake", codes: ["KeyS", "ArrowDown"], key: "S", pad: "lt" },
  { action: "steer", codes: ["KeyA", "KeyD", "ArrowLeft", "ArrowRight"], key: "A D", pad: "stick" },
  { action: "ball cam", codes: ["KeyC"], key: "C", pad: "y" },
  { action: "slide", codes: ["KeyE", "Slash"], key: "E", pad: "x" },
  { action: "jump", codes: ["Space", "MouseJump"], key: "Space", pad: "a" },
  { action: "boost", codes: ["ShiftLeft", "ShiftRight", "MouseBoost"], key: "Shift", pad: "b" },
  { action: "wide", codes: ["KeyV", "KeyT"], key: "V", pad: "lb" },
];

export const CONTROLS: ControlsManifest = [
  ...bindings.map(({ action, key }) => ({ action, input: key, method: "keys" as const })),
  ...bindings.map(({ action, pad }) => ({ action, input: pad, method: "controller" as const })),
  { action: "boost", input: "LMB", method: "mouse" },
  { action: "jump", input: "RMB", method: "mouse" },
  { action: "P2 drive", input: "Arrows", method: "keys" },
  { action: "P2 slide", input: "/", method: "keys" },
  { action: "P2 boost", input: "Right Shift", method: "keys" },
  { action: "P2 jump", input: "Enter", method: "keys" },
  { action: "drive", input: "Drag stick", method: "touch" },
  { action: "switch camera", input: "Camera", method: "touch" },
  { action: "boost", input: "Hold boost", method: "touch" },
  { action: "jump", input: "Jump", method: "touch" },
];

const hints = (method: "keys" | "controller") =>
  controlHints(
    CONTROLS.filter((entry) => entry.method === method && !entry.action.startsWith("P2")),
    { coarse: false, padConnected: true },
  );

const inputMonitor = (parent: HTMLElement) => {
  const panel = document.createElement("div");
  panel.className = "bindings";
  panel.setAttribute("aria-hidden", "true");
  parent.append(panel);

  const keyboard = hints("keys");
  const controller = hints("controller");

  const cells = bindings.map(({ action }) => {
    const cell = document.createElement("span");
    const label = document.createElement("b");
    cell.append(label, action);
    panel.append(cell);

    return { cell, label };
  });

  let last: boolean | undefined;

  return (keys: Set<string>, pad: PhysicalGamepad) => {
    const { connected } = pad;
    const labels = connected ? controller : keyboard;

    for (const [i, binding] of bindings.entries()) {
      const item = cells[i];

      if (!item) {
        continue;
      }

      if (connected !== last) {
        item.label.textContent = labels[i]?.[0] ?? binding.key;
      }

      const active =
        binding.pad === "stick" ? pad.getStick().active : pad.isButtonDown(binding.pad);

      item.cell.classList.toggle("held", active || binding.codes.some((code) => keys.has(code)));
    }

    last = connected;
  };
};

type Mode = "solo" | "duo" | null;

const driveKeys = new Set(["Enter", "NumpadEnter", ...bindings.flatMap(({ codes }) => codes)]);

export const keyCode = ({ code, key, location }: KeyboardEvent) => {
  if (code) {
    return code;
  }

  if (key === "Shift") {
    return location === 2 ? "ShiftRight" : "ShiftLeft";
  }

  if (key === " ") {
    return "Space";
  }

  return /^[a-z]$/iu.test(key) ? `Key${key.toUpperCase()}` : key;
};

const idle = () => ({ boost: false, jump: false, x: 0, y: 0 });

export class Controls {
  private mode: Mode = null;
  private readonly touch: HTMLElement;
  private readonly fingers: Record<Team, ReturnType<typeof touchPad>>;
  private readonly monitor: ReturnType<typeof inputMonitor>;
  private direction: string | null = null;
  private readonly keys = new Set<string>();
  private readonly jumps = new Set<Team>();
  private connected: (Gamepad | null)[] = [];
  private gamepadBlocked = false;
  private waitForRelease = false;
  readonly pad = new PhysicalGamepad({ poll: () => this.connected });
  private readonly second = new PhysicalGamepad({ poll: () => this.connected.slice(1) });

  constructor(touch: HTMLElement, field: HTMLElement) {
    field.addEventListener("contextmenu", (event) => {
      event.preventDefault();
    });
    field.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") {
        event.preventDefault();
      }
    });
    field.addEventListener("mousedown", (event) => {
      if (this.mode && event.button === 0) {
        this.keys.add("MouseBoost");
      }

      if (this.mode && event.button === 2) {
        this.keys.add("MouseJump");
        this.jumps.add(0);
      }
    });
    window.addEventListener("mouseup", (event) => {
      this.keys.delete(event.button === 2 ? "MouseJump" : "MouseBoost");
    });
    window.addEventListener("pointercancel", (event) => {
      if (event.pointerType === "mouse") {
        this.keys.delete("MouseBoost");
        this.keys.delete("MouseJump");
      }
    });
    this.touch = touch;
    this.monitor = inputMonitor(touch);
    this.fingers = [
      touchPad(touch, field, 0, () => {
        this.jumps.add(0);
      }),
      touchPad(touch, field, 1, () => {
        this.jumps.add(1);
      }),
    ];
    window.addEventListener("keydown", (event) => {
      const code = keyCode(event);

      if (!this.mode || !driveKeys.has(code) || event.altKey || event.metaKey || event.ctrlKey) {
        return;
      }

      event.preventDefault();

      if (!event.repeat) {
        this.keys.add(code);

        if (code === "Space") {
          this.jumps.add(0);
        }

        if (this.mode === "duo" && (code === "Enter" || code === "NumpadEnter")) {
          this.jumps.add(1);
        }
      }
    });
    window.addEventListener("keyup", (event) => {
      this.keys.delete(keyCode(event));
    });
    window.addEventListener("blur", () => {
      this.clear();
    });
  }

  private clear() {
    this.keys.clear();
    this.jumps.clear();
    this.fingers[0].clear();
    this.fingers[1].clear();
  }

  setMode(mode: Mode) {
    this.clear();
    this.mode = mode;
    this.fingers[0].setMode(mode);
    this.fingers[1].setMode(mode);
    this.waitForRelease = this.pad.isButtonDown("a");
    this.touch.dataset.mode = mode ?? "";
  }

  update() {
    this.fingers[0].update();
    this.fingers[1].update();
    this.updatePads();

    if (this.mode === "solo") {
      this.monitor(this.keys, this.pad);
    }
  }

  menuStep() {
    const stick = this.pad.getStick();
    const direction = stick.magnitude > 0.5 ? stickDirection4(stick) : null;
    const changed = direction !== this.direction;
    this.direction = direction;

    if (this.pad.justPressed("down") || this.pad.justPressed("right")) {
      return 1;
    }

    if (this.pad.justPressed("left") || this.pad.justPressed("up")) {
      return -1;
    }

    if (!changed || !direction) {
      return 0;
    }

    return direction === "up" || direction === "left" ? -1 : 1;
  }

  private updatePads() {
    if (this.gamepadBlocked) {
      return;
    }

    try {
      this.connected = navigator.getGamepads?.().filter((pad) => pad?.connected === true) ?? [];
    } catch {
      this.gamepadBlocked = true;
      this.connected = [];
    }

    this.pad.update();
    this.second.update();

    if (!this.pad.isButtonDown("a")) {
      this.waitForRelease = false;
    }
  }

  matchPressed(button: string, duo: boolean) {
    return this.pad.justPressed(button) || (duo && this.second.justPressed(button));
  }

  private jumpHeld(team: Team) {
    return team === 0
      ? this.keys.has("Space")
      : this.keys.has("Enter") || this.keys.has("NumpadEnter");
  }

  private buttons(team: Team, controller: PhysicalGamepad, arrows: boolean, touch: Input) {
    const held = this.keys;
    const tap = this.jumps.delete(team);

    const padJump =
      controller.isButtonDown("a") && (controller !== this.pad || !this.waitForRelease);

    const drive = team === 0 && (held.has("ShiftLeft") || held.has("MouseBoost"));
    const brakeTurn = team === 0 && held.has("KeyE");

    return {
      boost:
        touch.boost || drive || (arrows && held.has("ShiftRight")) || controller.isButtonDown("b"),
      jump: tap || this.jumpHeld(team) || touch.jump || padJump,
      slide:
        brakeTurn ||
        (arrows && held.has("Slash")) ||
        controller.isButtonDown("x") ||
        Math.abs(touch.x) > 0.88,
    };
  }

  read(team: Team) {
    if (!this.mode || (team === 1 && this.mode === "solo")) {
      return idle();
    }

    const held = this.keys;
    const arrows = team === 1 || this.mode === "solo";
    const touch = this.fingers[team].read();
    const first = this.mode === "solo" || this.second.connected ? 0 : 1;
    const controller = team === first ? this.pad : this.second;
    const stick = controller.getStick();
    const strength = stick.magnitude / (stick.distance || 1);

    const down = (letter: string, arrow: string, direction: string) =>
      (team === 0 && held.has(letter)) ||
      (arrows && held.has(arrow)) ||
      controller.isButtonDown(direction);

    const x =
      Number(down("KeyD", "ArrowRight", "right")) - Number(down("KeyA", "ArrowLeft", "left"));

    const y = Number(down("KeyS", "ArrowDown", "down")) - Number(down("KeyW", "ArrowUp", "up"));
    const trigger = controller.buttonValue("lt") - controller.buttonValue("rt");
    const axis = stick.dy * strength;
    const vertical = Math.sign(axis) * Math.max(0, (Math.abs(axis) - 0.22) / 0.78);
    const throttle = Math.abs(trigger) > 0.05 ? trigger : vertical;

    return {
      ...this.buttons(team, controller, arrows, touch),
      dashY: y + touch.y + vertical,
      x: x + touch.x + stick.dx * strength,
      y: y + touch.y + throttle,
    };
  }
}
