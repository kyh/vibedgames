import { isCoarsePointer } from "@repo/embed";
import type { ControlsManifest } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad";
import { el } from "./kit.ts";
import { chest, eye, visible } from "./motion.ts";
import type { Input, Match } from "./sim.ts";

export const CONTROLS: ControlsManifest = [
  { action: "move", input: "WASD", method: "keys" },
  { action: "jump", input: "Space", method: "keys" },
  { action: "skill 1", input: "Shift", method: "keys" },
  { action: "skill 2", input: "E", method: "keys" },
  { action: "reload", input: "R", method: "keys" },
  { action: "pause", input: "Esc", method: "keys" },
  { action: "aim", input: "Arrows", method: "keys" },
  { action: "aim", input: "Mouse", method: "mouse" },
  { action: "fire", input: "LMB", method: "mouse" },
  { action: "skill 2", input: "RMB", method: "mouse" },
  { action: "move", input: "Left stick", method: "touch" },
  { action: "aim", input: "Drag right", method: "touch" },
  { action: "fire", input: "Hold target", method: "touch" },
  { action: "jump", input: "Up arrow", method: "touch" },
  { action: "skill 1", input: "Left skill", method: "touch" },
  { action: "skill 2", input: "Right skill", method: "touch" },
  { action: "reload", input: "Circle arrow", method: "touch" },
  { action: "move", input: "Left stick", method: "controller" },
  { action: "aim", input: "Right stick", method: "controller" },
  { action: "fire", input: "RT", method: "controller" },
  { action: "jump", input: "A", method: "controller" },
  { action: "skill 1", input: "B", method: "controller" },
  { action: "skill 2", input: "Y", method: "controller" },
  { action: "reload", input: "X", method: "controller" },
  { action: "pause", input: "Start", method: "controller" },
];

const keyAction = new Map([
  ["Space", "jump"],
  ["ShiftLeft", "shift"],
  ["ShiftRight", "shift"],
  ["KeyE", "ability"],
  ["KeyR", "reload"],
]);

const directions = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

const boundPitch = (value: number) => Math.min(1.48, Math.max(-1.48, value));

const STICK_HINT_DRAG = 0.25;

interface Finger {
  id: number;
  x: number;
  y: number;
}

export class Controller {
  readonly touch = isCoarsePointer();
  sensitivity = 1;
  private readonly game = el("game");
  private readonly stick = el("stick");
  private readonly knob = this.stick.querySelector("div");
  private readonly pressed = new Set<string>();
  private readonly taps = new Set<string>();
  private active = false;
  private locked = false;
  private yaw = 0;
  private pitch = 0;
  private mouseHeld = false;
  private shooting: number | null = null;
  private aiming: Finger | null = null;
  private moving: Finger | null = null;
  private home = { x: 0, y: 0 };
  private forward = 0;
  private right = 0;

  private readonly pad = new PhysicalGamepad({
    bindings: {
      ability: ["y", "rb"],
      fire: ["rt"],
      jump: ["a"],
      reload: ["x"],
      shift: ["b", "lb"],
    },
  });
  private readonly pause: () => void;

