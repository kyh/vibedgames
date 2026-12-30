import type Phaser from "phaser";
import { Math as PhaserMath } from "phaser";
import { between, createSprites } from "../sprites.ts";

export interface SlashArc2dOptions {
  color?: number;
  depth?: number;
  /** Radians the blade sweeps. Default 2.5. */
  sweep?: number;
}

const LIFE = 0.26;
const LINGER = 0.4;
const CUT = 0.42;
const SEGMENTS = 26;
const SWINGS = 3;

interface Point {
  readonly x: number;
  readonly y: number;
}

/** A sprite or a container, wherever it is nested, or a plain point. */
interface Anchor extends Point {
  getWorldTransformMatrix?: () => { tx: number; ty: number };
}

interface Swing {
  age: number;
  at: Anchor;
  flip: number;
  graphics: Phaser.GameObjects.Graphics;
  reach: number;
  /** Where the shoulder is now. */
  shoulder: { x: number; y: number };
}

const crescent = (
  { flip, graphics, reach }: Swing,
  [tail, head]: readonly [number, number],
  thick: number,
  [tint, alpha]: readonly [number, number],
) => {
  const outer: PhaserMath.Vector2[] = [];
  const inner: PhaserMath.Vector2[] = [];

  for (let i = 0; i <= SEGMENTS; i += 1) {
    const u = i / SEGMENTS;
    const angle = (tail + (head - tail) * u) * flip;
    const wide = reach * thick * u ** 1.2 * (1 - u) ** 0.45 * 1.7;
    outer.push(new PhaserMath.Vector2(Math.cos(angle) * reach, Math.sin(angle) * reach));
    inner.push(
      new PhaserMath.Vector2(Math.cos(angle) * (reach - wide), Math.sin(angle) * (reach - wide)),
    );
  }

  graphics.fillStyle(tint, alpha).fillPoints([...outer, ...inner.toReversed()], true);
};

const follow = ({ at, shoulder }: Swing) => {
  const world = at.getWorldTransformMatrix?.();
  shoulder.x = world ? world.tx : at.x;
  shoulder.y = world ? world.ty : at.y;
};

/** The blade's path: it grows with the swing, thickest behind the edge, then thins away from the tail. */
export const createSlashArc2d = (scene: Phaser.Scene, options: SlashArc2dOptions = {}) => {
  const { color = 0x5c_c8_ff, depth = 50, sweep = 2.5 } = options;
  const sprites = createSprites(scene, 24, depth + 1);

  const swings = Array.from({ length: SWINGS }, () => {
    const swing: Swing = {
      age: LIFE,
      at: { x: 0, y: 0 },
      flip: 1,
      graphics: scene.add.graphics().setDepth(depth).setVisible(false),
      reach: 0,
      shoulder: { x: 0, y: 0 },
    };

    return swing;
  });

  let next = 0;

  const draw = (swing: Swing) => {
    const { age, graphics, shoulder } = swing;
    const shown = age < LIFE;
    graphics.setVisible(shown).clear();

    if (!shown) {
      return;
    }

    graphics.setPosition(shoulder.x, shoulder.y);
    const t = age / LIFE;
    const head = -sweep / 2 + sweep * (1 - (1 - Math.min(1, t / CUT + 0.25)) ** 2);
    const tail = -sweep / 2 + sweep * Math.max(0, (t - 0.25) / 0.75) ** 1.4;
    const thin = 1 - Math.max(0, (t - CUT) / (1 - CUT)) ** 1.5;
    crescent(swing, [tail, head], 0.5 * thin, [color, 0.35]);
    crescent(swing, [tail + (head - tail) * 0.12, head], 0.34 * thin, [color, 0.95]);
    crescent(swing, [tail + (head - tail) * 0.35, head], 0.15 * thin, [0xff_ff_ff, 1]);
  };

  return {
    destroy: () => {
      sprites.destroy();

      for (const { graphics } of swings) {
        graphics.destroy();
      }
    },

    /** For `camera.ignore`, when the game has a second camera for its HUD. */
    objects: [...sprites.objects, ...swings.map(({ graphics }) => graphics)],

    /**
     * Play it on the first active frame. `at` is the shoulder: pass a sprite or
     * container and the arc moves with it. `direction` is where the hero faces, in radians; `reach` is the blade's true reach in pixels;
     * `upward` turns the second hit of a combo the other way.
     */
    play: (at: Anchor, direction: number, reach: number, upward = false) => {
      const swing = swings[next];
      next = (next + 1) % SWINGS;

      if (!swing) {
        return;
      }

      const flip = upward ? -1 : 1;
      Object.assign(swing, { age: 0, at, flip, reach });
      swing.graphics.setRotation(direction);
      follow(swing);
      draw(swing);

      for (let i = 0; i < 6; i += 1) {
        const angle = direction + between(-0.1, 0.5) * sweep * flip;
        const along = angle + (Math.PI / 2) * flip;
        sprites.spawn({
          color,
          dx: Math.cos(along) * reach * 0.55,
          dy: Math.sin(along) * reach * 0.55,
          end: 0.2,
          height: reach * 0.05,
          life: between(0.14, 0.26),
          on: swing.shoulder,
          rotation: along,
          shape: "shard",
          wait: 0.03 + i * 0.012,
          width: reach * between(0.18, 0.34),
          x: Math.cos(angle) * reach * 0.96,
          y: Math.sin(angle) * reach * 0.96,
        });
      }
    },

    update: (delta: number) => {
      for (const swing of swings) {
        if (swing.age < LINGER) {
          follow(swing);
        }

        if (swing.age < LIFE) {
          swing.age += delta;
          draw(swing);
        } else {
          swing.age += delta;
        }
      }

      sprites.update(delta);
    },
  };
};
