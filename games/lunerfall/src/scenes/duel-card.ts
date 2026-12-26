import type Phaser from "phaser";
import type { Scene } from "phaser";

import { PIXEL_FONT } from "../config.ts";
import { VS_HEARTS, VS_WIN_SCORE } from "../sys/versus.ts";

const HEART_W = 5;

const HEART = [
  [0, 0, 2, 3],
  [3, 0, 2, 3],
  [2, 1, 1, 4],
  [1, 3, 3, 1],
] as const;

const STEP = 7;
const ROW = 12;
const WIN = 5;
const WIN_ROW = 21;
const LIFE = 0xff_4d_6d;
const WON = 0xff_d1_5c;
const EMPTY = 0x2a_33_40;
const INK = 0x05_07_0b;

export type DuelView = Readonly<{ name: string; hp: number; score: number; color: number }>;

/** One duelist's corner: name, hearts, rounds won. The right-hand one reads outward from its edge. */
export class DuelCard {
  readonly root: Phaser.GameObjects.Container;
  private readonly name: Phaser.GameObjects.Text;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly side: 1 | -1;
  private shown = "";

  constructor(scene: Scene, x: number, y: number, side: 1 | -1) {
    this.side = side;
    this.name = scene.add
      .text(0, 0, "", { fontFamily: PIXEL_FONT, fontSize: "8px", stroke: "#05070b" })
      .setStroke("#05070b", 2)
      .setOrigin(side > 0 ? 0 : 1, 0);
    this.g = scene.add.graphics();
    this.root = scene.add.container(x, y, [this.g, this.name]).setScrollFactor(0).setDepth(80);
  }

  show(view: DuelView | null) {
    const key = JSON.stringify(view);

    if (key === this.shown) {
      return;
    }

    this.shown = key;
    this.g.clear();
    this.name
      .setText(view ? view.name : "WAITING FOR A CHALLENGER")
      .setColor(view ? `#${view.color.toString(16).padStart(6, "0")}` : "#8b95a1");

    if (!view) {
      return;
    }

    for (let i = 0; i < VS_HEARTS; i += 1) {
      this.heart(this.at(i, STEP), i < view.hp ? LIFE : EMPTY);
    }

    for (let i = 0; i < VS_WIN_SCORE; i += 1) {
      const x = this.at(i, WIN + 2);
      this.g.fillStyle(INK, 1).fillRect(x - 1, WIN_ROW - 1, WIN + 1, WIN);
      this.g.fillStyle(i < view.score ? WON : EMPTY, 1).fillRect(x, WIN_ROW, WIN - 1, WIN - 2);
    }
  }

  private at(i: number, step: number) {
    return this.side > 0 ? 1 + i * step : -(i + 1) * step;
  }

  private heart(x: number, color: number) {
    this.g.fillStyle(INK, 1).fillRect(x - 1, ROW - 1, HEART_W + 2, HEART_W + 2);
    this.g.fillStyle(color, 1);

    for (const [dx, dy, w, h] of HEART) {
      this.g.fillRect(x + dx, ROW + dy, w, h);
    }
  }
}
