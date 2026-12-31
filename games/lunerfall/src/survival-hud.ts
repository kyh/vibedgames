import type Phaser from "phaser";

import { isCoarsePointer, sealPointerEvents } from "@repo/embed";

import { BASE_H, BASE_W, COLORS, PIXEL_FONT } from "./config.ts";
import { OMEN_KINDS } from "./data/omens.ts";
import type { Omen } from "./data/omens.ts";
import type { SpecialReadiness } from "./data/special-readiness.ts";
import { ensureDropArt } from "./render/drops.ts";
import { css } from "./render/terrain.ts";
import { gameInset, REDUCED_MOTION, touchHudBand } from "./sys/screen.ts";

export type OwnedRelic = Readonly<{ id: string; name: string; desc: string }>;

export type RelicOffer = Readonly<{
  name: string;
  desc: string;
  price: number;
  /** How far through kneeling for it, 0..1. */
  taking: number;
  /** Where its plate stands, in view px down. */
  row: number;
}>;

export type NightView = Readonly<{
  night: number;
  calm: boolean;
  /** Seconds left in the phase; endless while a boss holds the moon. */
  left: number;
  /** How far through the phase, 0..1. */
  done: number;
  omen: Omen;
  /** Who holds the moon that night; empty where nobody does. */
  boss: string;
}>;

export type SurvivalHudState = Readonly<{
  hearts: number;
  maxHearts: number;
  biomeName: string;
  night: NightView;
  gold: number;
  score: number;
  special: SpecialReadiness;
  /** The hero's full special cooldown, in seconds. */
  cooldown: number;
  boss: Readonly<{ name: string; hpFrac: number }> | null;
  /** The one thing worth doing tonight besides living. */
  trial: Readonly<{ name: string; frac: number | null; color: number }> | null;
  relics: readonly OwnedRelic[];
  offer: RelicOffer | null;
  /** What is on screen and matters more than the numbers over it: a corner thins while one is behind it. */
  behind: readonly HudShade[];
  /** A combo is counting under the purse. */
  combo: boolean;
}>;

/** A body's feet and its size, in view px. */
export type HudShade = Readonly<{ x: number; y: number; w: number; h: number }>;

/** Which corners the lens may show; a trailer shot picks its own. */
export type HudParts = Readonly<{ hearts: boolean; clock: boolean; purse: boolean }>;

export const ALL_PARTS: HudParts = { clock: true, hearts: true, purse: true };

const CSS = `
.lf-build {
  position: fixed;
  z-index: 15;
  box-sizing: border-box;
  width: max-content;
  max-width: var(--lf-build-width);
  color: #d8dee6;
  font-family: 'Luner Pixel', monospace;
  line-height: 1.4;
  overscroll-behavior: contain;
}
.lf-build[hidden] { display: none; }
.lf-build[open] {
  width: var(--lf-build-width);
  border: 1px solid #33445e;
  border-radius: 2px;
  background: #0b0e14f5;
}
.lf-build summary {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: .65em;
  color: #34e5c8;
  text-shadow: var(--lf-build-stroke);
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  list-style: none;
}
.lf-build[open] summary { padding: .3em .65em; text-shadow: none; }
.lf-build summary:hover { color: #f4f7fb; }
.lf-build summary::-webkit-details-marker { display: none; }
.lf-build summary::before { content: '+'; }
.lf-build[open] summary::before { content: '-'; }
.lf-build summary:focus-visible, .lf-build-list:focus-visible {
  outline: 2px solid #34e5c8;
  outline-offset: -2px;
}
.lf-build-list {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-color: #33445e #0b0e14;
  scrollbar-width: thin;
  padding: 0 .65em .5em;
  touch-action: pan-y;
}
.lf-build-list p { margin: .5em 0 0; }
.lf-build-list strong { display: block; color: #f4f7fb; font-weight: normal; }
.lf-build-list span { color: #a6b6c9; }
@media (orientation: portrait) and (pointer: coarse) {
  .lf-build { display: none; }
}
`;

