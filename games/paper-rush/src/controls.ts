import { isCoarsePointer } from "@repo/embed";
import type { ControlsManifest } from "@repo/embed";
import { PhysicalGamepad, attachDomGamepad, overElement } from "@vibedgames/gamepad/dom";
import type { DomGamepad } from "@vibedgames/gamepad/dom";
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

const PHONE_STICK = { baseRadius: 46, deadZone: 4, knobRadius: 20, radius: 33 };
const BASE_WIDTH = PHONE_STICK.baseRadius * 2;

export class Controller {
  readonly touch = isCoarsePointer();
  sensitivity = 1;
  private readonly game = el("game");
  private readonly pressed = new Set<string>();
  private readonly taps = new Set<string>();
  private active = false;
  private locked = false;
  private yaw = 0;
  private pitch = 0;
  private mouseHeld = false;
  private readonly pad = new PhysicalGamepad({
    bindings: {
      ability: ["y", "rb"],
      fire: ["rt"],
      jump: ["a"],
      reload: ["x"],
      shift: ["b", "lb"],
    },
  });
  private readonly fingers: DomGamepad;
  private readonly pause: () => void;

  constructor(pause: () => void) {
    this.pause = pause;
    this.fingers = this.attachSticks();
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
  }

  private static button({ target }: { target: EventTarget | null }) {
    return target instanceof Element ? target.closest("button")?.id : undefined;
  }

  private attachSticks() {
    return attachDomGamepad({
      ignore: (target) => {
        const button = Controller.button({ target });

        return (
          !this.active ||
          !(target instanceof Node && this.game.contains(target)) ||
          (button !== undefined && button !== "shoot")
        );
      },
      render: {
        sticks: {
          look: false,
          move: {
            base: "background:#edeadd71;border:2px dashed #111c368c;box-shadow:none",
            idleOpacity: 1,
            knob: "background:#14286185;border-color:var(--ink);box-shadow:none",
          },
          shoot: false,
        },
        zIndex: 0,
      },
      root: el("sticks"),
      sticks: [
        {
          hint: false,
          id: "shoot",
          region: overElement(el("shoot")),
        },
        {
          ...PHONE_STICK,
          hint: ({ height, width }) => {
            const half = Controller.stickWidth(width, height) / 2;
            const lift = width > height && height <= 480 ? 0.2 : 0.14;

            return { x: width * 0.06 + half, y: height * (1 - lift) - half };
          },
          id: "move",
          region: ({ x }, { width }) => x < width * 0.46,
          scale: ({ height, width }) => Controller.stickWidth(width, height) / BASE_WIDTH,
        },
        { id: "look" },
      ],
      visible: "always",
    });
  }

  private static stickWidth(width: number, height: number) {
    return Math.min(160, Math.max(BASE_WIDTH, Math.min(width, height) * 0.23));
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
  }

  private readFingers() {
    this.fingers.update();
    const rate = 3.6 / Math.max(320, Math.min(this.game.clientWidth, this.game.clientHeight));

    for (const id of ["look", "shoot"]) {
      const { travelX, travelY } = this.fingers.getStick(id);
      this.look(travelX, travelY, rate);
    }

    const { angle, magnitude } = this.fingers.getStick("move");

    return { forward: -Math.sin(angle) * magnitude, right: Math.cos(angle) * magnitude };
  }

  private clear() {
    this.pressed.clear();
    this.taps.clear();
    this.mouseHeld = false;
    this.fingers.pad.reset();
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
    const thumbstick = this.readFingers();
    const move = this.readPad(dt);

    const thumb =
      this.fingers.getStick("shoot").active ||
      this.fingers.releasedStick("shoot") !== null ||
      this.pad.isButtonDown("fire");

    const fire = this.mouseHeld || thumb || this.taps.has("fire");

    if (fire && (this.touch || thumb) && match.player.hp > 0) {
      this.assist(match, dt);
    }

    const input: Input = {
      ability: this.taps.has("ability"),
      fire,
      forward: thumbstick.forward + move.forward + this.axis("KeyW", "KeyS"),
      jump: this.taps.has("jump"),
      pitch: this.pitch,
      reload: this.taps.has("reload"),
      right: thumbstick.right + move.right + this.axis("KeyD", "KeyA"),
      shift: this.taps.has("shift"),
      yaw: this.yaw,
    };

    this.taps.clear();

    return input;
  }
}
