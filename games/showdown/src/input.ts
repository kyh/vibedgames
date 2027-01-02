import { PhysicalGamepad, attachDomGamepad, overElement } from "@vibedgames/gamepad/dom";
import type { DomGamepad, StickState } from "@vibedgames/gamepad/dom";

export type ShotKind = "attack" | "super";

/** A drag on a stick: where it points, and how far, 0–1. */
export interface Drag {
  mag: number;
  /** Screen space: y grows downward. */
  x: number;
  y: number;
}

export interface Shot extends Drag {
  /** Dragged, then released back inside the dead zone: fire nothing. */
  cancelled: boolean;
  kind: ShotKind;
  /** Released without dragging: the game auto-aims. */
  tap: boolean;
}

export interface Axis {
  x: number;
  z: number;
}

const FALLBACK_KEY_CODES = new Map<string, string>([
  [" ", "Space"],
  ["a", "KeyA"],
  ["arrowdown", "ArrowDown"],
  ["arrowleft", "ArrowLeft"],
  ["arrowright", "ArrowRight"],
  ["arrowup", "ArrowUp"],
  ["d", "KeyD"],
  ["e", "KeyE"],
  ["escape", "Escape"],
  ["p", "KeyP"],
  ["s", "KeyS"],
  ["shift", "ShiftLeft"],
  ["spacebar", "Space"],
  ["t", "KeyT"],
  ["w", "KeyW"],
]);

export const keyCode = (e: KeyboardEvent) =>
  e.code === "" ? (FALLBACK_KEY_CODES.get(e.key.toLowerCase()) ?? "") : e.code;

const STICK_RADIUS_PX = 58;
const STICK_DEAD_ZONE = 0.22;
const SHOT_KINDS: readonly ShotKind[] = ["super", "attack"];
const MOVE_ZONE_FRACTION = 0.45;
const TOUCH_GRACE_MS = 900;

const SUPER_KEYS = new Set(["Space", "KeyE"]);
const EVADE_KEYS = new Set(["ShiftLeft", "ShiftRight"]);

const PAD_BINDINGS = {
  evade: ["b", "lb"],
  fire: ["rt", "a"],
  pause: ["start"],
  super: ["lt", "rb"],
} as const;

const PAD_ACTIONS = Object.keys(PAD_BINDINGS);

const stickDirection = (stick: StickState) => {
  if (!stick.active || stick.inDeadZone || stick.distance === 0) {
    return null;
  }

  return { x: stick.dx / stick.distance, z: stick.dy / stick.distance };
};

const dragOf = (stick: StickState) => ({
  mag: Math.min(1, stick.distance / STICK_RADIUS_PX),
  x: stick.dx,
  y: stick.dy,
});

const padTouched = (pad: PhysicalGamepad) =>
  PAD_ACTIONS.some((action) => pad.justPressed(action)) ||
  !pad.getStick("left").inDeadZone ||
  !pad.getStick("right").inDeadZone;

export const isFormField = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.tagName === "INPUT" ||
    target.tagName === "SELECT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable);

export class Input {
  keys = new Set<string>();
  ndcX = 0;
  ndcY = 0;
  fire = false;
  superHeld = false;
  superReleased = false;
  private evadePressed = false;
  enabled = true;
  touchMode = false;
  aimMethod: "pointer" | "pad" = "pointer";
  onTouchMode: ((on: boolean) => void) | null = null;
  lastTouch = -1e9;
  shots: Shot[] = [];
  private readonly pad = new PhysicalGamepad({ bindings: PAD_BINDINGS });
  private readonly touch: DomGamepad;
  private attackStickUsed = false;

  constructor(
    canvas: HTMLElement,
    superButton: HTMLElement,
    evadeButton: HTMLElement,
    stickLayer: HTMLElement,
  ) {
    this.touch = this.attachSticks(canvas, superButton, stickLayer);
    this.bindKeyboard();
    this.bindMouse(canvas);
    this.bindTouch(canvas, superButton);
    this.bindEvadeButton(evadeButton);
  }

