import type Phaser from "phaser";
import { BlendModes } from "phaser";

import { BASE_H, BASE_W } from "../config.ts";
import { mix } from "../data/biomes.ts";
import type { BiomePalette } from "../data/biomes.ts";
import type { Omen } from "../data/omens.ts";
import { ensureGlow, ensureParticleTextures } from "../sys/fx.ts";
import { REDUCED_MOTION } from "../sys/screen.ts";
import { paintSkyline } from "./landmarks.ts";
import { canvasTexture, css, hash } from "./terrain.ts";

const SKY = "lf-sky";
const MOON = "lf-moon";
const RIDGE = "lf-ridge";
const DARK = 0x10_15_28;
const NIGHT_MIX = 0.32;
const HAZE_DEPTH = -1.5;
const HAZE = { day: 0.14, night: 0.36 };
const STEPS = 24;
const MOON_R = 27;
const STARS = 90;
const STARS_TOP = 34;
const MOON_TOP = 40;
const MOON_SET = BASE_H * 0.79;
const RIDGE_W = 1024;
const RIDGE_H = 190;
const RIDGES = [0, 1] as const;
const GHOST = 0.15;
const HALOS = [5.4, 2.7] as const;
const MOONLIGHT = 0xc6_cf_e0;

export interface SkyState {
  /** 0 in a calm, 1 at the height of a night. */
  dark: number;
  /** How far the moon has fallen, 0..1. */
  fallen: number;
  /** A boss holds the moon up, red, until it is slain. */
  blood: boolean;
}

const paintMoon = (scene: Phaser.Scene) => {
  if (scene.textures.exists(MOON)) {
    return;
  }

  const size = MOON_R * 2 + 2;
  const texture = canvasTexture(scene, MOON, size, size);
  const ctx = texture.context;

  const craters = [
    [-9, -8, 6],
    [8, -2, 8],
    [-4, 10, 5],
    [13, 13, 4],
    [-16, 3, 3],
    [3, -17, 4],
  ] as const;

  for (let y = -MOON_R; y <= MOON_R; y += 1) {
    for (let x = -MOON_R; x <= MOON_R; x += 1) {
      const d = Math.hypot(x, y);

      if (d > MOON_R) {
        continue;
      }

      const lit = (x * -0.5 + y * -0.6) / MOON_R;
      const dither = (x + y) % 2 === 0 ? 0.07 : 0;
      const hollow = craters.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r);
      const level = lit + dither - (hollow ? 0.32 : 0) - (d > MOON_R - 2 ? 0.1 : 0);
      let tone = 0xb9_c6_dd;

      if (level > 0.18) {
        tone = 0xff_ff_ff;
      } else if (level > -0.18) {
        tone = 0xe3_ea_f6;
      }

      ctx.fillStyle = css(tone);
      ctx.fillRect(x + MOON_R + 1, y + MOON_R + 1, 1, 1);
    }
  }

  texture.refresh();
};

const torii = (ctx: CanvasRenderingContext2D, x: number, base: number, s: number) => {
  ctx.fillRect(x - 22 * s, base - 62 * s, 5 * s, 62 * s);
  ctx.fillRect(x + 17 * s, base - 62 * s, 5 * s, 62 * s);
  ctx.fillRect(x - 28 * s, base - 50 * s, 56 * s, 4 * s);
  ctx.fillRect(x - 36 * s, base - 66 * s, 72 * s, 6 * s);
  ctx.fillRect(x - 40 * s, base - 69 * s, 10 * s, 5 * s);
  ctx.fillRect(x + 30 * s, base - 69 * s, 10 * s, 5 * s);
};

const ridgeKey = (name: string, layer: number) => `${RIDGE}-${name}-${layer}`;

const paintForest = (ctx: CanvasRenderingContext2D, layer: number) => {
  for (let x = 0; x < RIDGE_W; x += 2) {
    const a = (x / RIDGE_W) * Math.PI * 2;

    const wave =
      Math.abs(Math.sin(a * 2 + layer * 1.3)) * (layer === 0 ? 78 : 34) +
      Math.abs(Math.sin(a * 5 + layer * 2.1)) * (layer === 0 ? 34 : 22) +
      Math.abs(Math.sin(a * 13)) * 9 +
      hash(Math.floor(x / 4) + layer * 77) * 5;

    const h = Math.floor((26 + wave) / 2) * 2;
    ctx.fillRect(x, RIDGE_H - h, 2, h);
  }

  if (layer === 1) {
    torii(ctx, 170, RIDGE_H - 28, 1.5);
    torii(ctx, 560, RIDGE_H - 36, 1);
    torii(ctx, 800, RIDGE_H - 24, 1.9);
  }
};

