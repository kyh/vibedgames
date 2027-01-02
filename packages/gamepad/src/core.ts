import { NO_DIRECTION, steadyDirections } from "./direction.ts";
import type { SteadyDirections } from "./direction.ts";
import type {
  AimState,
  ButtonLayout,
  ButtonOptions,
  Inset,
  StickLayout,
  StickOptions,
  StickState,
  VirtualGamepadOptions,
  Viewport,
} from "./types.ts";

const ZERO_INSET: Inset = { bottom: 0, left: 0, right: 0, top: 0 };

type ResolvedStick = Required<Omit<StickOptions, "region" | "hint">> &
  Pick<StickOptions, "region" | "hint">;

const DEFAULT_STICK: ResolvedStick = { deadZone: 8, knobRadius: 26, locked: false, radius: 64 };
const HINT_MARGIN = 0.6;
const PAST_EDGE = 1e-6;
const DEFAULT_BUTTON_RADIUS = 44;
const DEFAULT_AIM = { deadZone: 14, radius: 72 };

const resolveAim = (aim: ButtonOptions["aim"]) => {
  if (aim === undefined || aim === false) {
    return null;
  }

  if (aim === true) {
    return { ...DEFAULT_AIM };
  }

  return { ...DEFAULT_AIM, ...aim };
};

const IDLE_AIM: AimState = {
  active: false,
  angle: 0,
  distance: 0,
  dx: 0,
  dy: 0,
  inDeadZone: true,
  magnitude: 0,
};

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

interface ResolvedButton {
  id: string;
  position?: (viewport: Viewport) => { x: number; y: number };
  radius: number;
  label?: string;
  rest: boolean;
  aim: { radius: number; deadZone: number } | null;
}

interface AimTouch {
  pointerId: number;
  originX: number;
  originY: number;
  curX: number;
  curY: number;
}

interface StickTouch {
  pointerId: number;
  anchorX: number;
  anchorY: number;
  curX: number;
  curY: number;
  held: SteadyDirections;
}

type Binding = { kind: "stick" } | { kind: "button"; id: string };

/**
 * Framework-agnostic on-screen controls. You feed it raw pointer events
 * (`pointerDown/Move/Up`) in screen-space pixels; it tracks a floating analog
 * stick plus any number of action buttons and exposes their state for the game
 * loop to read. No DOM, no engine — pair it with `attachVirtualGamepad` from
 * `@vibedgames/gamepad/phaser`, or drive it yourself.
 *
 * Touch routing on each `pointerDown`, in order:
 *   1. fixed buttons (a touch inside a button's circle presses it),
 *   2. the stick (the first free touch inside `stick.region` anchors it),
 *   3. a "rest" button, if any (catches every other touch — the
 *      "any finger fires" model).
 */
export class VirtualGamepad {
  private readonly stickOpts: ResolvedStick | null;
  private readonly buttons: ResolvedButton[];
  private readonly onButtonDown?: (id: string) => void;
  private readonly onButtonUp?: (id: string) => void;

  private viewport: Viewport = { height: 0, inset: ZERO_INSET, width: 0 };
  private stick: StickTouch | null = null;
  private stickUsed = false;
  private readonly pressed = new Map<string, Set<number>>();
  private readonly binding = new Map<number, Binding>();
  private downAccum = new Set<string>();
  private upAccum = new Set<string>();
  private frameDown = new Set<string>();
  private frameUp = new Set<string>();
  private readonly aims = new Map<string, AimTouch>();
  private releaseAccum = new Map<string, AimState>();
  private frameRelease = new Map<string, AimState>();

  constructor(options: VirtualGamepadOptions = {}) {
    this.stickOpts = options.stick === false ? null : { ...DEFAULT_STICK, ...options.stick };
    this.buttons = (options.buttons ?? []).map((b: ButtonOptions) => ({
      id: b.id,
      label: b.label,
      position: b.position,
      aim: b.position ? resolveAim(b.aim) : null,
      radius: b.radius ?? DEFAULT_BUTTON_RADIUS,
      rest: !b.position,
    }));

    for (const b of this.buttons) {
      this.pressed.set(b.id, new Set());
    }

    this.onButtonDown = options.onButtonDown;
    this.onButtonUp = options.onButtonUp;
  }

  /** Update the canvas size so fixed buttons re-anchor (call on resize).
   *  Pass safe-area insets (see `safeAreaInset()`) so position resolvers can
   *  keep buttons clear of the notch / home indicator. */
  setViewport(width: number, height: number, inset: Inset = ZERO_INSET) {
    this.viewport = { height, inset, width };
  }

