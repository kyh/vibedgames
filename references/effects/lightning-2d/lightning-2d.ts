import type Phaser from "phaser";
import { Math as PhaserMath } from "phaser";
import { between, createSprites } from "../sprites.ts";

export interface Lightning2dOptions {
  color?: number;
  depth?: number;
  /** Pass false for players who ask for reduced motion or flashes: one steady bolt instead of three. */
  flicker?: boolean;
  /** Width of the white core, in pixels. Default 3. */
  width?: number;
}

interface Point {
  x: number;
  y: number;
}

interface Strike {
  age: number;
  from: Point;
  graphics: Phaser.GameObjects.Graphics;
  shape: number;
  to: Point;
}

const LIFE = 0.3;
const RESHAPE = 0.055;
const STRIKES = 6;

const crooked: (from: Point, to: Point, sway: number) => Point[] = (from, to, sway) => {
  const length = Math.hypot(to.x - from.x, to.y - from.y);

  if (length < 12) {
    return [from, to];
  }

  const off = between(-sway, sway) * length;
  const at = between(0.42, 0.58);

  const middle = {
    x: from.x + (to.x - from.x) * at - ((to.y - from.y) / length) * off,
    y: from.y + (to.y - from.y) * at + ((to.x - from.x) / length) * off,
  };

  return [...crooked(from, middle, sway).slice(0, -1), ...crooked(middle, to, sway)];
};

/** A forked bolt between two points that jumps to a new path twice before it dies. */
export const createLightning2d = (scene: Phaser.Scene, options: Lightning2dOptions = {}) => {
  const { color = 0x7a_8c_ff, depth = 50, flicker = true, width = 3 } = options;
  const sprites = createSprites(scene, 40, depth + 1);

  const strikes = Array.from({ length: STRIKES }, () => {
    const strike: Strike = {
      age: LIFE,
      from: { x: 0, y: 0 },
      graphics: scene.add.graphics().setDepth(depth).setVisible(false),
      shape: -1,
      to: { x: 0, y: 0 },
    };

    return strike;
  });

  let next = 0;

  const trace = (graphics: Phaser.GameObjects.Graphics, path: Point[], thick: number) => {
    const line = path.map(({ x, y }) => new PhaserMath.Vector2(x, y));

    for (const [scale, tint, alpha] of [
      [6.5, color, 0.16],
      [3, color, 0.85],
      [1, 0xff_ff_ff, 1],
    ] as const) {
      graphics.lineStyle(thick * scale, tint, alpha).strokePoints(line);
    }
  };

  const draw = ({ from, graphics, to }: Strike) => {
    const path = crooked(from, to, 0.16);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const heading = Math.atan2(to.y - from.y, to.x - from.x);
    graphics.clear();

    for (let i = 0; i < 3; i += 1) {
      const root = path[Math.floor(path.length * between(0.2, 0.75))];

      if (root) {
        const angle = heading + (i % 2 === 0 ? 1 : -1) * between(0.35, 0.8);
        const far = length * between(0.14, 0.28);
        const tip = { x: root.x + Math.cos(angle) * far, y: root.y + Math.sin(angle) * far };
        trace(graphics, crooked(root, tip, 0.2), width * 0.5);
      }
    }

    trace(graphics, path, width);
  };

  return {
    destroy: () => {
      sprites.destroy();

      for (const { graphics } of strikes) {
        graphics.destroy();
      }
    },

    /** For `camera.ignore`, when the game has a second camera for its HUD. */
    objects: [...sprites.objects, ...strikes.map(({ graphics }) => graphics)],

    /** From the caster to the target, in pixels. Chain it: each target is the next one's `from`. */
    play: (from: Point, to: Point) => {
      const strike = strikes[next];
      next = (next + 1) % STRIKES;

      if (!strike) {
        return;
      }

      strike.age = 0;
      strike.shape = 0;
      strike.from = { x: from.x, y: from.y };
      strike.to = { x: to.x, y: to.y };
      draw(strike);
      strike.graphics.setVisible(true).setAlpha(1);
      sprites.spawn({ color, life: 0.26, shape: "glow", width: width * 42, x: to.x, y: to.y });
      sprites.spawn({ end: 0.3, life: 0.12, shape: "star", width: width * 20, x: to.x, y: to.y });

      for (let i = 0; i < 7; i += 1) {
        const angle = between(0, Math.PI * 2);
        const far = width * between(10, 24);
        sprites.spawn({
          color,
          dx: Math.cos(angle) * far,
          dy: Math.sin(angle) * far,
          end: 0.2,
          height: width * 1.1,
          life: between(0.16, 0.34),
          rotation: angle,
          shape: "shard",
          width: width * between(5, 10),
          x: to.x,
          y: to.y,
        });
      }
    },

    update: (delta: number) => {
      sprites.update(delta);

      for (const strike of strikes) {
        if (strike.age >= LIFE) {
          continue;
        }

        strike.age += delta;
        const shape = Math.floor(strike.age / RESHAPE);

        if (flicker && shape !== strike.shape && shape < 3) {
          strike.shape = shape;
          draw(strike);
        }

        const left = 1 - strike.age / LIFE;
        strike.graphics.setVisible(left > 0).setAlpha(Math.max(0, Math.min(1, left * 1.8)));
      }
    },
  };
};