const HEART_GAP = 10;
const SHADE_H = 44;
const HEARTS_ROW = 10;
const DUEL_ROWS = 2;
const METER_W = 46;
const CLOCK_W = 104;
const TRIAL_W = 84;
const BOSS_W = BASE_W < 400 ? 150 : 190;
const INK = 0x05_07_0b;
const EMPTY = 0x2a_33_40;
const PLATE_TALL = 56;
const CARD_TALL = 48;
const THUMB_CARD = BASE_W < 400 ? 180 : 220;
const THIN = 0.3;
const THIN_HEARTS = 0.55;
const THIN_IN = 18;
const THIN_OUT = 9;
const MOON = 0xe3_ea_f6;
const BLOOD = 0xe8_3f_a0;
const TEAL = "#34e5c8";
const BOSSY = 0xff_8f_c4;

const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));

  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const clockTitle = (night: NightView, biomeName: string) => {
  const { name } = OMEN_KINDS[night.omen];

  if (night.calm) {
    return `${night.boss || name || biomeName}  -  NIGHT ${night.night} IN`;
  }

  return name === "" ? `NIGHT ${night.night}` : `NIGHT ${night.night}  -  ${name}`;
};

const bar = (
  g: Phaser.GameObjects.Graphics,
  at: Readonly<{ x: number; y: number; w: number; h: number }>,
  frac: number,
  color: number,
) => {
  const { h, w, x, y } = at;
  g.fillStyle(INK, 0.85).fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle(EMPTY, 1).fillRect(x, y, w, h);
  g.fillStyle(color, 1).fillRect(x, y, Math.round(w * Math.min(1, Math.max(0, frac))), h);
};

interface Corner {
  box: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
}

/** Everything the run tells the player that is not in the world: life, the night, the purse. */
export class SurvivalHud {
  private readonly scene: Phaser.Scene;
  /** One screen-pinned root, so a zoomed lens can hold the whole HUD still. */
  readonly root: Phaser.GameObjects.Container;
  private readonly shade: Phaser.GameObjects.Graphics;
  private readonly left: Corner;
  private readonly middle: Corner;
  private readonly right: Corner;
  private readonly card: Phaser.GameObjects.Graphics;
  private readonly hearts: Phaser.GameObjects.Image[] = [];
  private readonly special: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private readonly time: Phaser.GameObjects.Text;
  private readonly trial: Phaser.GameObjects.Text;
  private readonly purse: Phaser.GameObjects.Text;
  private readonly score: Phaser.GameObjects.Text;
  private readonly shard: Phaser.GameObjects.Image;
  private readonly offerTitle: Phaser.GameObjects.Text;
  private readonly offerEffect: Phaser.GameObjects.Text;
  private readonly offerHint: Phaser.GameObjects.Text;
  private readonly build = document.createElement("details");
  private readonly summary = document.createElement("summary");
  private readonly list = document.createElement("div");
  private readonly style = document.createElement("style");
  private readonly releasePointer: () => void;
  private relicKey: string | null = null;
  private inset = { bottom: 0, left: 0, right: 0, top: 0 };
  private band = 0;
  private visible = true;
  private parts = ALL_PARTS;
  private shownHearts = -1;
  private shownGold = 0;
  private bossTrail = 1;
  private lastAt = 0;
  private refusedAt = -Infinity;