  pointerDown(id: number, x: number, y: number) {
    if (this.binding.has(id)) {
      return;
    }

    for (const b of this.buttons) {
      if (b.rest || !b.position) {
        continue;
      }

      const c = b.position(this.viewport);

      if (Math.hypot(x - c.x, y - c.y) <= b.radius) {
        this.bindButton(b.id, id, { x, y });

        return;
      }
    }

    if (
      this.stickOpts &&
      !this.stick &&
      (this.stickOpts.region?.({ x, y }, this.viewport) ?? true)
    ) {
      this.stick = {
        anchorX: x,
        anchorY: y,
        curX: x,
        curY: y,
        held: NO_DIRECTION,
        pointerId: id,
      };
      this.binding.set(id, { kind: "stick" });

      return;
    }

    const rest = this.buttons.find((b) => b.rest);

    if (rest) {
      this.bindButton(rest.id, id);
    }
  }

  pointerMove(id: number, x: number, y: number) {
    if (this.stick && this.stick.pointerId === id) {
      this.dragStick(this.stick, x, y);

      return;
    }

    const b = this.binding.get(id);
    const aim = b?.kind === "button" ? this.aims.get(b.id) : undefined;

    if (aim && aim.pointerId === id) {
      aim.curX = x;
      aim.curY = y;
    }
  }

  pointerUp(id: number) {
    const b = this.binding.get(id);

    if (!b) {
      return;
    }

    this.binding.delete(id);

    if (b.kind === "stick") {
      this.stick = null;

      return;
    }

    const set = this.pressed.get(b.id);
    const aim = this.aims.get(b.id);

    if (aim && aim.pointerId === id) {
      this.releaseAccum.set(b.id, this.aimState(b.id));
      this.aims.delete(b.id);
    }

    if (set) {
      set.delete(id);

      if (set.size === 0) {
        this.upAccum.add(b.id);
        this.onButtonUp?.(b.id);
      }
    }
  }

  /**
   * Drop any tracked pointer that's no longer physically down. Touch `up`
   * events go missing when a finger slides off the canvas, so call this each
   * frame with the engine's live pointer ids.
   */
  reconcile(activeIds: Iterable<number>) {
    const live = activeIds instanceof Set ? activeIds : new Set(activeIds);
    const ids = [...this.binding.keys()];

    for (const id of ids) {
      if (!live.has(id)) {
        this.pointerUp(id);
      }
    }
  }

  /** Release everything (e.g. on respawn or scene reset). */
  reset() {
    const ids = [...this.binding.keys()];

    for (const id of ids) {
      this.pointerUp(id);
    }
  }

  /** True while any finger is touching the gamepad. */
  get isTouching() {
    return this.binding.size > 0;
  }

  isButtonDown(id: string) {
    return (this.pressed.get(id)?.size ?? 0) > 0;
  }

  /** Button went up→down since the previous `nextFrame()` — edge-triggered
   *  polling for fixed-timestep games (tap = one action). The callback
   *  alternative is `onButtonDown`. */
  justPressed(id: string) {
    return this.frameDown.has(id);
  }

  /** Last finger left the button since the previous `nextFrame()`. */
  justReleased(id: string) {
    return this.frameUp.has(id);
  }

  /**
   * Publish accumulated edges for `justPressed`/`justReleased` and start a new
   * accumulation window. The adapters call this from their `update()`; call it
   * once per frame yourself only when driving the core directly.
   */
  nextFrame() {
    const { frameDown, frameRelease, frameUp } = this;
    this.frameDown = this.downAccum;
    this.downAccum = frameDown;
    this.downAccum.clear();
    this.frameUp = this.upAccum;
    this.upAccum = frameUp;
    this.upAccum.clear();
    this.frameRelease = this.releaseAccum;
    this.releaseAccum = frameRelease;
    this.releaseAccum.clear();
  }

  /** An aim button's live drag. Idle unless a finger holds it. */
  getAim(id: string) {
    return this.aimState(id);
  }

  /**
   * The drag an aim button had when its finger lifted since the previous
   * `nextFrame()` — release-to-cast. Null on other frames. `inDeadZone` means
   * the finger tapped instead of aiming.
   */
  releasedAim(id: string) {
    const s = this.frameRelease.get(id);

    return s ? { ...s } : null;
  }

  private aimState(id: string) {
    const touch = this.aims.get(id);
    const b = this.buttons.find((btn) => btn.id === id);

    if (!touch || !b?.aim) {
      return { ...IDLE_AIM };
    }

    const dx = touch.curX - touch.originX;
    const dy = touch.curY - touch.originY;
    const distance = Math.hypot(dx, dy);
    const span = Math.max(1, b.aim.radius - b.aim.deadZone);

    return {
      active: true,
      angle: Math.atan2(dy, dx),
      distance,
      dx,
      dy,
      inDeadZone: distance <= b.aim.deadZone,
      magnitude: Math.min(1, Math.max(0, (distance - b.aim.deadZone) / span)),
    };
  }

