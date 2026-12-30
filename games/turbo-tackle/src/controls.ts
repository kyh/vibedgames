import type { ControlsManifest } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad";

import type { Input, Team } from "./sim.ts";
import "./touch.css";

export const CONTROLS: ControlsManifest = [
  { action: "drive / reverse", input: "W / S", method: "keys" },
  { action: "steer", input: "A / D", method: "keys" },
  { action: "toggle ball cam", input: "C", method: "keys" },
  { action: "wide view", input: "V", method: "keys" },
  { action: "powerslide", input: "E", method: "keys" },
  { action: "boost", input: "LEFT SHIFT", method: "keys" },
  { action: "jump · tap again to dash", input: "SPACE", method: "keys" },
  { action: "P2 drive", input: "ARROWS", method: "keys" },
  { action: "P2 powerslide", input: "/", method: "keys" },
  { action: "P2 boost", input: "RIGHT SHIFT", method: "keys" },
  { action: "P2 jump · tap again to dash", input: "ENTER", method: "keys" },
  { action: "drive", input: "DRAG STICK", method: "touch" },
  { action: "switch camera", input: "CAMERA", method: "touch" },
  { action: "boost", input: "HOLD BOOST", method: "touch" },
  { action: "jump · tap again to dash", input: "JUMP", method: "touch" },
  { action: "steer", input: "L-STICK / D-PAD", method: "controller" },
  { action: "gas / brake", input: "RT / LT", method: "controller" },
  { action: "powerslide", input: "X", method: "controller" },
  { action: "wide view", input: "LB", method: "controller" },
  { action: "toggle ball cam", input: "Y", method: "controller" },
  { action: "boost", input: "B", method: "controller" },
  { action: "jump · tap again to dash", input: "A", method: "controller" },
];

type Mode = "solo" | "duo" | null;

const driveKeys = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyE",
  "Slash",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
  "Space",
  "Enter",
  "NumpadEnter",
]);

const idle = () => ({ boost: false, jump: false, x: 0, y: 0 });

const bindPointer = (node: HTMLElement, move: (e: PointerEvent) => void, release: () => void) => {
  let pointer: number | null = null;

  const clear = () => {
    pointer = null;
    node.classList.remove("held");
    release();
  };

  node.addEventListener("pointerdown", (event) => {
    event.preventDefault();

    if (pointer !== null) {
      return;
    }

    node.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    node.classList.add("held");
    move(event);
  });
  node.addEventListener("pointermove", (event) => {
    if (pointer === event.pointerId) {
      move(event);
    }
  });

  const end = (e: PointerEvent) => {
    if (e.pointerId === pointer) {
      clear();
    }
  };

  node.addEventListener("pointerup", end);
  node.addEventListener("pointercancel", end);
  node.addEventListener("lostpointercapture", end);

  return clear;
};

const touchPad = (touch: HTMLElement, team: Team, jump: () => void) => {
  const state = idle();
  const group = document.createElement("div");
  group.className = team === 0 ? "driver home" : "driver away";
  const stick = document.createElement("div");
  stick.className = "stick";
  const knob = document.createElement("div");
  stick.append(knob);
  group.append(stick);

  const move = (event: PointerEvent) => {
    const { left, top, width } = stick.getBoundingClientRect();
    const x = event.clientX - left - width / 2;
    const y = event.clientY - top - width / 2;
    const radius = width * 0.31;
    const distance = Math.hypot(x, y);
    const scale = Math.min(1, radius / (distance || 1));
    knob.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
    const strength = Math.min(1, Math.max(0, (distance - 5) / (radius - 5))) / (distance || 1);
    state.x = x * strength;
    state.y = y * strength;
  };

  const center = bindPointer(stick, move, () => {
    state.x = 0;
    state.y = 0;
    knob.style.transform = "";
  });

  const button = (action: "jump" | "boost") => {
    const node = document.createElement("button");
    node.type = "button";
    node.tabIndex = -1;
    node.setAttribute("aria-label", `Player ${team + 1} ${action}`);
    node.className = action;
    node.textContent = action.toUpperCase();
    group.append(node);

    return bindPointer(
      node,
      () => {
        if (action === "jump" && !state.jump) {
          jump();
        }

        state[action] = true;
      },
      () => {
        state[action] = false;
      },
    );
  };

  const reset = [center, button("boost"), button("jump")];
  touch.append(group);

  return {
    clear: () => {
      for (const release of reset) {
        release();
      }
    },
    state,
  };
};

const touchFacing = (team: Team) =>
  team === 1 && window.innerHeight >= window.innerWidth ? -1 : 1;

export class Controls {
  private mode: Mode = null;
  private readonly touch: HTMLElement;
  private readonly fingers: Record<Team, ReturnType<typeof touchPad>>;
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
    field.addEventListener("mousedown", (event) => {
      if (this.mode && event.button === 0) {
        this.keys.add("MouseBoost");
      }

      if (this.mode && event.button === 2) {
        this.jumps.add(0);
      }
    });
    window.addEventListener("mouseup", (event) => {
      if (event.button === 0) {
        this.keys.delete("MouseBoost");
      }
    });
    this.touch = touch;
    this.fingers = [
      touchPad(touch, 0, () => {
        this.jumps.add(0);
      }),
      touchPad(touch, 1, () => {
        this.jumps.add(1);
      }),
    ];
    window.addEventListener("keydown", (event) => {
      const { code } = event;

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
      this.keys.delete(event.code);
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
    this.waitForRelease = this.pad.isButtonDown("a");
    this.touch.dataset.mode = mode ?? "";
  }

  update() {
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
    const touch = this.fingers[team].state;
    const facing = touchFacing(team);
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
      dashY: y + touch.y * facing + vertical,
      x: x + touch.x * facing + stick.dx * strength,
      y: y + touch.y * facing + throttle,
    };
  }
}