  private attachSticks(canvas: HTMLElement, superButton: HTMLElement, root: HTMLElement) {
    const ring = "background:#173e3559;border:4px solid #fffc;box-shadow:none";
    const knob = "border:4px solid var(--ink);box-shadow:0 4px #00000059;background:";

    const sizes = {
      baseRadius: 62,
      deadZone: STICK_RADIUS_PX * STICK_DEAD_ZONE,
      knobRadius: 29,
      radius: STICK_RADIUS_PX,
    };

    return attachDomGamepad({
      ignore: (target) =>
        !this.enabled ||
        !(target === canvas || (target instanceof Node && superButton.contains(target))),
      render: {
        sticks: {
          attack: { base: ring, idleOpacity: 0.4, knob: `${knob}var(--ember)` },
          move: { base: ring, idleOpacity: 0.4, knob: `${knob}var(--paper)` },
          super: false,
        },
        zIndex: 0,
      },
      root,
      sticks: [
        {
          ...sizes,
          hint: false,
          id: "super",
          region: overElement(superButton),
        },
        {
          ...sizes,
          hint: ({ height, width }) => ({ x: Math.max(80, width * 0.14), y: height - 118 }),
          id: "move",
          region: ({ x }, { width }) => x < width * MOVE_ZONE_FRACTION,
        },
        {
          ...sizes,
          hint: ({ height, width }) =>
            this.attackStickUsed
              ? null
              : { x: width - Math.max(104, width * 0.13), y: height - 128 },
          id: "attack",
          region: ({ x }, { width }) => x >= width * MOVE_ZONE_FRACTION,
        },
      ],
      visible: "always",
    });
  }

  private clear() {
    this.keys.clear();
    this.fire = false;
    this.superHeld = false;
    this.superReleased = false;
    this.evadePressed = false;
    this.shots.length = 0;
    this.touch.pad.reset();
  }

