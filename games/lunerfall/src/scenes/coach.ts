import type Phaser from "phaser";
import type { Scene } from "phaser";

import { BASE_H, BASE_W, PIXEL_FONT } from "../config.ts";
import type { PlayerBody } from "../entities/player-body.ts";

const KEY = "lunerfall:taught";
const ROW = BASE_H - 21;
const GAP = 13;
const PAD = 4;
const THUMB = 160;
const LINGER = 0.7;
const MOVED = 0.35;

interface Lesson {
  keys: string;
  touch: string;
  does: string;
  learnt: (body: PlayerBody) => boolean;
}

const LESSONS: readonly Lesson[] = [
  { does: "MOVE", keys: "A D", learnt: (b) => Math.abs(b.vx) > 30, touch: "STICK" },
  { does: "JUMP", keys: "SPACE", learnt: (b) => !b.grounded && b.vy < -60, touch: "JUMP" },
  { does: "STRIKE", keys: "J", learnt: (b) => b.attackStep > 0, touch: "ATK" },
  { does: "DASH", keys: "SHIFT", learnt: (b) => b.dashing, touch: "DASH" },
  { does: "DIVE IN AIR", keys: "S+J", learnt: (b) => b.diving, touch: "DOWN+ATK" },
];

interface Card {
  lesson: Lesson;
  cap: Phaser.GameObjects.Rectangle;
  key: Phaser.GameObjects.Text;
  does: Phaser.GameObjects.Text;
  width: number;
  held: number;
  done: number | null;
}

const known = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

const remember = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    console.info("Lunerfall cannot store that the controls are learnt");
  }
};

/** The first night's row of moves: each goes once it has been made, and never comes back. */
export class Coach {
  private cards: Card[] = [];
  private readonly touch: boolean;

  constructor(scene: Scene, touch: boolean) {
    this.touch = touch;

    if (known()) {
      return;
    }

    this.cards = LESSONS.map((lesson) => {
      const style = { fontFamily: PIXEL_FONT, fontSize: "8px" };

      const key = scene.add.text(0, ROW, touch ? lesson.touch : lesson.keys, {
        ...style,
        color: "#0a0c11",
      });

      const does = scene.add.text(0, ROW, lesson.does, {
        ...style,
        color: "#f4f7fb",
        stroke: "#05070b",
        strokeThickness: 2,
      });

      const cap = scene.add
        .rectangle(0, ROW - 2, Math.ceil(key.width) + PAD * 2, 14, 0xd8_de_e6)
        .setStrokeStyle(1, 0x05_07_0b);

      for (const part of [cap, key, does]) {
        part
          .setOrigin(0)
          .setScrollFactor(0)
          .setDepth(part === cap ? 82 : 83)
          .setVisible(false);
      }

      return { cap, does, done: null, held: 0, key, lesson, width: cap.width + PAD + does.width };
    });
  }

  update(dt: number, body: PlayerBody, shown: boolean) {
    if (this.cards.length === 0) {
      return;
    }

    for (const card of this.cards) {
      if (card.done !== null) {
        card.done += dt;
      } else if (shown && card.lesson.learnt(body)) {
        card.held += dt;
        const enough = card.lesson.does === "MOVE" ? MOVED : 0;
        card.done = card.held > enough ? 0 : null;
      }
    }

    this.lay(shown);
    this.cards = this.cards.filter((card) => {
      if (card.done === null || card.done < LINGER) {
        return true;
      }

      card.cap.destroy();
      card.key.destroy();
      card.does.destroy();

      return false;
    });

    if (this.cards.length === 0) {
      remember();
    }
  }

  private lay(shown: boolean) {
    const total = this.cards.reduce((sum, card) => sum + card.width + GAP, -GAP);
    const middle = Math.round((BASE_W - total) / 2);
    let x = this.touch ? Math.max(8, Math.min(middle, BASE_W - THUMB - total)) : middle;

    for (const { cap, does, done, key, width } of this.cards) {
      const alpha = done === null ? 1 : 1 - done / LINGER;
      cap
        .setX(x)
        .setFillStyle(done === null ? 0xd8_de_e6 : 0x34_e5_c8)
        .setAlpha(alpha)
        .setVisible(shown);
      key
        .setX(x + PAD)
        .setAlpha(alpha)
        .setVisible(shown);
      does
        .setX(x + cap.width + PAD)
        .setAlpha(alpha)
        .setVisible(shown);
      x += width + GAP;
    }
  }
}
