import type Phaser from "phaser";
import type { Scene } from "phaser";

import { PIXEL_FONT } from "../config.ts";
import type { Spot } from "../sys/world.ts";

/** Says over the other player that nobody is at their controls just now. */
export class AwayTag {
  private readonly text: Phaser.GameObjects.Text;

  constructor(scene: Scene) {
    this.text = scene.add
      .text(0, 0, "IN THE MENU", {
        color: "#ffc857",
        fontFamily: PIXEL_FONT,
        fontSize: "8px",
        stroke: "#05070b",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(67)
      .setVisible(false);
  }

  /** Over this spot, or gone when there is none. */
  update(at: Spot | null) {
    this.text.setVisible(at !== null);

    if (at) {
      this.text.setPosition(Math.round(at.x), Math.round(at.y) - 30);
    }
  }
}
