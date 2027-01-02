/* oxlint-disable no-bitwise -- held mouse buttons as a bitmask, like MouseEvent.buttons */
import { isCoarsePointer } from "@repo/embed";
import { PhysicalGamepad, attachDomGamepad } from "@vibedgames/gamepad/dom";
import type { DomGamepad } from "@vibedgames/gamepad/dom";

import { clamp, mix } from "./core/math.ts";

export const IS_TOUCH = isCoarsePointer();

const STEER = new Set([
  "KeyA",
  "KeyD",
  "KeyW",
  "KeyS",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

const GAME_KEYS = new Set([
  ...STEER,
  "Space",
  "KeyX",
  "KeyC",
  "KeyF",
  "KeyQ",
  "KeyE",
  "ShiftLeft",
  "ShiftRight",
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
]);

const MIDDLE_HOLD = 0.225;

export interface Frame {
  keyX: number;
  keyY: number;
  stickX: number;
  stickY: number;
  mouse: { active: boolean; h: number; v: number; x: number; y: number };
  fire: boolean;
  special: boolean;
  boost: boolean;
  pursue: boolean;
  roll: number;
  swap: number;
  pick: number;
}

const isMouse = (e: PointerEvent | MouseEvent) =>
  !("pointerType" in e) || e.pointerType === "mouse" || e.pointerType === "";

const bottom = (v: { height: number; inset: { bottom: number } }, k: number) =>
  v.height - k - v.inset.bottom;

const right = (v: { width: number; inset: { right: number } }, k: number) =>
  v.width - k - v.inset.right;

const curveStick = (v: number) => {
  const n = clamp((Math.abs(v) - 0.088) / 0.912);

  return Math.sign(v) * n * (0.54 + 0.46 * n);
};

export class Input {
  enabled = true;
  flying = false;
  sensitivity = 1;
  readonly keys = new Set<string>();
  private readonly touch: DomGamepad;
  private readonly pad = new PhysicalGamepad({ stickDeadZone: 0.12 });
  private readonly mouse = { active: false, h: 0, v: 0, x: 0, y: 0 };
  private buttons = 0;
  private tapFire = 0;
  private tapSpecial = 0;
  private rollQueued = 0;
  private swapQueued = 0;
  private pickQueued = -1;
  private wheel = 0;
  private wheelTime = 0;
  private middleSign = 0;
  private middleElapsed = 0;
  private middleStart = 0;
  private pursueToggle = false;
  private readonly field: HTMLElement;

  constructor(field: HTMLElement) {
    this.field = field;
    window.addEventListener("keydown", (e) => {
      if (!this.enabled) {
        return;
      }

      if (this.flying && GAME_KEYS.has(e.code)) {
        e.preventDefault();
      }

      if (!e.repeat && this.flying) {
        if (e.code === "KeyQ") {
          this.rollQueued = -1;
        } else if (e.code === "KeyE") {
          this.rollQueued = 1;
        } else if (e.code === "KeyC") {
          this.swapQueued = 1;
        } else if (e.code === "Space") {
          this.tapFire = 0.176;
        } else if (e.code === "KeyX") {
          this.tapSpecial = 0.246;
        } else if (/^Digit[1-4]$/u.test(e.code)) {
          this.pickQueued = Number(e.code.slice(5)) - 1;
        }
      }

      if (STEER.has(e.code)) {
        this.mouse.active = false;
      }

      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener("blur", () => {
      this.clear();
    });

    const onField = (e: Event) =>
      e.target === this.field ||
      e.target === document.body ||
      this.field.contains(e.target instanceof Node ? e.target : null);

    window.addEventListener(
      "pointermove",
      (e) => {
        if (
          !isMouse(e) ||
          !this.flying ||
          !this.enabled ||
          this.pursueToggle ||
          this.held("KeyF")
        ) {
          return;
        }

        for (const code of STEER) {
          if (this.keys.has(code)) {
            return;
          }
        }

        const W = window.innerWidth;
        const H = window.innerHeight;
        this.mouse.active = true;
        this.mouse.x = clamp(e.clientX, 0, W);
        this.mouse.y = clamp(e.clientY, 0, H);
        const gain = [0.985, 1.12, 1.27][this.sensitivity] ?? 1.12;
        this.mouse.h = this.axis(this.mouse.x - W * 0.5, Math.min(W * 0.414, H * 0.53) / gain);
        this.mouse.v = this.axis(H * 0.5 - this.mouse.y, Math.min(H * 0.401, W * 0.55) / gain);
      },
      true,
    );
    window.addEventListener(
      "mousedown",
      (e) => {
        if (!this.flying || !this.enabled || !onField(e) || e.button > 2) {
          return;
        }

        e.preventDefault();

        if (e.button === 0) {
          this.buttons |= 1;
          this.tapFire = 0.176;
        } else if (e.button === 2) {
          this.buttons |= 2;
          this.tapSpecial = 0.246;
        } else {
          this.middleSign = e.clientX < window.innerWidth * 0.5 ? -1 : 1;
          this.middleStart = e.timeStamp;
          this.middleElapsed = 0;
        }
      },
      true,
    );
    window.addEventListener(
      "mouseup",
      (e) => {
        if (e.button === 0) {
          this.buttons &= ~1;
        } else if (e.button === 2) {
          this.buttons &= ~2;
        } else if (e.button === 1 && this.middleSign) {
          if (
            this.middleElapsed < MIDDLE_HOLD &&
            e.timeStamp - this.middleStart < MIDDLE_HOLD * 1000
          ) {
            this.rollQueued = this.middleSign;
          }

          this.middleSign = 0;
          this.middleElapsed = 0;
        }
      },
      true,
    );
    document.documentElement.addEventListener("mouseleave", () => {
      this.releaseMouse();
    });

    for (const name of ["contextmenu", "auxclick"]) {
      window.addEventListener(name, (e) => {
        if (this.flying) {
          e.preventDefault();
        }
      });
    }

    window.addEventListener(
      "wheel",
      (e) => {
        if (!this.flying || !e.deltaY || e.ctrlKey || e.metaKey) {
          return;
        }

        e.preventDefault();
        const change = e.deltaY * ([1, 32, window.innerHeight][e.deltaMode] ?? 1);

        if (e.timeStamp - this.wheelTime > 160 || Math.sign(this.wheel) !== Math.sign(change)) {
          this.wheel = 0;
        }

        this.wheelTime = e.timeStamp;
        this.wheel += change;

        if (Math.abs(this.wheel) >= 48 || e.deltaMode) {
          this.swapQueued = Math.sign(this.wheel);
          this.wheel = 0;
        }
      },
      { passive: false },
    );
    this.touch = attachDomGamepad({
      buttons: [
        {
          id: "fire",
          label: "FIRE",
          position: (v) => ({ x: right(v, 74), y: bottom(v, 86) }),
          radius: 52,
        },
        {
          id: "special",
          label: "GADGET",
          position: (v) => ({ x: right(v, 88), y: bottom(v, 196) }),
          radius: 38,
        },
        {
          id: "roll",
          label: "ROLL",
          position: (v) => ({ x: right(v, 186), y: bottom(v, 62) }),
          radius: 34,
        },
        {
          id: "pursue",
          label: "CHASE",
          position: (v) => ({ x: right(v, 190), y: bottom(v, 160) }),
          radius: 34,
        },
        {
          id: "swap",
          label: "SWAP",
          position: (v) => ({ x: right(v, 274), y: bottom(v, 104) }),
          radius: 30,
        },
        {
          id: "boost",
          label: "BOOST",
          position: (v) => ({ x: 74 + v.inset.left, y: bottom(v, 250) }),
          radius: 36,
        },
      ],
      onButtonDown: (id) => {
        if (id === "roll") {
          const s = this.touch.getStick();
          this.rollQueued = s.active && s.dx < -4 ? -1 : 1;
        } else if (id === "swap") {
          this.swapQueued = 1;
        } else if (id === "pursue") {
          this.pursueToggle = !this.pursueToggle;
        } else if (id === "fire") {
          this.tapFire = 0.176;
        } else if (id === "special") {
          this.tapSpecial = 0.246;
        }
      },
      render: { tint: "#ffbf20" },
      sticks: [
        {
          id: "move",
          deadZone: 6,
          hint: (v) => ({ x: v.width * 0.36, y: v.height * 0.55 }),
          radius: 64,
          region: (p, v) => p.x < v.width * 0.5 && p.y > v.height * 0.25,
        },
      ],
      visible: "coarse",
    });
    this.touch.setVisible(false);
  }

  private axis(distance: number, radius: number) {
    const dead = Math.min(window.innerWidth, window.innerHeight) * 0.019;
    const amount = clamp((Math.abs(distance) - dead) / Math.max(1, radius - dead));
    const fine = 0.59 + (this.sensitivity - 1) * 0.143;

    return Math.sign(distance) * amount * mix(fine, 1, amount);
  }

  held(...codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  releaseMouse() {
    this.mouse.active = false;
    this.mouse.h = 0;
    this.mouse.v = 0;
  }

  setFlying(on: boolean) {
    this.flying = on;
    this.touch.setVisible(on && IS_TOUCH);
    this.field.style.cursor = on && !IS_TOUCH ? "none" : "";

    if (!on) {
      this.clear();
    }
  }

  get pursuitToggled() {
    return this.pursueToggle;
  }

  set pursuitToggled(on: boolean) {
    this.pursueToggle = on;
  }

  clear() {
    this.keys.clear();
    this.buttons = 0;
    this.tapFire = 0;
    this.tapSpecial = 0;
    this.rollQueued = 0;
    this.swapQueued = 0;
    this.pickQueued = -1;
    this.middleSign = 0;
    this.pursueToggle = false;
    this.releaseMouse();
  }

  private stick() {
    const ts = this.touch.getStick();
    const ps = this.pad.getStick("left");

    if (ts.active && !ts.inDeadZone) {
      return [clamp(ts.dx / 64, -1, 1), clamp(-ts.dy / 64, -1, 1)] as const;
    }

    if (ps.active) {
      return [clamp(ps.dx, -1, 1), clamp(-ps.dy, -1, 1)] as const;
    }

    return [0, 0] as const;
  }

  private padButtons() {
    if (this.pad.justPressed("lb")) {
      this.rollQueued = -1;
    }

    if (this.pad.justPressed("rb")) {
      this.rollQueued = 1;
    }

    if (this.pad.justPressed("y")) {
      this.swapQueued = 1;
    }

    if (this.pad.justPressed("b")) {
      this.pursueToggle = !this.pursueToggle;
    }
  }

  private boosting() {
    return (
      this.held("ShiftLeft", "ShiftRight") ||
      this.middleElapsed >= MIDDLE_HOLD ||
      this.touch.isButtonDown("boost") ||
      this.pad.isButtonDown("lt")
    );
  }

  private firing() {
    const mouse = this.tapFire > 0 || (this.buttons & 1) !== 0;

    return (
      mouse ||
      this.held("Space") ||
      this.touch.isButtonDown("fire") ||
      this.pad.isButtonDown("rt") ||
      this.pad.isButtonDown("a")
    );
  }

  private specialHeld() {
    const mouse = this.tapSpecial > 0 || (this.buttons & 2) !== 0;

    return (
      mouse || this.held("KeyX") || this.touch.isButtonDown("special") || this.pad.isButtonDown("x")
    );
  }

  read(dt: number) {
    this.pad.update();
    this.touch.update();

    if (this.middleSign) {
      this.middleElapsed += dt;
    }

    this.tapFire = Math.max(0, this.tapFire - dt);
    this.tapSpecial = Math.max(0, this.tapSpecial - dt);
    const [stickX, stickY] = this.stick();
    this.padButtons();
    const kx = Number(this.held("KeyD", "ArrowRight")) - Number(this.held("KeyA", "ArrowLeft"));
    const ky = Number(this.held("KeyW", "ArrowUp")) - Number(this.held("KeyS", "ArrowDown"));

    if (kx || ky || stickX || stickY) {
      this.pursueToggle &&= !(stickX || stickY || kx || ky);
    }

    const frame = {
      boost: this.boosting(),
      fire: this.firing(),
      keyX: kx,
      keyY: ky,
      mouse: { ...this.mouse },
      pick: this.pickQueued,
      pursue: this.held("KeyF") || this.pursueToggle,
      roll: this.rollQueued,
      special: this.specialHeld(),
      stickX: curveStick(stickX),
      stickY: curveStick(stickY),
      swap: this.swapQueued,
    } satisfies Frame;

    this.rollQueued = 0;
    this.swapQueued = 0;
    this.pickQueued = -1;

    if (!this.enabled) {
      return {
        ...frame,
        boost: false,
        fire: false,
        keyX: 0,
        keyY: 0,
        pursue: false,
        roll: 0,
        special: false,
        stickX: 0,
        stickY: 0,
        swap: 0,
      };
    }

    return frame;
  }

  padConfirm() {
    return this.pad.justPressed("a") || this.pad.justPressed("start");
  }

  padStart() {
    return this.pad.justPressed("start");
  }
}