  constructor(scene: Phaser.Scene) {
    ensureDropArt(scene);
    this.scene = scene;
    this.card = scene.add.graphics();
    this.shade = scene.add.graphics();

    for (let i = 0; i < SHADE_H; i += 2) {
      this.shade.fillStyle(INK, 0.78 * (1 - i / SHADE_H) ** 1.1).fillRect(0, i, BASE_W, 2);
    }

    this.special = this.text(TEAL);
    this.title = this.text("#d8dee6").setOrigin(0.5, 0);
    this.time = this.text("#f4f7fb");
    this.trial = this.text("#d8dee6");
    this.purse = this.text("#f4f7fb").setOrigin(1, 0);
    this.score = this.text("#a6b6c9").setOrigin(1, 0);
    this.shard = scene.add.image(0, 0, "drop:shard").setOrigin(1, 0);
    this.offerTitle = this.text("#ffd15c").setOrigin(0.5, 0);
    this.offerEffect = this.text("#f4f7fb").setOrigin(0.5, 0);
    this.offerHint = this.text("#a6b6c9").setOrigin(0.5, 0);
    this.left = this.corner([this.special]);
    this.middle = this.corner([this.title, this.time, this.trial]);
    this.right = this.corner([this.purse, this.score, this.shard]);
    this.root = scene.add
      .container(0, 0, [
        this.shade,
        this.left.box,
        this.middle.box,
        this.right.box,
        this.card,
        this.offerTitle,
        this.offerEffect,
        this.offerHint,
      ])
      .setScrollFactor(0)
      .setDepth(80);
    this.build.className = "lf-build";
    this.build.hidden = true;
    this.build.setAttribute("aria-label", "Owned relics");
    this.list.className = "lf-build-list";
    this.list.tabIndex = 0;
    this.list.setAttribute("role", "region");
    this.list.setAttribute("aria-label", "Relic effects");
    this.summary.textContent = "RELICS";
    this.build.append(this.summary, this.list);
    this.style.textContent = CSS;
    document.head.append(this.style);
    document.body.append(this.build);
    this.releasePointer = sealPointerEvents(this.build, { keepClick: () => true });
    this.build.addEventListener("keydown", this.onKeyDown);
    scene.input.on("pointerdown", this.onWorldPointerDown);
    scene.scale.on("resize", this.layout);
    scene.events.once("shutdown", this.destroy);
    this.layout();
  }

  private corner(parts: Phaser.GameObjects.GameObject[]) {
    const g = this.scene.add.graphics();

    return { box: this.scene.add.container(0, 0, [g, ...parts]), g };
  }

  private wipe() {
    for (const g of [this.left.g, this.middle.g, this.right.g, this.card]) {
      g.clear();
    }
  }

  /** How far the purse's corner has thinned; the combo under it thins with it. */
  get purseAlpha() {
    return this.right.box.alpha;
  }

  private thin({ behind, combo }: SurvivalHudState, dt: number) {
    const { left, right, top } = this.inset;
    const half = BOSS_W / 2;

    const spans = [
      [this.left, 0, left + 13 + METER_W + 62, top + 32, THIN_HEARTS],
      [this.middle, BASE_W / 2 - half, BASE_W / 2 + half, top + 30, THIN],
      [this.right, BASE_W - 84 - right, BASE_W, top + this.band + (combo ? 54 : 32), THIN],
    ] as const;

    for (const [{ box }, from, to, foot, floor] of spans) {
      const hidden = behind.some(
        (b) => b.x + b.w / 2 > from && b.x - b.w / 2 < to && b.y > 0 && b.y - b.h < foot,
      );

      const want = hidden ? floor : 1;
      const rate = hidden ? THIN_IN : THIN_OUT;
      box.setAlpha(box.alpha + (want - box.alpha) * (1 - Math.exp(-rate * dt)));
    }
  }

  update(state: SurvivalHudState) {
    this.wipe();

    if (!this.visible) {
      return;
    }

    const { now } = this.scene.time;
    const dt = Math.min(0.1, Math.max(0, (now - this.lastAt) / 1000));
    this.lastAt = now;
    this.thin(state, dt);
    this.drawHearts(state.hearts, state.maxHearts);
    this.drawSpecial(state.special, state.cooldown, {
      rows: Math.max(1, Math.ceil(state.maxHearts / HEARTS_ROW)),
    });
    this.drawPurse(state, dt);

    if (state.boss) {
      this.drawBoss(state.boss, dt);
    } else {
      this.bossTrail = 1;
      this.drawClock(state.night, state.biomeName, state.trial);
    }

    if (state.boss || !state.trial) {
      this.trial.setVisible(false);
    } else if (state.night.calm) {
      this.drawTrial(state.trial, 36);
    }

    this.updateBuild(state.relics);
    this.build.hidden = !state.night.calm || state.relics.length === 0;

    if (this.build.hidden) {
      this.build.open = false;
    }

    this.drawOffer(state.offer, state.gold);
  }

  /** Versus keeps its own score line; only the special meter is shared. */
  updateSpecial(
    special: SpecialReadiness,
    { cooldown, right, visible }: Readonly<{ cooldown: number; right: boolean; visible: boolean }>,
  ) {
    this.wipe();
    this.setVisible(visible);

    for (const o of [
      this.title,
      this.time,
      this.trial,
      this.purse,
      this.score,
      this.shard,
      ...this.hearts,
    ]) {
      o.setVisible(false);
    }

    this.drawOffer(null, 0);
    this.build.hidden = true;

    if (visible) {
      this.drawSpecial(special, cooldown, { duel: true, right, rows: DUEL_ROWS });
    }
  }

