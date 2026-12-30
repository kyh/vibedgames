import type Phaser from "phaser";
import { between, createSprites } from "../sprites.ts";

export interface HitBurst2dOptions {
  color?: number;
  depth?: number;
  /** 0 to 1: how strong the white star is. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** How many can show at once before the oldest is cut short. Default 10. */
  most?: number;
  /** Length of the longest spark's flight, in pixels. Default 90; use about twice the character's width. */
  reach?: number;
}

/** Sparks that leave along the blow, a star at the point of contact, and two bits that fall. */
export const createHitBurst2d = (scene: Phaser.Scene, options: HitBurst2dOptions = {}) => {
  const { color = 0xff_9d_2e, depth = 50, flash = 1, most = 10, reach = 90 } = options;
  const sprites = createSprites(scene, most * 40, depth);

  return {
    destroy: sprites.destroy,

    /** For `camera.ignore`, when the game has a second camera for its HUD. */
    objects: sprites.objects,

    /** `direction` is the way the blow travels, in radians. `heavy` is a finisher or a kill. */
    play: (x: number, y: number, direction: number, heavy = false) => {
      const force = heavy ? 1.45 : 1;
      sprites.spawn({ color, life: 0.16, shape: "glow", width: reach * 1.3 * force, x, y });

      for (let i = 0; i < (heavy ? 16 : 9); i += 1) {
        const lean = between(-1, 1);
        const angle = direction + lean * Math.abs(lean) * 1.25;
        const far = reach * force * between(0.35, 1) * (1 - Math.abs(lean) * 0.35);
        const life = between(0.2, 0.42);
        const width = reach * between(0.35, 0.75) * force;

        const spark = {
          dx: Math.cos(angle) * far,
          dy: Math.sin(angle) * far,
          end: 0.35,
          life,
          rotation: angle,
          shape: "shard",
          width,
          x,
          y,
        } as const;

        sprites.spawn({ ...spark, color, height: width * 0.24 });
        sprites.spawn({
          ...spark,
          height: width * 0.1,
          life: life * 0.75,
          width: width * 0.8,
        });
      }

      for (let i = 0; i < (heavy ? 5 : 2); i += 1) {
        sprites.spawn({
          color,
          dx: (Math.cos(direction) * between(0.22, 0.78) + between(-0.22, 0.22)) * reach,
          dy: -between(0.45, 1) * reach,
          gravity: reach * 10,
          life: between(0.35, 0.55),
          shape: "dot",
          spin: 9,
          width: reach * between(0.05, 0.1),
          x,
          y,
        });
      }

      if (flash > 0) {
        const star = { rotation: direction, shape: "star", x, y } as const;
        sprites.spawn({
          ...star,
          alpha: flash,
          color,
          end: 0.5,
          life: 0.15,
          width: reach * 1.3 * force,
        });
        sprites.spawn({
          ...star,
          alpha: flash,
          end: 0.4,
          life: 0.11,
          width: reach * 0.9 * force,
        });
      }
    },

    update: sprites.update,
  };
};