const paintRidge = (scene: Phaser.Scene, name: string, layer: number) => {
  if (scene.textures.exists(ridgeKey(name, layer))) {
    return;
  }

  const texture = canvasTexture(scene, ridgeKey(name, layer), RIDGE_W, RIDGE_H);
  texture.context.fillStyle = "#fff";

  if (!paintSkyline(texture.context, name, layer, RIDGE_W, RIDGE_H)) {
    paintForest(texture.context, layer);
  }

  texture.refresh();
};

/**
 * The far skyline of a biome, one ridge a slice.
 * @yields {void} after each ridge.
 */
export const skylineWork = function* skylineWork(scene: Phaser.Scene, pal: BiomePalette) {
  for (const layer of RIDGES) {
    paintRidge(scene, pal.name, layer);
    yield;
  }
};

/** Where a shot hangs the moon, in screen px, and how large. */
export interface HungMoon {
  x: number;
  y: number;
  size: number;
}

interface Streak {
  spr: Phaser.GameObjects.Image;
  t: number;
  x: number;
  y: number;
}

const STREAKS = 5;
const STREAK_LIFE = 0.7;

/** Sky, stars, ridge line and the moon that is the night's clock. */
export class NightSky {
  private readonly image: Phaser.GameObjects.Image;
  private readonly moon: Phaser.GameObjects.Image;
  private readonly ghost: Phaser.GameObjects.Image;
  private readonly halos: Phaser.GameObjects.Image[];
  private readonly ridges: Phaser.GameObjects.TileSprite[] = [];
  private readonly texture: Phaser.Textures.CanvasTexture;
  private pal: BiomePalette | null = null;
  private painted = "";
  private omen: Omen = "none";
  private readonly streaks: Streak[] = [];
  private readonly sheet: Phaser.GameObjects.Rectangle;
  private flashT = 0;
  private flashIn = 2;
  private last = 0;
  /** A shot's own moon, in place of the night's. */
  hung: HungMoon | null = null;
  private readonly haze: Phaser.GameObjects.Image;
  readonly pinned: Phaser.GameObjects.Image[];

  constructor(scene: Phaser.Scene) {
    ensureGlow(scene);
    ensureParticleTextures(scene);
    paintMoon(scene);
    this.texture = canvasTexture(scene, SKY, Math.ceil(BASE_W / 2), Math.ceil(BASE_H / 2));
    this.image = scene.add
      .image(0, 0, SKY)
      .setOrigin(0)
      .setDisplaySize(BASE_W, BASE_H)
      .setScrollFactor(0)
      .setDepth(-60);

    this.halos = HALOS.map((scale, i) =>
      scene.add
        .image(0, 0, "fx-glow")
        .setScale(scale)
        .setAlpha(i === 0 ? 0.3 : 0.55)
        .setBlendMode(BlendModes.ADD)
        .setScrollFactor(0)
        .setDepth(-58),
    );
    this.sheet = scene.add
      .rectangle(0, 0, BASE_W, BASE_H, 0xb9_a8_ff)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-56)
      .setAlpha(0);

    for (let i = 0; i < STREAKS; i += 1) {
      this.streaks.push({
        spr: scene.add
          .image(0, 0, "fx-px")
          .setOrigin(0, 0.5)
          .setScale(17, 0.75)
          .setRotation(-Math.atan2(74, 150))
          .setBlendMode(BlendModes.ADD)
          .setScrollFactor(0)
          .setDepth(-56)
          .setVisible(false),
        t: STREAK_LIFE + 1,
        x: 0,
        y: 0,
      });
    }

    this.moon = scene.add.image(0, 0, MOON).setScrollFactor(0).setDepth(-57);
    this.ghost = scene.add.image(0, 0, MOON).setScrollFactor(0).setDepth(-11);
    this.haze = scene.add
      .image(0, 0, "__WHITE")
      .setOrigin(0)
      .setDisplaySize(BASE_W, BASE_H)
      .setScrollFactor(0)
      .setDepth(HAZE_DEPTH);
    this.pinned = [this.image, this.haze];

