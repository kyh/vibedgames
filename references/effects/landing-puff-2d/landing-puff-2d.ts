import type Phaser from "phaser";
import { between, createSprites } from "../sprites.ts";

export interface LandingPuff2dOptions {
  /** Match it to the ground. Default pale dust. */
  color?: number;
  depth?: number;
  /** Width of the character's feet, in pixels. Default 30. */
  size?: number;
}

/** Dust that rolls out both ways along the ground, sized by how hard the landing was. */
export const createLandingPuff2d = (scene: Phaser.Scene, options: LandingPuff2dOptions = {}) => {
  const { color = 0xf0_e6_d4, depth = 40, size = 30 } = options;
  const sprites = createSprites(scene, 90, depth);

  return {
    destroy: sprites.destroy,

    /** For `camera.ignore`, when the game has a second camera for its HUD. */
    objects: sprites.objects,

    /** Play it at the feet. `force` is 0 to 1: fall speed over the fastest fall; skip it under 0.15. */
    play: (x: number, y: number, force: number) => {
      const strength = (size / 30) * (0.45 + Math.min(1, Math.max(0, force)) * 0.75);

      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i += 1) {
          const width = between(40, 54) * strength * (1 - i * 0.16);
          const height = width * between(0.55, 0.7);
          sprites.spawn({
            alpha: 0.9,
            color,
            dx: side * strength * (14 + i * 20 + between(0, 8)),
            dy: -between(2, 9) * strength,
            end: 1.5,
            height,
            life: between(0.4, 0.55) + i * 0.04,
            rotation: between(-0.3, 0.3),
            shape: "dust",
            spin: side * between(0.2, 0.7),
            width,
            x: x + side * 5 * strength,
            y: y - height * 0.32,
          });
        }

        for (let i = 0; i < Math.round(force * 4); i += 1) {
          sprites.spawn({
            color,
            dx: side * between(16, 60) * strength,
            dy: -between(26, 62) * strength,
            gravity: 700 * strength,
            life: between(0.26, 0.42),
            shape: "dot",
            width: between(3, 6) * strength,
            x,
            y: y - 2,
          });
        }
      }
    },

    update: sprites.update,
  };
};
