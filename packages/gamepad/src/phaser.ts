import { BlendModes, Input, Scenes } from "phaser";
import type Phaser from "phaser";

import { VirtualGamepad } from "./core.ts";
import { preShow, safeAreaInset } from "./safe-area.ts";
import { screenSpacePosition, screenSpaceTransform } from "./screen-space.ts";
import type { ScreenSpaceTransform } from "./screen-space.ts";
import type {
  StickLayout,
  TouchStickState,
  VirtualGamepadOptions,
  VisibilityPolicy,
} from "./types.ts";

/** How one stick looks. */
export interface PhaserStickStyle {
  /** Knob color. Default: the overlay's tint. */
  tint?: number;
}

export interface PhaserGamepadRenderOptions {
  /** Render depth of the overlay Graphics (default 95 — above the world,
   *  below a DOM HUD). */
  depth?: number;
  /** Knob + button color (default white). Change at runtime with `setTint`. */
  tint?: number;
  /** Blend mode for the Graphics (default `BlendModes.ADD` so it glows
   *  over a dark scene). Button labels always render NORMAL for legibility. */
  blendMode?: BlendModes;
  /** Button label face, to match the game's own. `size` in game px fixes it for
   *  a pixel font; without one it follows the button's radius. */
  label?: { fontFamily: string; size?: number };
  /** Looks by stick id, or `false` for a stick that is never drawn. */
  sticks?: Record<string, PhaserStickStyle | false>;
}

export type PhaserGamepadOptions = VirtualGamepadOptions & {
  /** Extra simultaneous pointers to register. Defaults to one per button and
   *  stick plus a spare, so simultaneous holds are never dropped. */
  extraPointers?: number;
  /** When the overlay renders: "coarse" pre-shown on phones and tablets so the
   *  stick and buttons are discoverable (default), "touch" after the first
   *  touch, or "always". */
  visible?: VisibilityPolicy;
  /** Built-in Graphics renderer config, or `false` to render it yourself from
   *  the exposed `pad`. */
  render?: false | PhaserGamepadRenderOptions;
  /** Fired the first time a touch is seen — e.g. swap an on-screen control
   *  hint, or hide a desktop cursor prompt. */
  onFirstTouch?: () => void;
};

export interface PhaserGamepad {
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
  /** Recolor the knob + buttons (e.g. to the local player's color). */
  setTint: (color: number) => void;
  /** Hide the overlay regardless of `visible` policy — e.g. behind a start
   *  screen — and bring it back. Input keeps working while hidden. */
  setVisible: (visible: boolean) => void;
  /** Call once per frame from your scene's `update()`: reconciles stale
   *  pointers and publishes press edges. The overlay redraws itself at render
   *  time, so this can be called as early in the frame as the game likes. */
  update: () => void;
  destroy: () => void;
}

/**
 * Read the camera state that decides where a `scrollFactor(0)` object lands.
 * Phaser 4's camera type declares `setRotation`/`setAngle` but no readable
 * `rotation`, so the roll is probed instead of assumed to be zero — games that
 * shake the camera (trauma roll) still get an overlay that stays put.
 */
export const cameraView = (camera: Phaser.Cameras.Scene2D.Camera) => {
  const probe: object = camera;
  const raw = "rotation" in probe ? Number(probe.rotation) : 0;
  const rotation = Number.isFinite(raw) ? raw : 0;

  return {
    height: camera.height,
    originX: camera.originX,
    originY: camera.originY,
    rotation,
    width: camera.width,
    zoom: camera.zoom,
  };
};

interface Label {
  key: string;
  text: string;
  x: number;
  y: number;
  radius: number;
  strong: boolean;
}

const labelsOf = (pad: VirtualGamepad, sticks: StickLayout[]) => {
  const out: Label[] = [];

  for (const b of pad.getButtonLayout()) {
    if (!b.rest && b.label !== undefined && b.label !== "") {
      out.push({
        key: `b:${b.id}`,
        radius: b.radius,
        strong: b.pressed,
        text: b.label,
        x: b.x,
        y: b.y,
      });
    }
  }

  for (const s of sticks) {
    if (s.label !== undefined && s.label !== "") {
      out.push({
        key: `s:${s.id}`,
        radius: s.knobRadius,
        strong: s.active,
        text: s.label,
        x: s.knobX,
        y: s.knobY,
      });
    }
  }

  return out;
};

