import { NO_DIRECTION, steadyDirections } from "./direction.ts";
import type { StickState } from "./types.ts";

/** Standard-mapping button names (https://w3c.github.io/gamepad/#remapping).
 *  Non-standard pads are read with the same indices — best effort. */
export type PadButton =
  | "a"
  | "b"
  | "x"
  | "y"
  | "lb"
  | "rb"
  | "lt"
  | "rt"
  | "select"
  | "start"
  | "ls"
  | "rs"
  | "up"
  | "down"
  | "left"
  | "right";

const BUTTON_INDEX = {
  a: 0,
  b: 1,
  down: 13,
  lb: 4,
  left: 14,
  ls: 10,
  lt: 6,
  rb: 5,
  right: 15,
  rs: 11,
  rt: 7,
  select: 8,
  start: 9,
  up: 12,
  x: 2,
  y: 3,
} satisfies Readonly<Record<PadButton, number>>;

const PAD_BUTTONS: readonly PadButton[] = [
  "a",
  "b",
  "x",
  "y",
  "lb",
  "rb",
  "lt",
  "rt",
  "select",
  "start",
  "ls",
  "rs",
  "up",
  "down",
  "left",
  "right",
];

const PAD_BUTTON_NAMES: ReadonlySet<string> = new Set(PAD_BUTTONS);

const isPadButton = (id: string): id is PadButton => PAD_BUTTON_NAMES.has(id);

export interface PhysicalGamepadOptions {
  /**
   * Game action id → physical buttons, so a game reads the SAME ids from this
   * pad as from its {@link VirtualGamepad} buttons (e.g. `"jump"`, `"fire"`).
   * Raw {@link PadButton} names always work without a binding.
   */
  bindings?: Readonly<Record<string, readonly PadButton[]>>;
  /** Stick deflection (0–1) treated as noise. Default 0.15. */
  stickDeadZone?: number;
  /** Analog trigger value above which lt/rt count as pressed. Default 0.05. */
  triggerThreshold?: number;
  /** Fired when the first pad appears (polled — fires on the next update()). */
  onConnect?: () => void;
  /** Fired when the last pad disappears. */
  onDisconnect?: () => void;
  /** Pad source, injectable for tests. Default `navigator.getGamepads()`. */
  poll?: () => readonly (Gamepad | null)[];
}

const DEFAULT_STICK_DEAD_ZONE = 0.15;
const DEFAULT_TRIGGER_THRESHOLD = 0.05;

const IDLE_STICK: StickState = {
  active: false,
  anchorX: 0,
  anchorY: 0,
  angle: 0,
  curX: 0,
  curY: 0,
  ...NO_DIRECTION,
  distance: 0,
  dx: 0,
  dy: 0,
  inDeadZone: true,
  magnitude: 0,
};

const defaultPoll = () =>
  typeof navigator !== "undefined" && "getGamepads" in navigator ? navigator.getGamepads() : [];

/** True if any physical pad is currently connected — e.g. to decide whether
 *  controller rows belong on an instructions screen. */
export const isPadConnected = () => defaultPoll().some((pad) => pad?.connected ?? false);

/**
 * Physical controller input, API-mirroring {@link VirtualGamepad} so a game's
 * read path works for both: `isButtonDown(id)` / `justPressed(id)` /
 * `getStick()`. Poll-based — call `update()` once per frame; edges are
 * published per update, matching the virtual pad's `nextFrame()` semantics.
 * The first connected pad wins. No DOM, no engine, no listeners.
 *
 * ```ts
 * const pad = new PhysicalGamepad({ bindings: { jump: ["a"], dash: ["b", "rb"] } });
 * // in your game loop:
 * pad.update();
 * const dir = stickDirection4(pad.getStick());
 * if (pad.justPressed("jump")) jump();
 * ```
 */
export class PhysicalGamepad {
  private readonly bindings: Readonly<Record<string, readonly PadButton[]>>;
  private readonly stickDeadZone: number;
  private readonly triggerThreshold: number;
  private readonly onConnect?: () => void;
  private readonly onDisconnect?: () => void;
  private readonly poll: () => readonly (Gamepad | null)[];

  private wasConnected = false;
  private axes: readonly number[] = [];
  private held = { left: NO_DIRECTION, right: NO_DIRECTION };
  private down = new Set<PadButton>();
  private prevDown = new Set<PadButton>();
  private readonly values = new Map<PadButton, number>();

