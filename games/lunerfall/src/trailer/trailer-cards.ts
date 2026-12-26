import type Phaser from "phaser";

import { BASE_H, BASE_W, PIXEL_FONT } from "../config.ts";

const BEHIND_CAST = 5;
const FADE = 130;
const LOGO_Y = BASE_H * 0.2;
const LOGO_PX = 48;
const LOGO_DROP = 130;
const LOGO_STAGGER = 45;
const LOGO_FALL = 70;
const LINK_Y = BASE_H * 0.425;
const LINK = "LUNERFALL.VIBEDGAMES.COM";

const LAYERS = [
  { color: "#070b13", dx: 0, dy: -4 },
  { color: "#070b13", dx: 4, dy: -3 },
  { color: "#070b13", dx: -4, dy: -3 },
  { color: "#070b13", dx: 4, dy: 4 },
  { color: "#070b13", dx: -4, dy: 4 },
  { color: "#070b13", dx: 0, dy: 9 },
  { color: "#070b13", dx: 3, dy: 8 },
  { color: "#070b13", dx: -3, dy: 8 },
  { color: "#5a6478", dx: 0, dy: 5 },
  { color: "#b9c6dd", dx: 0, dy: 3 },
  { color: "#f4f7fb", dx: 0, dy: 0 },
] as const;

const spell = (scene: Phaser.Scene, word: string) => {
  const style = { fontFamily: PIXEL_FONT, fontSize: `${LOGO_PX}px` };
  const probe = scene.add.text(0, 0, word, style);
  const wide = probe.width;

  const starts = Array.from(word, (_, i) => probe.setText(word.slice(0, i)).width);
  probe.destroy();

  return Array.from(word, (letter, i) =>
    scene.add.container(
      Math.round((starts[i] ?? 0) - wide / 2),
      0,
      LAYERS.map(({ color, dx, dy }) =>
        scene.add.text(dx, dy, letter, { ...style, color }).setOrigin(0, 0.5),
      ),
    ),
  );
};

/** The film's only lettering: the name of the game, and where to play it. */
export class TrailerCards {
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private readonly link: Phaser.GameObjects.Text;
  private readonly logo: Phaser.GameObjects.Container;
  private readonly letters: Phaser.GameObjects.Container[];

  constructor(scene: Phaser.Scene) {
    this.cam = scene.cameras.main;
    this.link = scene.add
      .text(BASE_W / 2, LINK_Y, LINK, {
        color: "#f4f7fb",
        fontFamily: PIXEL_FONT,
        fontSize: "16px",
        stroke: "#05070b",
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(BEHIND_CAST)
      .setVisible(false);
    this.letters = spell(scene, "LUNERFALL");
    this.logo = scene.add
      .container(BASE_W / 2, LOGO_Y, this.letters)
      .setDepth(BEHIND_CAST)
      .setVisible(false);
    this.logo.setScrollFactor(0, 0, true);
  }

  private hold(o: Phaser.GameObjects.Container | Phaser.GameObjects.Text, y: number) {
    const { zoom } = this.cam;
    o.setY((y - BASE_H / 2) / zoom + BASE_H / 2).setScale(1 / zoom);
  }

  hide() {
    this.link.setVisible(false);
    this.logo.setVisible(false);
  }

  /** Show whatever `t` ms into the shot calls for. */
  update(
    t: number,
    { linkAt = Number.POSITIVE_INFINITY, logoAt = Number.POSITIVE_INFINITY }: CardPlan,
  ) {
    this.link.setVisible(t >= linkAt).setAlpha(Math.min(1, Math.max(0, (t - linkAt) / FADE)));
    this.hold(this.link, LINK_Y);

    const first = logoAt - LOGO_STAGGER * (this.letters.length - 1) - LOGO_DROP;
    this.logo.setVisible(t >= first);
    this.hold(this.logo, LOGO_Y);

    for (const [i, letter] of this.letters.entries()) {
      const k = Math.min(1, Math.max(0, (t - first - i * LOGO_STAGGER) / LOGO_DROP));
      letter.setVisible(k > 0).setY(Math.round(-LOGO_FALL * (1 - k * k)));
    }
  }
}

export interface CardPlan {
  /** When the address to play at comes up. */
  linkAt?: number;
  /** When the last letter of the name lands. */
  logoAt?: number;
}