  setVisible(visible: boolean, parts = ALL_PARTS) {
    this.visible = visible;
    this.parts = parts;
    this.root.setVisible(visible);

    if (!visible) {
      this.build.hidden = true;
      this.build.open = false;
    }
  }

  /** Asked for a special that is not ready: the meter says no. */
  refuse() {
    this.refusedAt = this.scene.time.now;
  }

  get inspecting() {
    return this.build.open && this.build.hidden === false;
  }

  /** Scene shutdown: the Phaser parts go with the display list, the DOM panel
   * and the scene-level listeners do not. */
  destroy = () => {
    this.scene.input.off("pointerdown", this.onWorldPointerDown);
    this.scene.scale.off("resize", this.layout);
    this.releasePointer();
    this.build.removeEventListener("keydown", this.onKeyDown);
    this.build.remove();
    this.style.remove();
  };

  private text(color: string) {
    return this.scene.add.text(0, 0, "", {
      color,
      fontFamily: PIXEL_FONT,
      fontSize: "8px",
      lineSpacing: 3,
      stroke: "#05070b",
      strokeThickness: 2,
    });
  }

  private drawHearts(hearts: number, max: number) {
    const h = Math.max(0, Math.floor(hearts));

    while (this.hearts.length < max) {
      const spr = this.scene.add.image(0, 0, "drop:heart");
      this.left.box.add(spr);
      this.hearts.push(spr);
    }

    const beat = h === 1 && !REDUCED_MOTION.matches ? Math.sin(this.scene.time.now / 95) : 0;

    for (const [i, spr] of this.hearts.entries()) {
      const x = 13 + this.inset.left + (i % HEARTS_ROW) * HEART_GAP;
      const y = 12 + this.inset.top + Math.floor(i / HEARTS_ROW) * HEART_GAP;
      spr.setVisible(this.parts.hearts && i < max).setPosition(x, y);

      if (i < h) {
        spr.clearTint().setAlpha(1);
      } else {
        spr.setTint(0x3a_45_5a).setAlpha(0.8);
      }

      if (i === 0 && h === 1) {
        spr.setScale(1 + Math.max(0, beat) * 0.25);
      }
    }

    if (this.shownHearts >= 0 && h !== this.shownHearts) {
      this.bump(Math.min(h, this.shownHearts), Math.max(h, this.shownHearts));
    }

    this.shownHearts = h;
  }

  private bump(from: number, to: number) {
    for (const spr of this.hearts.slice(from, to)) {
      this.scene.tweens.killTweensOf(spr);
      spr.setScale(REDUCED_MOTION.matches ? 1 : 1.9);
      this.scene.tweens.add({ duration: 320, ease: "Back.easeOut", scale: 1, targets: spr });
    }
  }

  private drawSpecial(
    special: SpecialReadiness,
    cooldown: number,
    {
      duel = false,
      right = false,
      rows,
    }: Readonly<{ rows: number; duel?: boolean; right?: boolean }>,
  ) {
    const x = right ? BASE_W - 9 - this.inset.right - METER_W : 9 + this.inset.left;
    const band = right ? touchHudBand(this.scene) : 0;
    const y = 12 + this.inset.top + band + rows * HEART_GAP + (duel ? 3 : 0);
    this.special.setVisible(this.parts.hearts);

    if (!this.parts.hearts) {
      return;
    }

    const since = (this.scene.time.now - this.refusedAt) / 1000;
    const no = since < 0.22;
    const jig = no && !REDUCED_MOTION.matches ? Math.round(Math.sin(since * 60) * 2) : 0;
    const cooling = special.kind === "cooldown";
    const frac = cooling ? 1 - Math.min(1, special.remaining / cooldown) : 1;
    const cold = no ? 0xff_4d_6d : 0x6b_7a_90;
    bar(this.left.g, { h: 3, w: METER_W, x: x + jig, y }, frac, cooling ? cold : COLORS.teal);
    this.special
      .setOrigin(right ? 1 : 0, 0)
      .setPosition(right ? x - 6 : x + METER_W + 6, y - 4)
      .setText(isCoarsePointer() ? "SPECIAL" : "K SPECIAL")
      .setColor(cooling ? "#6b7a90" : TEAL);
  }