  constructor(pause: () => void) {
    this.pause = pause;
    document.addEventListener("pointerlockchange", () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === this.game;

      if (this.locked && !this.active) {
        document.exitPointerLock();
      }

      if (wasLocked && !this.locked && this.active) {
        this.pause();
      }
    });
    window.addEventListener("keydown", (e) => {
      if (!this.active || e.altKey || e.metaKey || e.ctrlKey) {
        return;
      }

      const action = keyAction.get(e.code);

      if (action === undefined && !directions.has(e.code)) {
        return;
      }

      e.preventDefault();

      if (action !== undefined && !e.repeat) {
        this.taps.add(action);
      }

      this.pressed.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.pressed.delete(e.code);
    });
    this.game.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });
    this.game.addEventListener("mousedown", (e) => {
      if (!this.active || Controller.button(e) !== undefined) {
        return;
      }

      e.preventDefault();

      if (e.button === 2) {
        this.taps.add("ability");
      }

      if (e.button === 0) {
        this.mouseHeld = true;
        this.taps.add("fire");
      }
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) {
        this.mouseHeld = false;
      }
    });
    window.addEventListener("mousemove", (e) => {
      if (!this.active || !(this.locked || this.mouseHeld)) {
        return;
      }

      this.look(e.movementX, e.movementY, 0.00265);
    });
    this.game.addEventListener("pointerdown", (e) => {
      this.pointerDown(e);
    });
    window.addEventListener("pointermove", (e) => {
      this.pointerMove(e);
    });
    window.addEventListener("pointerup", (e) => {
      this.release(e.pointerId);
    });
    window.addEventListener("pointercancel", (e) => {
      this.release(e.pointerId);
    });
  }

  private static button(e: MouseEvent) {
    return e.target instanceof Element ? e.target.closest("button")?.id : undefined;
  }

  private look(x: number, y: number, rate: number) {
    this.yaw -= x * rate * this.sensitivity;
    this.pitch = boundPitch(this.pitch - y * rate * this.sensitivity);
  }

  private pointerDown(e: PointerEvent) {
    if (!this.active) {
      return;
    }

    const button = Controller.button(e);

    if (button !== undefined && button !== "shoot") {
      e.preventDefault();
      this.taps.add(button);

      return;
    }

    if (e.pointerType === "mouse" && button === undefined) {
      return;
    }

    e.preventDefault();
    const finger = { id: e.pointerId, x: e.clientX, y: e.clientY };

    if (button === "shoot") {
      this.shooting = e.pointerId;
      this.taps.add("fire");
    }

    if (button === undefined && finger.x < this.game.clientWidth * 0.46 && !this.moving) {
      this.beginMove(finger);
    } else {
      this.aiming = finger;
    }
  }

  private beginMove(finger: Finger) {
    const rect = this.stick.getBoundingClientRect();
    this.home = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    this.moving = finger;
    this.stick.classList.add("held");
    this.placeStick(finger);
  }

  private placeStick({ x, y }: { x: number; y: number }) {
    this.stick.style.transform = `translate(${x - this.home.x}px,${y - this.home.y}px)`;
  }

  private stickRadius() {
    return Math.max(1, this.stick.clientWidth * 0.36);
  }

  private dragStick(base: Finger, x: number, y: number) {
    const radius = this.stickRadius();
    const distance = Math.hypot(x - base.x, y - base.y);

    if (distance > radius) {
      base.x += (x - base.x) * (1 - radius / distance);
      base.y += (y - base.y) * (1 - radius / distance);
      this.placeStick(base);
    }

    if (distance > radius * STICK_HINT_DRAG) {
      this.stick.classList.add("used");
    }

    this.pushStick(x - base.x, y - base.y);
  }

  private pushStick(dx: number, dy: number) {
    const radius = this.stickRadius();
    const norm = Math.max(radius, Math.hypot(dx, dy));
    this.right = dx / norm;
    this.forward = -dy / norm;

    if (this.knob) {
      this.knob.style.transform = `translate(${this.right * radius}px,${-this.forward * radius}px)`;
    }
  }

  private pointerMove(e: PointerEvent) {
    if (this.moving?.id === e.pointerId) {
      this.dragStick(this.moving, e.clientX, e.clientY);
    }

    if (this.aiming?.id === e.pointerId) {
      const rate = 3.6 / Math.max(320, Math.min(this.game.clientWidth, this.game.clientHeight));
      this.look(e.clientX - this.aiming.x, e.clientY - this.aiming.y, rate);
      this.aiming.x = e.clientX;
      this.aiming.y = e.clientY;
    }
  }

  private release(id: number) {
    if (this.shooting === id) {
      this.shooting = null;
    }

    if (this.aiming?.id === id) {
      this.aiming = null;
    }

    if (this.moving?.id === id) {
      this.moving = null;
      this.pushStick(0, 0);
      this.stick.classList.remove("held");
      this.stick.style.transform = "";
    }
  }

  private clear() {
    this.pressed.clear();
    this.taps.clear();
    this.mouseHeld = false;
    this.shooting = null;
    this.aiming = null;

    if (this.moving) {
      this.release(this.moving.id);
    }
  }

  reset() {
    this.clear();
    this.yaw = 0;
    this.pitch = 0;
  }

  activate() {
    this.active = true;

    if (!this.touch && document.pointerLockElement !== this.game) {
      void this.lockPointer();
    }
  }

  private async lockPointer() {
    try {
      await this.game.requestPointerLock?.();
    } catch {
      // WARNING: Embedded browsers may block pointer lock. Drag or use the arrow keys.
    }
  }

  deactivate() {
    this.active = false;
    this.clear();
    this.locked = false;

    if (document.pointerLockElement === this.game) {
      document.exitPointerLock();
    }
  }

  private assist(match: Match, dt: number) {
    const from = eye(match.player);
    let error = 0.17;
    let yaw = 0;
    let pitch = 0;

    for (const a of match.actors) {
      if (a.team === match.player.team || a.hp <= 0) {
        continue;
      }

      const point = chest(a);
      const x = from.x - point.x;
      const z = from.z - point.z;
      const delta = Math.atan2(x, z) - this.yaw;
      const horizontal = Math.atan2(Math.sin(delta), Math.cos(delta));
      const vertical = Math.atan2(point.y - from.y, Math.hypot(x, z)) - this.pitch;
      const angle = Math.hypot(horizontal, vertical);

      if (angle < error && visible(from, point, match.court.boxes)) {
        error = angle;
        yaw = horizontal;
        pitch = vertical;
      }
    }

    const pull = 1 - Math.exp(-5 * dt);
    this.yaw += yaw * pull;
    this.pitch = boundPitch(this.pitch + pitch * pull);
  }

  private axis(positive: string, negative: string) {
    return Number(this.pressed.has(positive)) - Number(this.pressed.has(negative));
  }

  private readPad(dt: number) {
    this.pad.update();

    if (this.pad.justPressed("start")) {
      this.pause();
    }

    for (const action of ["ability", "fire", "jump", "reload", "shift"]) {
      if (this.pad.justPressed(action)) {
        this.taps.add(action);
      }
    }

    const aim = this.pad.getStick("right");

    if (!aim.inDeadZone) {
      this.look(aim.dx, aim.dy, dt * 2.35);
    }

    const stick = this.pad.getStick();

    return stick.inDeadZone ? { forward: 0, right: 0 } : { forward: -stick.dy, right: stick.dx };
  }

  read(match: Match, dt: number) {
    this.look(this.axis("ArrowRight", "ArrowLeft"), this.axis("ArrowDown", "ArrowUp"), dt * 2.35);
    const move = this.readPad(dt);
    const thumb = this.shooting !== null || this.pad.isButtonDown("fire");
    const fire = this.mouseHeld || thumb || this.taps.has("fire");

    if (fire && (this.touch || thumb) && match.player.hp > 0) {
      this.assist(match, dt);
    }

    const input: Input = {
      ability: this.taps.has("ability"),
      fire,
      forward: this.forward + move.forward + this.axis("KeyW", "KeyS"),
      jump: this.taps.has("jump"),
      pitch: this.pitch,
      reload: this.taps.has("reload"),
      right: this.right + move.right + this.axis("KeyD", "KeyA"),
      shift: this.taps.has("shift"),
      yaw: this.yaw,
    };

    this.taps.clear();

    return input;
  }
}
