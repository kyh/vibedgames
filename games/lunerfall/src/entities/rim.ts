import type Phaser from "phaser";
import { TintModes } from "phaser";

const SIDES = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/** A one-pixel edge of light round a dark sprite, so it never sinks into a dark night. */
export class Rim {
  private readonly of: Phaser.GameObjects.Sprite;
  private readonly sides: Phaser.GameObjects.Image[];

  constructor(of: Phaser.GameObjects.Sprite) {
    this.of = of;
    this.sides = SIDES.map(() =>
      of.scene.add
        .image(of.x, of.y, of.texture)
        .setDepth(of.depth - 0.1)
        .setTintMode(TintModes.FILL),
    );
  }

  /** After the sprite has been posed for this frame. */
  update(color: number, alpha: number) {
    const { of } = this;
    const shown = of.visible && alpha > 0;

    for (const [i, side] of this.sides.entries()) {
      const [dx, dy] = SIDES[i] ?? SIDES[0];
      side.setVisible(shown);

      if (shown) {
        side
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
  }

  destroy() {
    for (const side of this.sides) {
      side.destroy();
    }
  }
}
