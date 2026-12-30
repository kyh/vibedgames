import type Phaser from "phaser";
import { Math as PhaserMath } from "phaser";
import { between, createSprites } from "../sprites.ts";

export interface ShockRing2dOptions {
  color?: number;
  depth?: number;
  /** 1 faces the camera, 0.35 lies on the ground of a side view or a tilted map. Default 1. */
  flatten?: number;
}

const LIFE = 0.42;
const RINGS = 5;
const SEGMENTS = 72;

/** A ring that opens fast and thins as it goes, and stops at an exact radius: the edge of the harm. */
export const createShockRing2d = (scene: Phaser.Scene, options: ShockRing2dOptions = {}) => {
  const { color = 0x2f_b8_ff, depth = 45, flatten = 1 } = options;
  const sprites = createSprites(scene, 60, depth);

  const rings = Array.from({ length: RINGS }, () => ({
    age: LIFE,
    graphics: scene.add.graphics().setDepth(depth).setScale(1, flatten).setVisible(false),
    radius: 0,
    seed: 0,
  }));

  let next = 0;

  const band = (
    { graphics, seed }: (typeof rings)[number],
    [outer, thick]: readonly [number, number],
    [tint, alpha]: readonly [number, number],
  ) => {
    const points: PhaserMath.Vector2[] = [];

    for (let i = 0; i <= SEGMENTS; i += 1) {
      const angle = (i / SEGMENTS) * Math.PI * 2;
      points.push(new PhaserMath.Vector2(Math.cos(angle) * outer, Math.sin(angle) * outer));
    }

    for (let i = SEGMENTS; i >= 0; i -= 1) {
      const angle = (i / SEGMENTS) * Math.PI * 2;
      const torn = Math.sin(angle * 9 + seed) + Math.sin(angle * 17 - seed * 2) * 0.7;
      const inner = outer - thick * (1 + torn * 0.24);
      points.push(new PhaserMath.Vector2(Math.cos(angle) * inner, Math.sin(angle) * inner));
    }

    graphics.fillStyle(tint, alpha).fillPoints(points, true);
  };

  const draw = (ring: (typeof rings)[number]) => {
    const { age, graphics, radius } = ring;
    const t = age / LIFE;
    graphics.clear().setVisible(t < 1);

    if (t >= 1) {
      return;
    }

    const outer = radius * (0.18 + 0.82 * (1 - (1 - t) ** 3.4));
    const thick = radius * 0.24 * (1 - t) ** 1.5;
    graphics.fillStyle(color, 0.22 * (1 - t) ** 2).fillCircle(0, 0, outer - thick);
    band(ring, [outer, thick * 1.7], [color, 0.35 * (1 - t)]);
    band(ring, [outer, thick], [color, Math.min(1, 2 - t * 2)]);
    band(ring, [outer, thick * 0.36], [0xff_ff_ff, Math.min(1, 1.6 - t * 1.6)]);
  };

  return {
    destroy: () => {
      sprites.destroy();

      for (const { graphics } of rings) {
        graphics.destroy();
      }
    },

    /** For `camera.ignore`, when the game has a second camera for its HUD. */
    objects: [...sprites.objects, ...rings.map(({ graphics }) => graphics)],

    /** `radius` in pixels, where the ring stops. */
    play: (x: number, y: number, radius: number) => {
      const ring = rings[next];
      next = (next + 1) % RINGS;

      if (!ring) {
        return;
      }

      Object.assign(ring, { age: 0, radius, seed: between(0, 6) });
      ring.graphics.setPosition(x, y);
      draw(ring);

      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2 + between(-0.12, 0.12);
        const across = Math.cos(angle);
        const down = Math.sin(angle) * flatten;
        sprites.spawn({
          color,
          dx: across * radius * 0.55,
          dy: down * radius * 0.55,
          end: 0.3,
          height: radius * 0.05,
          life: between(0.26, 0.44),
          rotation: Math.atan2(down, across),
          shape: "shard",
          width: radius * between(0.2, 0.4),
          x: x + across * radius * 0.4,
          y: y + down * radius * 0.4,
        });
      }
    },

    update: (delta: number) => {
      sprites.update(delta);

      for (const ring of rings) {
        if (ring.age < LIFE) {
          ring.age += delta;
          draw(ring);
        }
      }
    },
  };
};
