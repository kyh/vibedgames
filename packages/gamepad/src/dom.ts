import { VirtualGamepad } from "./core.ts";
import { preShow, safeAreaInset } from "./safe-area.ts";
import type {
  StickLayout,
  TouchStickState,
  Vec2,
  VirtualGamepadOptions,
  VisibilityPolicy,
} from "./types.ts";

/** How one stick looks. Each string is CSS declarations added to the default
 *  look, so set only what differs; `var(--vg-tint)` is the current tint. */
export interface DomStickStyle {
  /** The ring, e.g. `"background:none;border:2px dashed #123"`. */
  base?: string;
  knob?: string;
  /** Opacity while no finger holds it: the hint, or a resting fixed stick.
   *  Default 0.75. */
  idleOpacity?: number;
}

export interface DomGamepadRenderOptions {
  /** z-index of the overlay container (default 40 — above the canvas, below
   *  modal HUD). */
  zIndex?: number;
  /** Knob + button accent as a CSS color (default "#fff"). Change at runtime
   *  with `setTint`. */
  tint?: string;
  /** Looks by stick id, or `false` for a stick that is never drawn. */
  sticks?: Record<string, DomStickStyle | false>;
}

export type DomGamepadOptions = VirtualGamepadOptions & {
  /** Element the overlay is appended to (default `document.body`). */
  root?: HTMLElement;
  /** When the overlay renders: "coarse" pre-shown on phones and tablets so the
   *  stick and buttons are discoverable (default), "touch" after the first
   *  touch, or "always". */
  visible?: VisibilityPolicy;
  /** Built-in DOM renderer config, or `false` to render it yourself from the
   *  exposed `pad`. */
  render?: false | DomGamepadRenderOptions;
  /** Fired the first time a touch is seen — e.g. swap a control hint. */
  onFirstTouch?: () => void;
  /**
   * Touches whose event target matches are left to the page (they never reach
   * the pad). Defaults to interactive elements — `button`, `a`, `input`,
   * `select`, `textarea`, `[data-gamepad-ignore]` — so a rest button doesn't
   * swallow taps on HUD controls.
   */
  ignore?: (target: EventTarget | null) => boolean;
};

export interface DomGamepad {
  /** The underlying framework-agnostic controller. */
  readonly pad: VirtualGamepad;
  /** True once any touch has been seen this session (stays true). */
  readonly isTouch: boolean;
  /** A stick's reading, by default the first stick's. */
  getStick: (id?: string) => TouchStickState;
  /** How a stick was held when its finger lifted this frame, else null. */
  releasedStick: (id?: string) => TouchStickState | null;
  isButtonDown: (id: string) => boolean;
  /** Edge-triggered press since last `update()` (tap = one action). */
  justPressed: (id: string) => boolean;
  justReleased: (id: string) => boolean;
  /** Recolor the knob + buttons (CSS color). */
  setTint: (color: string) => void;
  /** Hide the overlay regardless of `visible` policy — e.g. behind a start
   *  screen — and bring it back. Input keeps working while hidden. */
  setVisible: (visible: boolean) => void;
  /** Call once per frame from your game loop: publishes press edges and
   *  redraws the overlay. */
  update: () => void;
  destroy: () => void;
}

const defaultIgnore = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest("button, a, input, select, textarea, [data-gamepad-ignore]") !== null;

/** A stick `region` covering a page element, such as an HTML button the player
 *  drags to aim. Let the element through `ignore` too: buttons are left to the
 *  page by default. */
export const overElement = (element: Element) => (point: Vec2) =>
  element.contains(document.elementFromPoint(point.x, point.y));

const placement = (x: number, y: number, r: number) => ({
  height: `${r * 2}px`,
  transform: `translate(${x - r}px, ${y - r}px)`,
  width: `${r * 2}px`,
});

interface Overlay {
  root: HTMLElement;
  draw: (pad: VirtualGamepad, tint: string, show: boolean) => void;
}