  /** Ids of all buttons with at least one finger down. */
  buttonsDown() {
    const out: string[] = [];

    for (const [id, set] of this.pressed) {
      if (set.size > 0) {
        out.push(id);
      }
    }

    return out;
  }

  /** A snapshot of the stick. Idle when no finger owns it. */
  getStick() {
    const o = this.stickOpts;
    const s = this.stick;

    if (!o || !s) {
      return { ...IDLE_STICK };
    }

    const dx = s.curX - s.anchorX;
    const dy = s.curY - s.anchorY;
    const distance = Math.hypot(dx, dy);
    const span = Math.max(1, o.radius - o.deadZone);
    const magnitude = Math.min(1, Math.max(0, (distance - o.deadZone) / span));

    return {
      active: true,
      anchorX: s.anchorX,
      anchorY: s.anchorY,
      angle: Math.atan2(dy, dx),
      curX: s.curX,
      curY: s.curY,
      ...s.held,
      distance,
      dx,
      dy,
      inDeadZone: distance <= o.deadZone,
      magnitude,
    };
  }

  /** Where to draw the stick: under the thumb while held, or as a hint until
   *  the player first drags it. Null when there is nothing to draw. */
  getStickLayout() {
    const o = this.stickOpts;
    const s = this.stick;

    if (!o) {
      return null;
    }

    const at = s ? { x: s.anchorX, y: s.anchorY } : this.hintSpot(o);

    if (!at) {
      return null;
    }

    const dx = s ? s.curX - s.anchorX : 0;
    const dy = s ? s.curY - s.anchorY : 0;
    const reach = Math.min(1, o.radius / Math.max(1, Math.hypot(dx, dy)));

    const layout: StickLayout = {
      active: s !== null,
      deadZone: o.deadZone,
      knobRadius: o.knobRadius,
      knobX: at.x + dx * reach,
      knobY: at.y + dy * reach,
      radius: o.radius,
      x: at.x,
      y: at.y,
    };

    return layout;
  }

  /** Resolved button geometry + state, for renderers. */
  getButtonLayout() {
    return this.buttons.map((b) => {
      const c = b.rest || !b.position ? { x: 0, y: 0 } : b.position(this.viewport);

      const touch = this.aims.get(b.id);

      const layout: ButtonLayout = {
        id: b.id,
        label: b.label,
        pressed: this.isButtonDown(b.id),
        radius: b.radius,
        rest: b.rest,
        x: c.x,
        y: c.y,
      };

      if (b.aim) {
        layout.aim = {
          active: touch !== undefined,
          dx: touch ? touch.curX - touch.originX : 0,
          dy: touch ? touch.curY - touch.originY : 0,
          radius: b.aim.radius,
        };
      }

      return layout;
    });
  }

  private hintSpot(o: ResolvedStick) {
    if (this.stickUsed || o.hint === false) {
      return null;
    }

    if (o.hint) {
      return o.hint(this.viewport);
    }

    const { height, inset } = this.viewport;
    const edge = o.radius * (1 + HINT_MARGIN);

    return { x: inset.left + edge, y: height - inset.bottom - edge };
  }

  private dragStick(s: StickTouch, x: number, y: number) {
    const o = this.stickOpts;

    if (!o) {
      return;
    }

    s.curX = x;
    s.curY = y;
    const distance = Math.hypot(x - s.anchorX, y - s.anchorY);

    if (!o.locked && distance > o.radius) {
      const pull = 1 - (o.radius + PAST_EDGE) / distance;
      s.anchorX += (x - s.anchorX) * pull;
      s.anchorY += (y - s.anchorY) * pull;
    }

    if (distance > o.deadZone) {
      this.stickUsed = true;
      s.held = steadyDirections(Math.atan2(y - s.anchorY, x - s.anchorX), s.held);
    } else {
      s.held = NO_DIRECTION;
    }
  }

  private bindButton(buttonId: string, pointerId: number, at?: { x: number; y: number }) {
    const set = this.pressed.get(buttonId);

    if (!set) {
      return;
    }

    const wasDown = set.size > 0;
    set.add(pointerId);
    this.binding.set(pointerId, { id: buttonId, kind: "button" });
    const b = this.buttons.find((btn) => btn.id === buttonId);

    if (b?.aim && at && !this.aims.has(buttonId)) {
      this.aims.set(buttonId, { curX: at.x, curY: at.y, originX: at.x, originY: at.y, pointerId });
    }

    if (!wasDown) {
      this.downAccum.add(buttonId);
      this.onButtonDown?.(buttonId);
    }
  }
}