  private drawPurse(state: SurvivalHudState, dt: number) {
    const on = this.parts.purse;
    this.purse.setVisible(on);
    this.shard.setVisible(on);
    this.score.setVisible(on);
    const short = state.gold - this.shownGold;
    const pace = Math.max(1, Math.abs(short) * 8 * dt);
    this.shownGold += Math.sign(short) * Math.min(Math.abs(short), pace);
    const right = BASE_W - 9 - this.inset.right;
    const top = 7 + this.inset.top + this.band;
    this.purse.setPosition(right, top).setText(`${Math.round(this.shownGold)}`);
    this.shard.setPosition(right - this.purse.width - 3, top);
    this.score.setPosition(right, top + 13).setText(`SCORE ${state.score.toLocaleString("en-US")}`);
  }

  private drawClock(night: NightView, biomeName: string, trial: SurvivalHudState["trial"]) {
    const on = this.parts.clock;
    this.title.setVisible(on);
    this.time.setVisible(on);

    if (!on) {
      return;
    }

    const x = Math.round(BASE_W / 2 - CLOCK_W / 2);
    const y = 23 + this.inset.top;
    const omen = OMEN_KINDS[night.omen];
    const plain = night.calm ? "#a6b6c9" : "#f4f7fb";
    const late = !night.calm && night.left <= 8;
    this.title
      .setPosition(BASE_W / 2, 6 + this.inset.top)
      .setText(clockTitle(night, biomeName))
      .setColor(
        night.boss === "" && omen.name === "" ? plain : css(omen.name === "" ? BOSSY : omen.color),
      );
    this.time.setText(clock(night.left)).setColor(late ? TEAL : "#d8dee6");

    if (trial && !night.calm) {
      this.time.setPosition(this.drawTrial(trial, 23) + 9, y - 5);

      return;
    }

    const { g } = this.middle;
    bar(g, { h: 2, w: CLOCK_W, x, y }, night.done, night.calm ? 0x5f_70_88 : COLORS.teal);
    const mx = x + Math.round(CLOCK_W * Math.min(1, night.done));
    g.fillStyle(INK, 1).fillCircle(mx, y + 1, 5);
    g.fillStyle(night.calm ? 0x8f_a2_bd : MOON, 1).fillCircle(mx, y + 1, 4);
    this.time.setPosition(x + CLOCK_W + 9, y - 5);
  }

  private drawTrial(trial: NonNullable<SurvivalHudState["trial"]>, row: number) {
    this.trial.setVisible(this.parts.clock).setText(trial.name).setColor(css(trial.color));
    const label = this.trial.width + 5;
    const long = trial.frac === null ? 0 : TRIAL_W;
    const x = Math.round((BASE_W - label - long) / 2);
    const y = row + this.inset.top;
    this.trial.setPosition(x, y - 5);

    if (this.parts.clock && trial.frac !== null) {
      bar(this.middle.g, { h: 3, w: TRIAL_W, x: x + label, y }, trial.frac, trial.color);
    }

    return x + label + long;
  }

  private drawBoss(boss: { name: string; hpFrac: number }, dt: number) {
    const on = this.parts.clock;
    this.title.setVisible(on);
    this.time.setVisible(false);
    this.bossTrail += (boss.hpFrac - this.bossTrail) * (1 - Math.exp(-3 * dt));

    if (!on) {
      return;
    }

    const x = Math.round(BASE_W / 2 - BOSS_W / 2);
    const y = 21 + this.inset.top;
    this.title
      .setPosition(BASE_W / 2, 6 + this.inset.top)
      .setText(boss.name)
      .setColor("#ff8fc4");
    const { g } = this.middle;
    bar(g, { h: 5, w: BOSS_W, x, y }, this.bossTrail, 0xf4_f7_fb);
    g.fillStyle(BLOOD, 1).fillRect(x, y, Math.round(BOSS_W * boss.hpFrac), 5);
    g.fillStyle(INK, 0.9).fillRect(x + BOSS_W / 2, y, 1, 5);
  }