  /** Overlay events may swallow releases; neither side of a pause carries input. */
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.clear();
    this.pad.update();
    this.pad.update();
  }

  private recentTouch() {
    return performance.now() - this.lastTouch < TOUCH_GRACE_MS;
  }

  private setPointer(e: MouseEvent) {
    this.aimMethod = "pointer";
    this.ndcX = (e.clientX / window.innerWidth) * 2 - 1;
    this.ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  private bindKeyboard() {
    window.addEventListener("keydown", (e) => {
      if (!this.enabled || e.repeat || isFormField(e.target)) {
        return;
      }

      const code = keyCode(e);

      if (EVADE_KEYS.has(code) && !this.keys.has(code)) {
        this.evadePressed = true;
        e.preventDefault();
      }

      this.keys.add(code);

      if (SUPER_KEYS.has(code)) {
        this.superHeld = true;
        e.preventDefault();
      }

      if (code.startsWith("Arrow")) {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => {
      const code = keyCode(e);
      this.keys.delete(code);

      if (SUPER_KEYS.has(code) && this.superHeld) {
        this.superHeld = false;
        this.superReleased = true;
      }
    });
    window.addEventListener("blur", () => {
      this.clear();
    });
  }

  private bindEvadeButton(button: HTMLElement) {
    button.addEventListener("pointerdown", (e) => {
      if (!this.enabled || e.pointerType !== "touch") {
        return;
      }

      this.lastTouch = performance.now();
      this.setTouchMode(true);
      this.evadePressed = true;
      e.preventDefault();
    });
    button.addEventListener("click", () => {
      if (this.enabled && !this.recentTouch()) {
        this.evadePressed = true;
      }
    });
  }

  private bindMouse(canvas: HTMLElement) {
    window.addEventListener("mousemove", (e) => {
      if (this.enabled && !this.recentTouch()) {
        this.setTouchMode(false);
        this.setPointer(e);
      }
    });
    canvas.addEventListener("mousedown", (e) => {
      if (!this.enabled || this.recentTouch()) {
        return;
      }

      if (this.touchMode) {
        this.setTouchMode(false);
      }

      this.setPointer(e);

      if (e.button === 0) {
        this.fire = true;
      }

      if (e.button === 2) {
        this.superHeld = true;
      }
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) {
        this.fire = false;
      }

      if (e.button === 2 && this.superHeld) {
        this.superHeld = false;
        this.superReleased = true;
      }
    });
    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });
  }

  private bindTouch(canvas: HTMLElement, superButton: HTMLElement) {
    const begin = (e: PointerEvent) => {
      if (this.enabled && e.pointerType === "touch") {
        this.setTouchMode(true);
        e.preventDefault();
      }
    };

    canvas.addEventListener("pointerdown", begin);
    superButton.addEventListener("pointerdown", begin);
    superButton.addEventListener("click", () => {
      if (this.enabled && !this.recentTouch()) {
        this.shots.push({ cancelled: false, kind: "super", mag: 0, tap: true, x: 0, y: 0 });
      }
    });

    const stamp = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        this.lastTouch = performance.now();
      }
    };

    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const) {
      window.addEventListener(type, stamp);
    }
  }

  private queueShots() {
    for (const kind of SHOT_KINDS) {
      const stick = this.touch.releasedStick(kind);

      if (!stick) {
        continue;
      }

      this.attackStickUsed ||= kind === "attack";
      this.shots.push({
        ...dragOf(stick),
        cancelled: stick.dragged && stick.inDeadZone,
        kind,
        tap: !stick.dragged,
      });
    }
  }

  /** The live drag of an aiming stick, or null while nothing is being aimed. */
  aiming(kind: ShotKind) {
    const stick = this.touch.getStick(kind);

    return stick.active && !stick.inDeadZone ? dragOf(stick) : null;
  }

  setTouchMode(on: boolean) {
    if (this.touchMode === on) {
      return;
    }

    this.touchMode = on;
    this.fire = false;

    if (!on) {
      this.touch.pad.reset();
    }

    this.onTouchMode?.(on);
  }

  /**
   * Poll the touch sticks and the physical gamepad, and fold the gamepad into
   * the keyboard/mouse fields.
   * Game must call this once per frame, before the paused early-return and
   * before any input read, so a START press still toggles pause while the
   * sim is frozen.
   */
  poll() {
    const { pad } = this;
    this.touch.update();
    this.queueShots();
    pad.update();

    if (!pad.connected || !this.enabled) {
      return;
    }

    if (pad.justPressed("pause")) {
      return;
    }

    if (padTouched(pad)) {
      this.aimMethod = "pad";
      this.setTouchMode(false);
    }

    if (pad.justPressed("fire")) {
      this.fire = true;
    }

    if (pad.justReleased("fire")) {
      this.fire = false;
    }

    if (pad.justPressed("super")) {
      this.superHeld = true;
    }

    if (pad.justReleased("super") && this.superHeld) {
      this.superHeld = false;
      this.superReleased = true;
    }

    if (pad.justPressed("evade")) {
      this.evadePressed = true;
    }
  }

  /**
   * Right stick as a unit world direction, in the axes mouse aim uses (stick
   * right = +x, stick down = +z), or null inside the dead zone / with no pad.
   */
  padAim() {
    return this.enabled ? stickDirection(this.pad.getStick("right")) : null;
  }

  /** Press edge of a pad button or d-pad direction by its raw name (`"a"`, `"start"`, `"left"`…). */
  padJustPressed(button: string) {
    return this.enabled && this.pad.connected && this.pad.justPressed(button);
  }

  /** Left-stick deflection past the dead zone, for menu navigation edges. */
  padStick() {
    return this.enabled ? stickDirection(this.pad.getStick("left")) : null;
  }

  private keyAxis() {
    const { keys } = this;
    let x = 0;
    let z = 0;

    if (keys.has("KeyA") || keys.has("ArrowLeft")) {
      x -= 1;
    }

    if (keys.has("KeyD") || keys.has("ArrowRight")) {
      x += 1;
    }

    if (keys.has("KeyW") || keys.has("ArrowUp")) {
      z -= 1;
    }

    if (keys.has("KeyS") || keys.has("ArrowDown")) {
      z += 1;
    }

    const len = Math.hypot(x, z);

    return len > 0 ? { x: x / len, z: z / len } : null;
  }

  /**
   * Movement direction, unit length or zero: the touch move stick when held,
   * else WASD/arrows, else the pad's left stick.
   */
  axis() {
    if (!this.enabled) {
      return { x: 0, z: 0 };
    }

    return (
      stickDirection(this.touch.getStick("move")) ??
      this.keyAxis() ??
      stickDirection(this.pad.getStick("left")) ?? { x: 0, z: 0 }
    );
  }

  /** True once per release of the super key / right mouse button. */
  consumeSuperRelease() {
    const released = this.superReleased;
    this.superReleased = false;

    return released;
  }

  /** A press starts one evade; holding a key never repeats it. */
  consumeEvade() {
    const pressed = this.evadePressed;
    this.evadePressed = false;

    return pressed;
  }

  /** Drains the touch shots queued since the last call. */
  takeShots() {
    if (this.shots.length === 0) {
      return this.shots;
    }

    const { shots } = this;
    this.shots = [];

    return shots;
  }
}