  constructor(options: PhysicalGamepadOptions = {}) {
    this.bindings = options.bindings ?? {};
    this.stickDeadZone = options.stickDeadZone ?? DEFAULT_STICK_DEAD_ZONE;
    this.triggerThreshold = options.triggerThreshold ?? DEFAULT_TRIGGER_THRESHOLD;
    this.onConnect = options.onConnect;
    this.onDisconnect = options.onDisconnect;
    this.poll = options.poll ?? defaultPoll;
  }

  /** Poll the first connected pad and publish press edges for this frame. */
  update() {
    let pad: Gamepad | null = null;

    for (const candidate of this.poll()) {
      if (candidate?.connected === true) {
        pad = candidate;
        break;
      }
    }

    const connected = pad !== null;

    if (connected !== this.wasConnected) {
      this.wasConnected = connected;

      if (connected) {
        this.onConnect?.();
      } else {
        this.onDisconnect?.();
      }
    }

    const { prevDown } = this;
    this.prevDown = this.down;
    this.down = prevDown;
    this.down.clear();
    this.values.clear();
    this.axes = pad ? [...pad.axes] : [];
    this.held = { left: this.steady("left"), right: this.steady("right") };

    if (!pad) {
      return;
    }

    for (const name of PAD_BUTTONS) {
      const button = pad.buttons[BUTTON_INDEX[name]];

      if (!button) {
        continue;
      }

      this.values.set(name, button.value);

      if (button.pressed || button.value > this.triggerThreshold) {
        this.down.add(name);
      }
    }
  }

  /** A pad was connected as of the last `update()`. */
  get connected() {
    return this.wasConnected;
  }

  /** `id` is a binding action id or a raw {@link PadButton} name. */
  isButtonDown(id: string) {
    return this.resolve(id).some((b) => this.down.has(b));
  }

  /** Action went up→down since the previous `update()` (any bound button). */
  justPressed(id: string) {
    const buttons = this.resolve(id);

    return buttons.some((b) => this.down.has(b)) && !buttons.some((b) => this.prevDown.has(b));
  }

  /** Action went down→up since the previous `update()` (all bound buttons up). */
  justReleased(id: string) {
    const buttons = this.resolve(id);

    return buttons.some((b) => this.prevDown.has(b)) && !buttons.some((b) => this.down.has(b));
  }

  /** Raw analog value 0–1 (triggers are the interesting case). 0 when absent. */
  buttonValue(button: PadButton) {
    return this.values.get(button) ?? 0;
  }

  /**
   * A stick reading in {@link StickState} form (axes 0/1 left, 2/3 right;
   * y-down matches screen space), so `stickDirection4/8` work unchanged.
   * `active` while a pad is connected; dead-zoned like the virtual stick.
   */
  getStick(side: "left" | "right" = "left") {
    if (!this.wasConnected) {
      return { ...IDLE_STICK };
    }

    const { dx, dy } = this.deflection(side);
    const distance = Math.hypot(dx, dy);
    const span = Math.max(1e-6, 1 - this.stickDeadZone);

    return {
      active: true,
      anchorX: 0,
      anchorY: 0,
      angle: Math.atan2(dy, dx),
      curX: dx,
      curY: dy,
      ...this.held[side],
      distance,
      dx,
      dy,
      inDeadZone: distance <= this.stickDeadZone,
      magnitude: Math.min(1, Math.max(0, (distance - this.stickDeadZone) / span)),
    };
  }

  /** Release all state (the class holds no listeners — this just clears). */
  destroy() {
    this.down.clear();
    this.prevDown.clear();
    this.values.clear();
    this.axes = [];
    this.held = { left: NO_DIRECTION, right: NO_DIRECTION };
    this.wasConnected = false;
  }

  private deflection(side: "left" | "right") {
    const base = side === "left" ? 0 : 2;

    return { dx: this.axes[base] ?? 0, dy: this.axes[base + 1] ?? 0 };
  }

  private steady(side: "left" | "right") {
    const { dx, dy } = this.deflection(side);

    return Math.hypot(dx, dy) > this.stickDeadZone
      ? steadyDirections(Math.atan2(dy, dx), this.held[side])
      : NO_DIRECTION;
  }

  private resolve(id: string) {
    const bound = this.bindings[id];

    if (bound) {
      return bound;
    }

    return isPadButton(id) ? [id] : [];
  }
}
