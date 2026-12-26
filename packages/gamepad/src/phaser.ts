import { BlendModes, Input, Scenes } from "phaser";
import type Phaser from "phaser";

import { VirtualGamepad } from "./core.ts";
import { preShow, safeAreaInset } from "./safe-area.ts";
import { screenSpacePosition, screenSpaceTransform } from "./screen-space.ts";
import type { ScreenSpaceTransform } from "./screen-space.ts";
import type { AimState, StickState, VirtualGamepadOptions, VisibilityPolicy } from "./types.ts";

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
}

export type PhaserGamepadOptions = VirtualGamepadOptions & {
  /** Extra simultaneous pointers to register. Defaults to one per button plus
   *  two for the stick + a spare, so simultaneous holds are never dropped. */
  extraPointers?: number;
  /** When the overlay renders: "touch" after the first touch (default),
   *  "coarse" pre-shown on touch-capable devices so fixed buttons are
   *  discoverable, or "always". */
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
  /** Current stick reading. */
  getStick: () => StickState;
  isButtonDown: (id: string) => boolean;
  /** Edge-triggered press since last `update()` (tap = one action). */
  justPressed: (id: string) => boolean;
  justReleased: (id: string) => boolean;
  /** An aim button's live drag (see `ButtonOptions.aim`). */
  getAim: (id: string) => AimState;
  /** The drag an aim button had when released this frame, else null. */
  releasedAim: (id: string) => AimState | null;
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

const syncLabels = (
  scene: Phaser.Scene,
  gfx: Phaser.GameObjects.Graphics,
  pad: VirtualGamepad,
  labels: Map<string, Phaser.GameObjects.Text>,
  show: boolean,
  pin: ScreenSpaceTransform,
  face: PhaserGamepadRenderOptions["label"],
) => {
  for (const b of pad.getButtonLayout()) {
    if (b.rest || b.label === undefined || b.label === "") {
      continue;
    }

    let text = labels.get(b.id);

    if (!text) {
      text = scene.add
        .text(0, 0, b.label, {
          color: "#ffffff",
          fontFamily: face?.fontFamily ?? "system-ui, sans-serif",
          fontStyle: face ? "normal" : "600",
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(gfx.depth + 1);
      labels.set(b.id, text);
    }

    text.setVisible(show);

    if (!show) {
      continue;
    }

    const at = screenSpacePosition(pin, b.x, b.y);
    text.setPosition(at.x, at.y).setRotation(pin.rotation).setScale(pin.scale);
    text.setFontSize(face?.size ?? Math.round(b.radius * 0.42));
    text.setAlpha(b.pressed ? 1 : 0.75);
  }
};

const drawGamepad = (g: Phaser.GameObjects.Graphics, pad: VirtualGamepad, tint: number) => {
  const geom = pad.getStickGeometry();
  const stick = pad.getStick();

  if (geom && stick.active) {
    const { radius, deadZone, knobRadius } = geom;
    const ax = stick.anchorX;
    const ay = stick.anchorY;
    const clamped = Math.min(stick.distance, radius);
    const kx = stick.distance > 0.001 ? ax + (stick.dx / stick.distance) * clamped : ax;
    const ky = stick.distance > 0.001 ? ay + (stick.dy / stick.distance) * clamped : ay;
    g.fillStyle(0xff_ff_ff, 0.05).fillCircle(ax, ay, radius);
    g.lineStyle(2, 0xff_ff_ff, 0.2).strokeCircle(ax, ay, radius);
    g.fillStyle(0xff_ff_ff, 0.12).fillCircle(ax, ay, deadZone);
    g.fillStyle(tint, 0.22).fillCircle(kx, ky, knobRadius);
    g.lineStyle(2, tint, 0.85).strokeCircle(kx, ky, knobRadius);
  }

  for (const b of pad.getButtonLayout()) {
    if (b.rest) {
      continue;
    }

    if (b.aim?.active === true) {
      const { radius, dx, dy } = b.aim;
      const d = Math.hypot(dx, dy);
      const k = d > radius ? radius / d : 1;
      g.fillStyle(0xff_ff_ff, 0.05).fillCircle(b.x, b.y, radius + b.radius * 0.5);
      g.lineStyle(2, 0xff_ff_ff, 0.2).strokeCircle(b.x, b.y, radius + b.radius * 0.5);
      g.fillStyle(tint, 0.3).fillCircle(b.x + dx * k, b.y + dy * k, b.radius * 0.6);
      g.lineStyle(2, tint, 0.95).strokeCircle(b.x + dx * k, b.y + dy * k, b.radius * 0.6);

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
 * cursor controls), and draws a screen-fixed joystick + buttons overlay.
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
  const policy = options.visible ?? "touch";
  const renderOpts = options.render === false ? null : (options.render ?? {});
  let tint = renderOpts?.tint ?? 0xff_ff_ff;
  let visible = true;

  scene.input.addPointer(options.extraPointers ?? Math.max(2, (options.buttons?.length ?? 0) + 2));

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
    pad.pointerUp(p.id);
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

    if (show) {
      drawGamepad(gfx, pad, tint);
    }

    syncLabels(scene, gfx, pad, labels, show, pin, renderOpts?.label);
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
    getAim: (id) => pad.getAim(id),
    getStick: () => pad.getStick(),
    isButtonDown: (id) => pad.isButtonDown(id),
    get isTouch() {
      return isTouch;
    },
    justPressed: (id) => pad.justPressed(id),
    justReleased: (id) => pad.justReleased(id),
    pad,
    releasedAim: (id) => pad.releasedAim(id),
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

export { VirtualGamepad, stickDirection4, stickDirection8 } from "./core.ts";

export { PhysicalGamepad, isPadConnected } from "./physical.ts";

export { safeAreaInset } from "./safe-area.ts";

export { screenSpacePosition, screenSpaceTransform } from "./screen-space.ts";

export type { PadButton, PhysicalGamepadOptions } from "./physical.ts";

export type { CameraView, ScreenSpaceTransform } from "./screen-space.ts";

export type {
  AimOptions,
  AimState,
  ButtonLayout,
  ButtonOptions,
  Dir4,
  Dir8,
  Inset,
  StickGeometry,
  StickOptions,
  StickState,
  Vec2,
  VirtualGamepadOptions,
  Viewport,
  VisibilityPolicy,
} from "./types.ts";
