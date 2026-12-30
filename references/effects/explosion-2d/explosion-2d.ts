import type Phaser from "phaser";
import { between, createSprites } from "../sprites.ts";

export interface Explosion2dOptions {
  /** The fire once it has cooled a little. Default orange. */
  color?: number;
  depth?: number;
  /** 0 to 1: how strong the white flash is. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** How many can show at once before the oldest is cut short. Default 6. */
  most?: number;
  /** The hot middle. Default pale yellow. */
  hot?: number;
  /** What it leaves. Default warm grey. */
  smoke?: number;
}

/** Flash, fireball, sparks, then smoke that climbs: each starts as the one before it dies. */
export const createExplosion2d = (scene: Phaser.Scene, options: Explosion2dOptions = {}) => {
  const {
    color = 0xff_6a_1f,
    depth = 50,
    flash = 1,
    hot = 0xff_e2_7a,
    most = 6,
    smoke = 0x4a_42_40,
  } = options;

  const sprites = createSprites(scene, most * 44, depth);

  return {
    destroy: sprites.destroy,

    /** For `camera.ignore`, when the game has a second camera for its HUD. */
    objects: sprites.objects,

    /** `radius` is how far it hurts, in pixels: the fireball fills it. */
    play: (x: number, y: number, radius: number) => {
      sprites.spawn({
        add: true,
        alpha: 0.55,
        color,
        end: 1.15,
        life: 0.5,
        shape: "glow",
        width: radius * 4,
        x,
        y,
      });

      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2 + between(-0.3, 0.3);
        const wide = i % 2 === 0 ? 0.2 : 0.6;
        const width = radius * (i % 2 === 0 ? between(0.85, 1.15) : between(0.4, 0.7));
        sprites.spawn({
          alpha: 0.9,
          color: smoke,
          dx: Math.cos(angle) * radius * wide,
          dy: Math.sin(angle) * radius * wide * 0.7 - radius * between(0.3, 0.6),
          end: 1.5,
          life: between(0.7, 1.15),
          rotation: angle,
          shape: "puff",
          shrink: true,
          spin: between(-0.8, 0.8),
          to: 0x8a_80_7c,
          wait: 0.08,
          width,
          x: x + Math.cos(angle) * radius * 0.2,
          y: y + Math.sin(angle) * radius * 0.2,
        });
      }

      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2 + between(-0.25, 0.25);
        const far = radius * between(0.2, 0.5);
        const soot = i % 3 === 0;
        sprites.spawn({
          color: soot ? color : hot,
          dx: Math.cos(angle) * far,
          dy: Math.sin(angle) * far - radius * 0.1,
          end: between(1.15, 1.4),
          life: soot ? between(0.42, 0.6) : between(0.3, 0.46),
          rotation: angle,
          shape: "puff",
          shrink: true,
          spin: between(-2, 2),
          to: soot ? 0x6e_1c_0c : color,
          width: radius * between(0.7, 1.05),
          x: x + Math.cos(angle) * radius * 0.28,
          y: y + Math.sin(angle) * radius * 0.28,
        });
      }

      for (let i = 0; i < 14; i += 1) {
        const angle = between(0, Math.PI * 2);
        const far = radius * between(0.9, 1.7);
        sprites.spawn({
          color: hot,
          dx: Math.cos(angle) * far,
          dy: Math.sin(angle) * far,
          end: 0.25,
          height: radius * 0.07,
          life: between(0.22, 0.45),
          rotation: angle,
          shape: "shard",
          to: color,
          width: radius * between(0.3, 0.6),
          x,
          y,
        });
      }

      for (let i = 0; i < 8; i += 1) {
        sprites.spawn({
          color: hot,
          dx: between(-1.3, 1.3) * radius,
          dy: -radius * between(0.9, 2),
          gravity: radius * 11,
          life: between(0.5, 0.85),
          shape: "dot",
          to: color,
          width: radius * between(0.05, 0.1),
          x,
          y,
        });
      }

      if (flash > 0) {
        sprites.spawn({
          alpha: flash,
          end: 0.6,
          life: 0.1,
          rotation: between(0, 3),
          shape: "star",
          width: radius * 2.3,
          x,
          y,
        });
        sprites.spawn({ alpha: flash, end: 1.3, life: 0.12, shape: "dot", width: radius, x, y });
      }
    },

    update: sprites.update,
  };
};
