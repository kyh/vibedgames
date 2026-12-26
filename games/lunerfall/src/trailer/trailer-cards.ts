import type Phaser from "phaser";

import { BASE_H, BASE_W, PIXEL_FONT } from "../config.ts";

const DEPTH = 120;
const BEHIND_CAST = 5;
const FADE = 130;
const CAPTION_Y = BASE_H * 0.86;
const LOGO_Y = BASE_H * 0.2;
const LOGO_PX = 48;
const LOGO_DROP = 130;
const LOGO_STAGGER = 45;
const LOGO_FALL = 70;
const LINK_Y = BASE_H * 0.425;
const LINK = "PLAY IN YOUR BROWSER\nLUNERFALL.VIBEDGAMES.COM";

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

const line = (scene: Phaser.Scene) =>
  scene.add
    .text(BASE_W / 2, CAPTION_Y, "", {
      align: "center",
      color: "#f4f7fb",
      fontFamily: PIXEL_FONT,
      fontSize: "16px",
      stroke: "#05070b",
      strokeThickness: 5,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(DEPTH)
    .setVisible(false);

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

/** Words over a shot, from one moment of it to another. */
export interface Caption {
  from: number;
  to: number;
  text: string;
}

/** The film's own lettering: a line under a shot, and the name of the game. */
export class TrailerCards {
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private readonly caption: Phaser.GameObjects.Text;
  private readonly link: Phaser.GameObjects.Text;
  private readonly logo: Phaser.GameObjects.Container;
  private readonly letters: Phaser.GameObjects.Container[];

  constructor(scene: Phaser.Scene) {
    this.cam = scene.cameras.main;
    this.caption = line(scene);
    this.link = line(scene).setText(LINK).setDepth(BEHIND_CAST);
    this.letters = spell(scene, "LUNERFALL");
    this.logo = scene.add
      .container(BASE_W / 2, LOGO_Y, this.letters)
      .setDepth(BEHIND_CAST)
      .setVisible(false);
    this.logo.setScrollFactor(0, 0, true);
  }

  private hold(o: Phaser.GameObjects.Container | Phaser.GameObjects.Text, y: number, size: number) {
    const { zoom } = this.cam;
    o.setY((y - BASE_H / 2) / zoom + BASE_H / 2).setScale(size / zoom);
  }

  hide() {
    this.caption.setVisible(false);
    this.link.setVisible(false);
    this.logo.setVisible(false);
  }

  /** Show whatever `t` ms into the shot calls for. */
  update(
    t: number,
    {
      captions = [],
      linkAt = Number.POSITIVE_INFINITY,
      logoAt = Number.POSITIVE_INFINITY,
    }: CardPlan,
  ) {
    const said = captions.find((c) => t >= c.from && t < c.to);
    this.caption.setVisible(said !== undefined);

    if (said) {
      const ink = Math.min(1, (t - said.from) / FADE, (said.to - t) / FADE);
      this.caption.setText(said.text).setAlpha(Math.max(0, ink));
      this.hold(this.caption, CAPTION_Y, 1);
    }

    this.link.setVisible(t >= linkAt).setAlpha(Math.min(1, Math.max(0, (t - linkAt) / FADE)));
    this.hold(this.link, LINK_Y, 1);

    const first = logoAt - LOGO_STAGGER * (this.letters.length - 1) - LOGO_DROP;
    this.logo.setVisible(t >= first);
    this.hold(this.logo, LOGO_Y, 1);

    for (const [i, letter] of this.letters.entries()) {
      const k = Math.min(1, Math.max(0, (t - first - i * LOGO_STAGGER) / LOGO_DROP));
      letter.setVisible(k > 0).setY(Math.round(-LOGO_FALL * (1 - k * k)));
    }
  }
}

export interface CardPlan {
  captions?: readonly Caption[];
  /** When the address to play at comes up. */
  linkAt?: number;
  /** When the last letter of the name lands. */
  logoAt?: number;
}