const createOverlay: (parent: HTMLElement, opts: DomGamepadRenderOptions) => Overlay = (
  parent,
  opts,
) => {
  const root = document.createElement("div");
  root.className = "vg-gamepad";
  root.style.cssText =
    `position:fixed;inset:0;pointer-events:none;z-index:${opts.zIndex ?? 40};` +
    "font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;";
  parent.append(root);

  const applied = new Map<HTMLElement, Record<string, string>>();

  const set = (node: HTMLElement, styles: Record<string, string>) => {
    let prev = applied.get(node);

    if (!prev) {
      prev = {};
      applied.set(node, prev);
    }

    for (const [key, value] of Object.entries(styles)) {
      if (prev[key] === value) {
        continue;
      }

      prev[key] = value;

      if (key === "text") {
        node.textContent = value;
      } else {
        node.style.setProperty(key, value);
      }
    }
  };

  const el = (cls: string, css: string) => {
    const d = document.createElement("div");
    d.className = cls;
    d.style.cssText = css;
    root.append(d);

    return d;
  };

  const circle =
    "position:absolute;left:0;top:0;border-radius:50%;box-sizing:border-box;display:none;will-change:transform;";

  const rim = "box-shadow:0 0 0 1.5px rgba(0,0,0,.28),inset 0 0 0 1.5px rgba(0,0,0,.28);";

  const ring = `${circle}background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.4);${rim}`;

  const puck =
    `${circle}border:2px solid var(--vg-tint);background:color-mix(in srgb,var(--vg-tint) 25%,transparent);` +
    `align-items:center;justify-content:center;font-weight:600;color:rgba(255,255,255,.92);${rim}`;

  const sticks = new Map<string, { base: HTMLElement; knob: HTMLElement; idleOpacity: string }>();

  const stickNodes = (id: string, style: DomStickStyle) => {
    let nodes = sticks.get(id);

    if (!nodes) {
      nodes = {
        base: el("vg-stick-base", ring + (style.base ?? "")),
        idleOpacity: `${style.idleOpacity ?? 0.75}`,
        knob: el("vg-stick-knob", puck + (style.knob ?? "")),
      };
      nodes.base.dataset.id = id;
      nodes.knob.dataset.id = id;
      sticks.set(id, nodes);
    }

    return nodes;
  };

  const drawSticks = (layouts: StickLayout[]) => {
    const drawn = new Set<string>();

    for (const stick of layouts) {
      const style = opts.sticks?.[stick.id] ?? {};

      if (style === false) {
        continue;
      }

      drawn.add(stick.id);
      const { base, idleOpacity, knob } = stickNodes(stick.id, style);
      const opacity = stick.active ? "1" : idleOpacity;
      set(base, { ...placement(stick.x, stick.y, stick.baseRadius), display: "block", opacity });
      set(knob, {
        ...placement(stick.knobX, stick.knobY, stick.knobRadius),
        display: "flex",
        "font-size": `${Math.round(stick.knobRadius * 0.6)}px`,
        opacity,
        text: stick.label ?? "",
      });
    }

    for (const [id, { base, knob }] of sticks) {
      if (!drawn.has(id)) {
        set(base, { display: "none" });
        set(knob, { display: "none" });
      }
    }
  };

  const buttons = new Map<string, HTMLElement>();

  return {
    draw(pad, tint, show) {
      set(root, { "--vg-tint": tint });
      drawSticks(show ? pad.getStickLayout() : []);

      for (const b of pad.getButtonLayout()) {
        if (b.rest) {
          continue;
        }

        let node = buttons.get(b.id);

        if (!node) {
          node = el(
            "vg-btn",
            `${circle}border:2px solid;align-items:center;justify-content:center;` +
              "font-weight:600;letter-spacing:.04em;color:rgba(255,255,255,.92);",
          );
          node.dataset.id = b.id;
          buttons.set(b.id, node);
        }

        if (!show) {
          set(node, { display: "none" });
          continue;
        }

        set(node, {
          ...placement(b.x, b.y, b.radius),
          background: b.pressed
            ? `color-mix(in srgb, ${tint} 34%, transparent)`
            : "rgba(255,255,255,.08)",
          "border-color": tint,
          display: "flex",
          "font-size": `${Math.round(b.radius * 0.42)}px`,
          opacity: b.pressed ? "1" : "0.55",
          text: b.label ?? "",
        });
      }
    },
    root,
  };
};

