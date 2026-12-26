import type Phaser from "phaser";
import { TintModes } from "phaser";

const SIDES = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

const GAP = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

const DARK = 0x07_09_0f;

/** A one-pixel edge of light round a dark sprite, so it never sinks into a dark night. */
export class Rim {
  private readonly of: Phaser.GameObjects.Sprite;
  private readonly sides: Phaser.GameObjects.Image[];

  private readonly gap: Phaser.GameObjects.Image[];

  /** `apart`: a dark line outside the light one, so it stands clear of a crowd. */
  constructor(of: Phaser.GameObjects.Sprite, apart = false) {
    this.of = of;
    this.gap = (apart ? GAP : []).map(() =>
      of.scene.add.image(of.x, of.y, of.texture).setTintMode(TintModes.FILL),
    );
    this.sides = SIDES.map(() =>
      of.scene.add.image(of.x, of.y, of.texture).setTintMode(TintModes.FILL),
    );
  }

  /** After the sprite has been posed for this frame. */
  update(color: number, alpha: number) {
    for (const [i, side] of this.gap.entries()) {
      this.place(side, GAP[i] ?? GAP[0], 0.004, DARK, alpha * 0.8);
    }

    for (const [i, side] of this.sides.entries()) {
      this.place(side, SIDES[i] ?? SIDES[0], 0.002, color, alpha);
    }
  }

  private place(
    side: Phaser.GameObjects.Image,
    [dx, dy]: readonly [number, number],
    under: number,
    color: number,
    alpha: number,
  ) {
    const { of } = this;
    const shown = of.visible && alpha > 0;
    side.setVisible(shown);

    if (shown) {
      side
        .setDepth(of.depth - under)
        .setTexture(of.texture.key, of.frame.name)
        .setOrigin(of.originX, of.originY)
        .setFlipX(of.flipX)
        .setScale(of.scaleX, of.scaleY)
        .setRotation(of.rotation)
        .setPosition(of.x + dx, of.y + dy)
        .setTint(color)
        .setAlpha(alpha * of.alpha);
    }
  }

  destroy() {
    for (const side of [...this.gap, ...this.sides]) {
      side.destroy();
    }
  }
}