const syncLabels = (
  scene: Phaser.Scene,
  gfx: Phaser.GameObjects.Graphics,
  labels: Label[],
  texts: Map<string, Phaser.GameObjects.Text>,
  pin: ScreenSpaceTransform,
  face: PhaserGamepadRenderOptions["label"],
) => {
  const shown = new Set<string>();

  for (const { key, radius, strong, text: content, x, y } of labels) {
    shown.add(key);
    let text = texts.get(key);

    if (!text) {
      text = scene.add
        .text(0, 0, content, {
          color: "#ffffff",
          fontFamily: face?.fontFamily ?? "system-ui, sans-serif",
          fontStyle: face ? "normal" : "600",
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(gfx.depth + 1);
      texts.set(key, text);
    }

    const at = screenSpacePosition(pin, x, y);
    text.setPosition(at.x, at.y).setRotation(pin.rotation).setScale(pin.scale);
    text.setFontSize(face?.size ?? Math.round(radius * 0.42));
    text.setAlpha(strong ? 1 : 0.75);
  }

  for (const [key, text] of texts) {
    text.setVisible(shown.has(key));
  }
};

const drawStick = (g: Phaser.GameObjects.Graphics, stick: StickLayout, tint: number) => {
  const { x, y, baseRadius, deadZone, knobX, knobY, knobRadius } = stick;
  const fade = stick.active ? 1 : 0.75;
  g.fillStyle(0xff_ff_ff, 0.05 * fade).fillCircle(x, y, baseRadius);
  g.lineStyle(5, 0x00_00_00, 0.28 * fade).strokeCircle(x, y, baseRadius);
  g.lineStyle(2, 0xff_ff_ff, 0.4 * fade).strokeCircle(x, y, baseRadius);

  if (stick.active) {
    g.fillStyle(0xff_ff_ff, 0.12).fillCircle(x, y, deadZone);
  }

  g.fillStyle(tint, 0.22 * fade).fillCircle(knobX, knobY, knobRadius);
  g.lineStyle(5, 0x00_00_00, 0.28 * fade).strokeCircle(knobX, knobY, knobRadius);
  g.lineStyle(2, tint, 0.85 * fade).strokeCircle(knobX, knobY, knobRadius);
};

const drawButtons = (g: Phaser.GameObjects.Graphics, pad: VirtualGamepad, tint: number) => {
  for (const b of pad.getButtonLayout()) {
    if (b.rest) {
      continue;
    }

    g.fillStyle(tint, b.pressed ? 0.34 : 0.12);
    g.fillCircle(b.x, b.y, b.radius);
    g.lineStyle(2, tint, b.pressed ? 0.95 : 0.45);
    g.strokeCircle(b.x, b.y, b.radius);
  }
};

/**
 * Wire a {@link VirtualGamepad} to a Phaser scene: registers extra pointers,
 * forwards touch events (mouse is ignored so a desktop game keeps its own
 * cursor controls), and draws a screen-fixed overlay of the sticks and buttons.
 *
 * The overlay is hit-tested in canvas pixels, so it is also *drawn* in canvas
 * pixels: every frame it counters the main camera's zoom and roll (see
 * {@link screenSpaceTransform}). Works at any zoom, on any scene.
 *
 * ```ts
 * const gamepad = attachVirtualGamepad(this, {
 *   buttons: [{ id: "fire" }], // a "rest" button: any 2nd finger fires
 *   onFirstTouch: () => hideHint(),
 * });
 * // in update():
 * gamepad.update();
 * const stick = gamepad.getStick();
 * if (stick.active && !stick.inDeadZone) steer(stick.angle, stick.magnitude);
 * if (gamepad.isButtonDown("fire")) shoot();
 * ```
 */
export const attachVirtualGamepad: (
  scene: Phaser.Scene,
  options?: PhaserGamepadOptions,
) => PhaserGamepad = (scene, options = {}) => {
  const pad = new VirtualGamepad(options);
  let isTouch = false;
  const policy = options.visible ?? "coarse";
  const renderOpts = options.render === false ? null : (options.render ?? {});
  let tint = renderOpts?.tint ?? 0xff_ff_ff;
  let visible = true;

  scene.input.addPointer(
    options.extraPointers ??
      Math.max(2, (options.buttons?.length ?? 0) + (options.sticks?.length ?? 1) + 1),
  );

  const syncViewport = () => {
    const { width, height } = scene.scale;
    const raw = safeAreaInset();
    const sx = window.innerWidth > 0 ? width / window.innerWidth : 1;
    const sy = window.innerHeight > 0 ? height / window.innerHeight : 1;
    pad.setViewport(width, height, {
      bottom: raw.bottom * sy,
      left: raw.left * sx,
      right: raw.right * sx,
      top: raw.top * sy,
    });
  };

  syncViewport();

  const onDown = (p: Phaser.Input.Pointer) => {
    if (!p.wasTouch) {
      return;
    }

    if (!isTouch) {
      isTouch = true;
      options.onFirstTouch?.();
    }

    syncViewport();
    pad.pointerDown(p.id, p.x, p.y);
  };

  const onMove = (p: Phaser.Input.Pointer) => {
    if (p.wasTouch) {
      pad.pointerMove(p.id, p.x, p.y);
    }
  };

  const onUp = (p: Phaser.Input.Pointer) => {
    if (p.wasCanceled) {
      pad.pointerCancel(p.id);
    } else {
      pad.pointerUp(p.id);
    }
  };

  scene.input.on(Input.Events.POINTER_DOWN, onDown);
  scene.input.on(Input.Events.POINTER_MOVE, onMove);
  scene.input.on(Input.Events.POINTER_UP, onUp);

  let gfx: Phaser.GameObjects.Graphics | null = null;
  const labels = new Map<string, Phaser.GameObjects.Text>();

  if (renderOpts) {
    gfx = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(renderOpts.depth ?? 95)
      .setBlendMode(renderOpts.blendMode ?? BlendModes.ADD);
  }

  const draw = () => {
    if (!gfx) {
      return;
    }

    const pin = screenSpaceTransform(cameraView(scene.cameras.main));
    gfx.setPosition(pin.x, pin.y).setRotation(pin.rotation).setScale(pin.scale);
    gfx.clear();
    const show = visible && (isTouch || preShow(policy));

    const sticks = show
      ? pad.getStickLayout().filter((stick) => renderOpts?.sticks?.[stick.id] !== false)
      : [];

    for (const stick of sticks) {
      const style = renderOpts?.sticks?.[stick.id];
      drawStick(gfx, stick, (style === false ? undefined : style?.tint) ?? tint);
    }

    if (show) {
      drawButtons(gfx, pad, tint);
    }

    syncLabels(scene, gfx, show ? labelsOf(pad, sticks) : [], labels, pin, renderOpts?.label);
  };

  scene.events.on(Scenes.Events.PRE_RENDER, draw);
  scene.events.once(Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Scenes.Events.PRE_RENDER, draw);
  });

  return {
    destroy() {
      scene.input.off(Input.Events.POINTER_DOWN, onDown);
      scene.input.off(Input.Events.POINTER_MOVE, onMove);
      scene.input.off(Input.Events.POINTER_UP, onUp);
      scene.events.off(Scenes.Events.PRE_RENDER, draw);
      gfx?.destroy();

      for (const t of labels.values()) {
        t.destroy();
      }

      labels.clear();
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
    setTint: (color) => {
      tint = color;
    },
    setVisible: (next) => {
      visible = next;
    },
    update() {
      const live: number[] = [];

      for (const ptr of scene.input.manager.pointers) {
        if (ptr.isDown) {
          live.push(ptr.id);
        }
      }

      pad.reconcile(live);
      pad.nextFrame();
      syncViewport();
    },
  };
};

export { VirtualGamepad } from "./core.ts";

export { stickDirection4, stickDirection8 } from "./direction.ts";

export { PhysicalGamepad, isPadConnected } from "./physical.ts";

export { safeAreaInset } from "./safe-area.ts";

export { screenSpacePosition, screenSpaceTransform } from "./screen-space.ts";

export type { PadButton, PhysicalGamepadOptions } from "./physical.ts";

export type { CameraView, ScreenSpaceTransform } from "./screen-space.ts";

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