/**
 * Wire a {@link VirtualGamepad} to a plain DOM page — the adapter for
 * non-Phaser games (Three.js, canvas, anything). Listens for touch pointer
 * events on `window` (mouse is ignored so desktop keeps its own controls) and
 * renders the sticks + fixed buttons as positioned DOM elements in a
 * `pointer-events:none` overlay, so it never steals taps from the page.
 *
 * The page is responsible for `touch-action: none` on its game surface —
 * without it the browser may scroll/zoom instead of delivering moves.
 *
 * ```ts
 * const gamepad = attachDomGamepad({
 *   buttons: [{ id: "jump", label: "JUMP", position: (v) => ({
 *     x: v.width - 72 - v.inset.right, y: v.height - 72 - v.inset.bottom,
 *   }) }],
 * });
 * // in your game loop:
 * gamepad.update();
 * const stick = gamepad.getStick();
 * if (gamepad.justPressed("jump")) jump();
 * ```
 */
export const attachDomGamepad: (options?: DomGamepadOptions) => DomGamepad = (options = {}) => {
  const pad = new VirtualGamepad(options);
  const ignore = options.ignore ?? defaultIgnore;
  const policy = options.visible ?? "coarse";
  const renderOpts = options.render === false ? null : (options.render ?? {});
  let isTouch = false;
  let visible = true;
  let tint = renderOpts?.tint ?? "#fff";
  let destroyed = false;

  const live = new Set<number>();

  const syncViewport = () => {
    pad.setViewport(window.innerWidth, window.innerHeight, safeAreaInset());
  };

  syncViewport();

  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") {
      return;
    }

    if (!isTouch) {
      isTouch = true;
      options.onFirstTouch?.();
    }

    if (ignore(e.target)) {
      return;
    }

    live.add(e.pointerId);
    pad.pointerDown(e.pointerId, e.clientX, e.clientY);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      pad.pointerMove(e.pointerId, e.clientX, e.clientY);
    }
  };

  const onUp = (e: PointerEvent) => {
    live.delete(e.pointerId);
    pad.pointerUp(e.pointerId);
  };

  const onCancel = (e: PointerEvent) => {
    live.delete(e.pointerId);
    pad.pointerCancel(e.pointerId);
  };

  const onGone = () => {
    live.clear();
    pad.reset();
  };

  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
  window.addEventListener("blur", onGone);
  window.addEventListener("resize", syncViewport);

  const view = renderOpts ? createOverlay(options.root ?? document.body, renderOpts) : null;

  return {
    destroy() {
      if (destroyed) {
        return;
      }

      destroyed = true;
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onGone);
      window.removeEventListener("resize", syncViewport);
      view?.root.remove();
    },
    getStick: (id) => pad.getStick(id),
    isButtonDown: (id) => pad.isButtonDown(id),
    get isTouch() {
      return isTouch;
    },
    justPressed: (id) => pad.justPressed(id),
    justReleased: (id) => pad.justReleased(id),
    pad,
    releasedStick: (id) => pad.releasedStick(id),
    setTint(color) {
      tint = color;
    },
    setVisible(next) {
      visible = next;
    },
    update() {
      pad.reconcile(live);
      pad.nextFrame();
      view?.draw(pad, tint, visible && (isTouch || preShow(policy)));
    },
  };
};

export { VirtualGamepad } from "./core.ts";

export { stickDirection4, stickDirection8 } from "./direction.ts";

export { PhysicalGamepad, isPadConnected } from "./physical.ts";

export { safeAreaInset } from "./safe-area.ts";

export type { PadButton, PhysicalGamepadOptions } from "./physical.ts";

export type {
  ButtonLayout,
  ButtonOptions,
  Dir4,
  Dir8,
  Inset,
  StickLayout,
  StickOptions,
  StickState,
  TouchStickState,
  Vec2,
  VirtualGamepadOptions,
  Viewport,
  VisibilityPolicy,
} from "./types.ts";