  private drawOffer(offer: RelicOffer | null, gold: number) {
    for (const t of [this.offerTitle, this.offerEffect, this.offerHint]) {
      t.setVisible(offer !== null);
    }

    if (!offer) {
      return;
    }

    const width = Math.min(isCoarsePointer() ? THUMB_CARD : 260, BASE_W - 40);
    const x = Math.round(BASE_W / 2);
    const above = 52 + this.inset.top;
    const y = offer.row - PLATE_TALL < above + CARD_TALL ? offer.row + 12 : above;
    const short = offer.price - gold;
    this.offerTitle.setPosition(x, y).setText(offer.name.toUpperCase());
    this.offerEffect
      .setWordWrapWidth(width)
      .setAlign("center")
      .setPosition(x, y + 13)
      .setText(offer.desc);
    this.offerHint
      .setPosition(x, this.offerEffect.y + this.offerEffect.height + 1)
      .setText(
        short > 0
          ? `NEED ${short} MORE ${short === 1 ? "SHARD" : "SHARDS"}`
          : `${isCoarsePointer() ? "PULL DOWN" : "HOLD S"} TO TAKE  -  ${offer.price} ${offer.price === 1 ? "SHARD" : "SHARDS"}`,
      )
      .setColor(short > 0 ? "#ff8b8b" : TEAL);

    const wide =
      Math.max(this.offerTitle.width, this.offerEffect.width, this.offerHint.width) / 2 + 10;

    const tall = this.offerHint.y + 21 - y;
    this.card
      .fillStyle(INK, 0.72)
      .fillRect(x - wide, y - 4, wide * 2, tall)
      .fillRect(x - wide - 2, y - 2, 2, tall - 4)
      .fillRect(x + wide, y - 2, 2, tall - 4);

    if (short <= 0) {
      bar(
        this.card,
        { h: 2, w: 60, x: x - 30, y: this.offerHint.y + 13 },
        offer.taking,
        COLORS.teal,
      );
    }
  }

  private updateBuild(relics: readonly OwnedRelic[]) {
    const key = relics.map((relic) => relic.id).join(",");

    if (key === this.relicKey) {
      return;
    }

    this.relicKey = key;
    this.summary.textContent = `RELICS ${relics.length}`;

    const entries = relics.map((relic) => {
      const entry = document.createElement("p");
      const name = document.createElement("strong");
      const effect = document.createElement("span");
      name.textContent = relic.name;
      effect.textContent = relic.desc;
      entry.append(name, effect);

      return entry;
    });

    this.list.replaceChildren(...entries);
  }

  private readonly layout = () => {
    const ins = gameInset(this.scene);
    this.inset = ins;
    this.band = touchHudBand(this.scene);
    const rect = this.scene.game.canvas.getBoundingClientRect();
    const scale = rect.width / BASE_W;
    this.build.style.left = `${rect.left + (8 + ins.left) * scale}px`;
    this.build.style.top = `${rect.top + (30 + ins.top) * (rect.height / BASE_H)}px`;
    this.build.style.setProperty(
      "--lf-build-width",
      `${(BASE_W - 16 - ins.left - ins.right) * 0.46 * scale}px`,
    );
    this.build.style.fontSize = `${Math.max(12, 8 * scale)}px`;
    const stroke = Math.max(1, Math.round(scale));
    this.build.style.setProperty(
      "--lf-build-stroke",
      [-stroke, 0, stroke]
        .flatMap((dx) => [-stroke, 0, stroke].map((dy) => `${dx}px ${dy}px #05070b`))
        .join(","),
    );
    this.summary.style.minHeight = `${Math.max(44, 20 * scale)}px`;
    this.list.style.maxHeight = `${Math.min(150, 102 * scale)}px`;
  };

  private readonly onWorldPointerDown = () => {
    this.build.open = false;
    const focused = document.activeElement;

    if (focused instanceof HTMLElement && this.build.contains(focused)) {
      focused.blur();
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" && (this.build.open || event.key === "Enter" || event.key === " ")) {
      event.stopPropagation();
    }
  };
}
