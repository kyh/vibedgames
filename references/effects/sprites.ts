import type Phaser from "phaser";
import { BlendModes } from "phaser";

const SIZE = 64;
const HALF = SIZE / 2;

type Painter = (context: CanvasRenderingContext2D) => void;

const soft = (context: CanvasRenderingContext2D, stops: readonly (readonly [number, number])[]) => {
  const fill = context.createRadialGradient(HALF, HALF, 0, HALF, HALF, HALF);

  for (const [at, alpha] of stops) {
    fill.addColorStop(at, `rgba(255,255,255,${alpha})`);
  }

  context.fillStyle = fill;
  context.fillRect(0, 0, SIZE, SIZE);
};

const SHAPES = {
  dot: {
    paint: (context) => {
      soft(context, [
        [0, 1],
        [0.78, 1],
        [0.94, 0],
      ]);
    },
    size: SIZE,
  },
  glow: {
    paint: (context) => {
      soft(context, [
        [0, 1],
        [0.25, 0.55],
        [0.6, 0.14],
        [1, 0],
      ]);
    },
    size: SIZE,
  },
  puff: {
    paint: (context) => {
      for (const [x, y, r] of [
        [32, 34, 19],
        [19, 37, 13],
        [45, 38, 13],
        [25, 22, 13],
        [41, 23, 12],
      ] as const) {
        const lump = context.createRadialGradient(x, y - 3, r * 0.2, x, y, r);
        lump.addColorStop(0, "rgba(255,255,255,1)");
        lump.addColorStop(0.72, "rgba(226,226,226,0.95)");
        lump.addColorStop(1, "rgba(205,205,205,0)");
        context.fillStyle = lump;
        context.fillRect(0, 0, SIZE, SIZE);
      }
    },
    size: SIZE,
  },
  dust: {
    paint: (context) => {
      for (const [x, y, r, alpha] of [
        [32, 36, 26, 0.8],
        [17, 41, 17, 0.6],
        [47, 42, 17, 0.6],
        [26, 24, 16, 0.5],
        [42, 25, 14, 0.4],
      ] as const) {
        const lump = context.createRadialGradient(x, y, 0, x, y, r);
        lump.addColorStop(0, `rgba(255,255,255,${alpha})`);
        lump.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.7})`);
        lump.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = lump;
        context.fillRect(0, 0, SIZE, SIZE);
      }
    },
    size: SIZE,
  },
  shard: {
    paint: (context) => {
      context.fillStyle = "#fff";
      context.beginPath();
      context.moveTo(0, HALF);
      context.quadraticCurveTo(44, 0, SIZE, HALF);
      context.quadraticCurveTo(44, SIZE, 0, HALF);
      context.fill();
    },
    size: SIZE,
  },
  star: {
    paint: (context) => {
      context.fillStyle = "#fff";
      context.beginPath();

      for (let i = 0; i < 16; i += 1) {
        const long = i % 4 === 0 ? 1 : 0.66;
        const reach = HALF * (i % 2 === 0 ? long : 0.26);
        const turn = (i / 16) * Math.PI * 2;
        context.lineTo(HALF + Math.cos(turn) * reach, HALF + Math.sin(turn) * reach);
      }

      context.fill();
    },
    size: SIZE,
  },
} satisfies Record<string, { paint: Painter; size: number }>;

export type Shape = keyof typeof SHAPES;

export interface Sprite {
  /** Lights up what is behind it. Leave it off for anything that must read on a pale background. */
  add?: boolean;
  alpha?: number;
  color?: number;
  /** How far it drifts over its life, in pixels, slowing down. */
  dx?: number;
  dy?: number;
  /** Size at the end, as a multiple of the size at the start. */
  end?: number;
  /** Pixels per second squared. Falling things arc instead of slowing down. */
  gravity?: number;
  /** Height in pixels, when it is not as tall as it is wide. */
  height?: number;
  /** Seconds. */
  life: number;
  /** Something that moves: `x` and `y` are then measured from it. */
  on?: { readonly x: number; readonly y: number };
  rotation?: number;
  shape: Shape;
  /** Shrinks away instead of fading, so overlapping puffs stay solid. */
  shrink?: boolean;
  /** Radians per second. */
  spin?: number;
  /** The colour it turns into. */
  to?: number;
  /** Seconds before it shows. */
  wait?: number;
  width: number;
  x: number;
  y: number;
}

const WHITE = 0xff_ff_ff;

const channel = (from: number, to: number, t: number, unit: number) => {
  const a = Math.floor(from / unit) % 256;

  return Math.round(a + ((Math.floor(to / unit) % 256) - a) * t) * unit;
};

const mix = (from: number, to: number, t: number) =>
  channel(from, to, t, 0x1_00_00) + channel(from, to, t, 0x1_00) + channel(from, to, t, 1);

const textureFor = (scene: Phaser.Scene, shape: Shape) => {
  const key = `reference-${shape}`;

  if (!scene.textures.exists(key)) {
    const { paint, size } = SHAPES[shape];
    const texture = scene.textures.createCanvas(key, size, size);

    if (texture) {
      paint(texture.context);
      texture.refresh();
    }
  }

  return key;
};

/**
 * A fixed set of images that fly, fade and are used again, so an effect makes
 * nothing while the game runs. When all are busy the oldest is taken.
 */
export const createSprites = (scene: Phaser.Scene, count: number, depth: number) => {
  const idle: Sprite = { life: 0, shape: "glow", width: 0, x: 0, y: 0 };

  const slots = Array.from({ length: count }, () => ({
    age: 1,
    image: scene.add.image(0, 0, textureFor(scene, "glow")).setVisible(false).setDepth(depth),
    sprite: idle,
  }));

  let next = 0;
  let spawned = 0;

  const place = ({ age, image, sprite }: (typeof slots)[number]) => {
    const { alpha = 1, color = WHITE, dx = 0, dy = 0, end = 1, gravity = 0, life, width } = sprite;
    const shrink = sprite.shrink === true;
    const shown = age >= 0 && age < life;
    image.setVisible(shown);

    if (!shown) {
      return;
    }

    const t = age / life;
    const eased = 1 - (1 - t) ** 2.4;
    const travel = gravity === 0 ? eased : t;
    const scale = (1 + (end - 1) * eased) * (shrink ? 1 - t ** 3 : 1);
    image
      .setPosition(
        (sprite.on?.x ?? 0) + sprite.x + dx * travel,
        (sprite.on?.y ?? 0) + sprite.y + dy * travel + (gravity * age * age) / 2,
      )
      .setRotation((sprite.rotation ?? 0) + (sprite.spin ?? 0) * age)
      .setDisplaySize(width * scale, (sprite.height ?? width) * scale)
      .setAlpha(shrink ? alpha : alpha * (1 - t ** 2.2))
      .setTint(sprite.to === undefined ? color : mix(color, sprite.to, Math.min(1, t * 1.5)));
  };

  return {
    destroy: () => {
      for (const { image } of slots) {
        image.destroy();
      }
    },

    /** For `camera.ignore`, when the game has a second camera for its HUD. */
    objects: slots.map(({ image }) => image),

    spawn: (sprite: Sprite) => {
      const slot = slots[next];
      next = (next + 1) % count;
      spawned = (spawned + 1) % 100_000;

      if (!slot) {
        return;
      }

      slot.sprite = sprite;
      slot.age = -(sprite.wait ?? 0);
      slot.image
        .setTexture(textureFor(scene, sprite.shape))
        .setDepth(depth + spawned / 1_000_000)
        .setBlendMode(sprite.add === true ? BlendModes.ADD : BlendModes.NORMAL);
      place(slot);
    },

    /** Advances every image; `delta` is in seconds and takes the game's own slow motion and pause. */
    update: (delta: number) => {
      for (const slot of slots) {
        if (slot.age < slot.sprite.life) {
          slot.age += delta;
          place(slot);
        }
      }
    },
  };
};

/** A number between the two, evenly spread. */
export const between = (low: number, high: number) => low + Math.random() * (high - low);