    for (const layer of RIDGES) {
      this.ridges.push(
        scene.add
          .tileSprite(0, 0, BASE_W, RIDGE_H, "__WHITE")
          .setOrigin(0, 1)
          .setScrollFactor(0)
          .setDepth(-54 + layer),
      );
    }
  }

  setOmen(omen: Omen) {
    this.omen = omen;
  }

  private stir() {
    const now = this.image.scene.time.now / 1000;
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    this.flashT = Math.max(0, this.flashT - dt);

    if (this.omen === "storm" && !REDUCED_MOTION.matches) {
      this.flashIn -= dt;

      if (this.flashIn <= 0) {
        this.flashIn = 1.6 + Math.random() * 3.4;
        this.flashT = 0.34;
      }
    }

    const strobe = this.flashT > 0.24 || (this.flashT > 0 && this.flashT < 0.17);
    this.sheet.setAlpha(strobe ? this.flashT * 0.9 : 0);

    for (const s of this.streaks) {
      s.t += dt;

      if (s.t > STREAK_LIFE) {
        s.spr.setVisible(false);

        if (this.omen === "shower" && Math.random() < dt * 1.6) {
          s.t = 0;
          s.x = Math.random() * BASE_W * 1.1 + 40;
          s.y = Math.random() * BASE_H * 0.36;
        }

        continue;
      }

      const k = s.t / STREAK_LIFE;
      s.spr
        .setVisible(true)
        .setPosition(s.x - k * 150, s.y + k * 74)
        .setAlpha(Math.sin(k * Math.PI) * 0.9);
    }
  }

  setPalette(pal: BiomePalette) {
    this.pal = pal;

    for (const [i, ridge] of this.ridges.entries()) {
      paintRidge(this.image.scene, pal.name, i);
      ridge.setTexture(ridgeKey(pal.name, i));
    }
  }

  /** `climb`: how far the camera has risen off the ground, in px. */
  update(state: SkyState, scrollX: number, climb: number) {
    const { pal } = this;

    if (!pal) {
      return;
    }

    this.stir();
    const dark = Math.round(state.dark * STEPS) / STEPS;
    this.paint(pal, dark, state.blood);
    this.haze
      .setTint(state.blood ? mix(pal.horizon, 0xc0_4a_78, 0.4) : pal.horizon)
      .setAlpha(HAZE.day + (HAZE.night - HAZE.day) * dark);
    const { size, x, y } = this.hang(state.fallen);
    const tone = state.blood ? 0xe8_54_80 : mix(0xff_ff_ff, MOONLIGHT, dark);
    this.moon
      .setPosition(x, y)
      .setScale(size)
      .setTint(tone)
      .setAlpha(0.42 + 0.58 * dark);
    const above = this.hung ? 0 : Math.min(1, Math.max(0, (BASE_H * 0.62 - y) / 30));
    this.ghost
      .setPosition(x, y)
      .setScale(size)
      .setTint(tone)
      .setAlpha(GHOST * dark * above);

    for (const [i, h] of this.halos.entries()) {
      h.setPosition(x, y)
        .setScale((HALOS[i] ?? 1) * size)
        .setTint(state.blood ? 0xe8_3f_a0 : mix(0xbf_d4_ff, pal.lamp, 0.25))
        .setAlpha((i === 0 ? 0.3 : 0.5) * dark);
    }

    for (const [i, r] of this.ridges.entries()) {
      const near = i === 1;
      r.setPosition(0, Math.round(BASE_H + climb * (near ? 0.1 : 0.05) - (near ? 8 : 24)));
      r.tilePositionX = Math.round(scrollX * (near ? 0.1 : 0.05));
      const day = mix(pal.sky[1], pal.sky[0], near ? 0.85 : 0.35);
      r.setTint(mix(day, DARK, dark * (near ? 0.62 : 0.45)));
    }
  }

  private hang(fallen: number) {
    const { zoom } = this.image.scene.cameras.main;

    const at = this.hung ?? {
      size: 1,
      x: Math.round(BASE_W * (0.78 - fallen * 0.36)),
      y: Math.round(MOON_TOP + (MOON_SET - MOON_TOP) * fallen ** 1.25),
    };

    return {
      size: at.size / zoom,
      x: (at.x - BASE_W / 2) / zoom + BASE_W / 2,
      y: (at.y - BASE_H / 2) / zoom + BASE_H / 2,
    };
  }

  private paint(pal: BiomePalette, dark: number, blood: boolean) {
    const key = `${pal.name}:${dark}:${blood}`;

    if (key === this.painted) {
      return;
    }

    this.painted = key;
    const { width, height } = this.texture;
    const ctx = this.texture.context;
    const night = blood ? mix(DARK, 0x5a_10_38, 0.45) : DARK;

    for (let y = 0; y < height; y += 1) {
      const t = y / Math.max(1, height - 1);

      const day =
        t <= 0.5 ? mix(pal.sky[0], pal.sky[1], t * 2) : mix(pal.sky[1], pal.sky[2], (t - 0.5) * 2);

      ctx.fillStyle = css(mix(day, night, dark * (NIGHT_MIX + 0.24 * (1 - t))));
      ctx.fillRect(0, y, width, 1);
    }

    for (let i = 0; i < STARS; i += 1) {
      const y = STARS_TOP + hash(i * 5.1) ** 1.5 * height * 0.6;
      ctx.fillStyle = css(0xff_ff_ff, dark * (0.15 + hash(i * 9.7) * 0.55));
      ctx.fillRect(Math.floor(hash(i * 2.3) * width), Math.floor(y), 1, 1);
    }

    this.texture.refresh();
  }
}
