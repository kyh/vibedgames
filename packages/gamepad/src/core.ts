import { TouchStick, idleStick } from "./stick.ts";
import type {
  ButtonLayout,
  ButtonOptions,
  Inset,
  StickLayout,
  Vec2,
  VirtualGamepadOptions,
  Viewport,
} from "./types.ts";

const ZERO_INSET: Inset = { bottom: 0, left: 0, right: 0, top: 0 };
const DEFAULT_BUTTON_RADIUS = 44;

interface ResolvedButton {
  id: string;
  position?: (viewport: Viewport) => Vec2;
  radius: number;
  label?: string;
  rest: boolean;
}

type Binding = { kind: "stick"; stick: TouchStick } | { kind: "button"; id: string };

/**
 * Framework-agnostic on-screen controls. You feed it raw pointer events
 * (`pointerDown/Move/Up`) in screen-space pixels; it tracks any number of
 * analog sticks and action buttons and exposes their state for the game loop to
 * read. No DOM, no engine — pair it with `attachVirtualGamepad` from
 * `@vibedgames/gamepad/phaser`, or drive it yourself.
 *
 * Touch routing on each `pointerDown`, in order:
 *   1. fixed buttons (a touch inside a button's circle presses it),
 *   2. sticks, in the order listed (the first free one whose region holds the
 *      touch takes it),
 *   3. a "rest" button, if any (catches every other touch — the
 *      "any finger fires" model).
 */
export class VirtualGamepad {
  private readonly sticks: TouchStick[];
  private readonly buttons: ResolvedButton[];
  private readonly onButtonDown?: (id: string) => void;
  private readonly onButtonUp?: (id: string) => void;

  private viewport: Viewport = { height: 0, inset: ZERO_INSET, width: 0 };
  private readonly pressed = new Map<string, Set<number>>();
  private readonly binding = new Map<number, Binding>();
  private downAccum = new Set<string>();
  private upAccum = new Set<string>();
  private frameDown = new Set<string>();
  private frameUp = new Set<string>();

  constructor(options: VirtualGamepadOptions = {}) {
    this.sticks = (options.sticks ?? [{ id: "move" }]).map(
      (stick, index) => new TouchStick(stick, index === 0),
    );
    this.buttons = (options.buttons ?? []).map((b: ButtonOptions) => ({
      id: b.id,
      label: b.label,
      position: b.position,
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
        this.bindButton(b.id, id);

        return;
      }
    }

    const stick = this.sticks.find((s) => s.accepts({ x, y }, this.viewport));

    if (stick) {
      stick.press(id, { x, y }, this.viewport);
      this.binding.set(id, { kind: "stick", stick });

      return;
    }

    const rest = this.buttons.find((b) => b.rest);

    if (rest) {
      this.bindButton(rest.id, id);
    }
  }

  pointerMove(id: number, x: number, y: number) {
    const b = this.binding.get(id);

    if (b?.kind === "stick") {
      b.stick.drag(x, y);
    }
  }

  pointerUp(id: number) {
    this.letGo(id, (stick) => {
      stick.lift();
    });
  }

  /** The browser took the touch away (a system gesture, an alert). Sticks let
   *  go without a `releasedStick`, so nothing fires that the player didn't
   *  choose. */
  pointerCancel(id: number) {
    this.letGo(id, (stick) => {
      stick.drop();
    });
  }

  private letGo(id: number, end: (stick: TouchStick) => void) {
    const b = this.binding.get(id);

    if (!b) {
      return;
    }

    this.binding.delete(id);

    if (b.kind === "stick") {
      end(b.stick);

      return;
    }

    const set = this.pressed.get(b.id);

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

  /** Let go of everything (e.g. on respawn or scene reset). Sticks forget any
   *  release or travel not read yet; held buttons report `justReleased`. */
  reset() {
    const ids = [...this.binding.keys()];

    for (const id of ids) {
      this.pointerCancel(id);
    }

    for (const stick of this.sticks) {
      stick.drop();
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
   * Publish what happened since the last call (`justPressed`, `justReleased`,
   * `releasedStick`, stick travel) and start collecting the next frame's. The
   * adapters call this from their `update()`; call it once per frame yourself
   * only when driving the core directly.
   */
  nextFrame() {
    const { frameDown, frameUp } = this;
    this.frameDown = this.downAccum;
    this.downAccum = frameDown;
    this.downAccum.clear();
    this.frameUp = this.upAccum;
    this.upAccum = frameUp;
    this.upAccum.clear();

    for (const stick of this.sticks) {
      stick.nextFrame();
    }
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

  /** A snapshot of a stick, by default the first. Idle when no finger holds it. */
  getStick(id?: string) {
    return this.stickFor(id)?.state() ?? idleStick();
  }

  /**
   * How a stick was being held when its finger lifted since the previous
   * `nextFrame()` — fire or cast on release. Null on other frames. `dragged`
   * false means the finger only tapped.
   */
  releasedStick(id?: string) {
    return this.stickFor(id)?.released() ?? null;
  }

  /** What to draw: sticks under a finger, hints, and sticks with a fixed
   *  `position`. Anything else is invisible, so it covers nothing. */
  getStickLayout() {
    const layouts: StickLayout[] = [];

    for (const stick of this.sticks) {
      const layout = stick.layout(this.viewport);

      if (layout) {
        layouts.push(layout);
      }
    }

    return layouts;
  }

  /** Resolved button geometry + state, for renderers. */
  getButtonLayout() {
    return this.buttons.map((b) => {
      const c = b.rest || !b.position ? { x: 0, y: 0 } : b.position(this.viewport);

      const layout: ButtonLayout = {
        id: b.id,
        label: b.label,
        pressed: this.isButtonDown(b.id),
        radius: b.radius,
        rest: b.rest,
        x: c.x,
        y: c.y,
      };

      return layout;
    });
  }

  private stickFor(id: string | undefined) {
    return id === undefined ? this.sticks[0] : this.sticks.find((s) => s.id === id);
  }

  private bindButton(buttonId: string, pointerId: number) {
    const set = this.pressed.get(buttonId);

    if (!set) {
      return;
    }

    const wasDown = set.size > 0;
    set.add(pointerId);
    this.binding.set(pointerId, { id: buttonId, kind: "button" });

    if (!wasDown) {
      this.downAccum.add(buttonId);
      this.onButtonDown?.(buttonId);
    }
  }
}
