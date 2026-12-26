import type Phaser from "phaser";

import { WORLD_H, WORLD_W } from "../shared/constants.ts";

const STAR_TINTS = [
  0xff_ff_ff, 0xff_ff_aa, 0xaa_aa_ff, 0xff_aa_aa, 0xaa_ff_aa, 0xff_aa_ff, 0xaa_ff_ff,
];

const STAR_DENSITY = 0.00004;
const STAR_PX = 5;
const PARALLAX_DENSITY = 0.000012;
const PARALLAX_SCROLL = 0.35;
const PARALLAX_DEPTH = -1;
const PARALLAX_PX = 3;
const PARALLAX_ALPHA = 0.4;

const FIELD_W = 4600;
const FIELD_H = 2900;

const OUTSIDE = 0.35;
const TWINKLE_CHANCE = 0.7;
const TWINKLE_HALF_MS_MIN = 2000;
const TWINKLE_HALF_MS_MAX = 4000;
const DIM_FACTOR = 0.3;
const REGEN_INTERVAL_MS = 5000;
const REGEN_FRACTION = 0.15;

const SHOOT_PX = 2;
const SHOOT_SPAWN_MS_MIN = 2000;
const SHOOT_SPAWN_MS_MAX = 5000;
const SHOOT_SPEED_MIN = 180;
const SHOOT_SPEED_MAX = 300;
const SHOOT_TRAIL_SPACING = 8;
const SHOOT_TRAIL_FADE_PER_S = 6;
const SHOOT_TINT = 0xb4_f2_ff;

const SHOOT_HEAD_PIXELS: readonly (readonly [number, number])[] = [
  [1, 0],
  [2, 0],
  [3, 0],
  [0, 1],
  [1, 1],
  [2, 1],
];

interface Star {
  img: Phaser.GameObjects.Image;
  base: number;
  twinkle: boolean;
  halfMs: number;
  phaseMs: number;
  dim: boolean;
  outside: boolean;
}

interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
}

interface ShootingStar {
  x: number;
  y: number;
  angle: number;
  speed: number;
  sinceTrail: number;
  trail: TrailPoint[];
}

const randBetween = (min: number, max: number) => min + Math.random() * (max - min);

const wrap = (v: number, mid: number, size: number) => v - Math.round((v - mid) / size) * size;

const rerollStar = (star: Star, cx: number, cy: number) => {
  const x = Math.floor((cx + (Math.random() - 0.5) * FIELD_W) / STAR_PX) * STAR_PX;
  const y = Math.floor((cy + (Math.random() - 0.5) * FIELD_H) / STAR_PX) * STAR_PX;
  const tint = STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)] ?? 0xff_ff_ff;
  star.base = 0.5 + Math.random() * 0.5;
  star.twinkle = Math.random() < TWINKLE_CHANCE;
  star.halfMs = randBetween(TWINKLE_HALF_MS_MIN, TWINKLE_HALF_MS_MAX);
  star.phaseMs = Math.random() * star.halfMs * 2;
  star.dim = false;
  star.outside = isOutside(x, y);
  star.img.setPosition(x, y).setTint(tint).setAlpha(alphaOf(star));
};

const isOutside = (x: number, y: number) => x < 0 || y < 0 || x > WORLD_W || y > WORLD_H;

const alphaOf = (star: Star) =>
  star.base * (star.dim ? DIM_FACTOR : 1) * (star.outside ? OUTSIDE : 1);

/**
 * World-space pixel starfield: twinkling 5px squares (15% repositioned every
 * 5s) plus chunky shooting stars falling from the top edge.
 */
export class Starfield {
  private readonly scene: Phaser.Scene;
  private readonly stars: Star[] = [];
  private readonly far: Phaser.GameObjects.Image[] = [];
  private shooters: ShootingStar[] = [];
  private readonly gfx: Phaser.GameObjects.Graphics;
  private regenAcc = 0;
  private shootAcc = 0;
  private nextShootMs = randBetween(SHOOT_SPAWN_MS_MIN, SHOOT_SPAWN_MS_MAX);

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const count = Math.floor(FIELD_W * FIELD_H * STAR_DENSITY);

    for (let i = 0; i < count; i += 1) {
      const img = scene.add
        .image(0, 0, "star")
        .setOrigin(0)
        .setDisplaySize(STAR_PX, STAR_PX)
        .setDepth(0);

      const star: Star = {
        base: 1,
        dim: false,
        halfMs: 1,
        img,
        outside: false,
        phaseMs: 0,
        twinkle: false,
      };

      rerollStar(star, 0, 0);
      this.stars.push(star);
    }

    const pCount = Math.floor(FIELD_W * FIELD_H * PARALLAX_DENSITY);

    for (let i = 0; i < pCount; i += 1) {
      const x = Math.random() * FIELD_W;
      const y = Math.random() * FIELD_H;

      const img = scene.add
        .image(x, y, "star")
        .setOrigin(0)
        .setDisplaySize(PARALLAX_PX, PARALLAX_PX)
        .setScrollFactor(PARALLAX_SCROLL)
        .setDepth(PARALLAX_DEPTH)
        .setAlpha(PARALLAX_ALPHA * (0.4 + Math.random() * 0.6))
        .setTint(STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)] ?? 0xff_ff_ff);

      this.far.push(img);
    }

    this.gfx = scene.add.graphics().setDepth(1);
  }

  update(dt: number, timeMs: number) {
    const view = this.scene.cameras.main.worldView;
    const cx = view.centerX;
    const cy = view.centerY;
    this.follow(cx, cy, timeMs);

    this.regenAcc += dt * 1000;

    if (this.regenAcc >= REGEN_INTERVAL_MS) {
      this.regenAcc = 0;
      const n = Math.max(1, Math.floor(this.stars.length * REGEN_FRACTION));

      for (let i = 0; i < n; i += 1) {
        const star = this.stars[Math.floor(Math.random() * this.stars.length)];

        if (star) {
          rerollStar(star, cx, cy);
        }
      }
    }

    this.shootAcc += dt * 1000;

    if (this.shootAcc >= this.nextShootMs) {
      this.shootAcc = 0;
      this.nextShootMs = randBetween(SHOOT_SPAWN_MS_MIN, SHOOT_SPAWN_MS_MAX);
      this.shooters.push({
        angle: ((45 + Math.random() * 90) * Math.PI) / 180,
        sinceTrail: 0,
        speed: randBetween(SHOOT_SPEED_MIN, SHOOT_SPEED_MAX),
        trail: [],
        x: cx + (Math.random() - 0.5) * view.width * 1.4,
        y: view.y - 30,
      });
    }

    this.shooters = this.shooters.filter((s) => {
      const step = s.speed * dt;
      s.sinceTrail += step;

      if (s.sinceTrail >= SHOOT_TRAIL_SPACING) {
        s.sinceTrail %= SHOOT_TRAIL_SPACING;
        s.trail.push({ alpha: 1, x: s.x, y: s.y });
      }

      s.x += Math.cos(s.angle) * step;
      s.y += Math.sin(s.angle) * step;

      for (const p of s.trail) {
        p.alpha -= SHOOT_TRAIL_FADE_PER_S * dt;
      }

      s.trail = s.trail.filter((p) => p.alpha > 0);

      return Math.abs(s.x - cx) < FIELD_W / 2 && Math.abs(s.y - cy) < FIELD_H / 2;
    });

    this.gfx.clear();

    for (const s of this.shooters) {
      for (const p of s.trail) {
        this.gfx.fillStyle(SHOOT_TINT, p.alpha);
        this.gfx.fillRect(p.x, p.y, SHOOT_PX, SHOOT_PX);
      }

      const cos = Math.cos(s.angle);
      const sin = Math.sin(s.angle);
      this.gfx.fillStyle(0xff_ff_ff, 1);

      for (const [px, py] of SHOOT_HEAD_PIXELS) {
        const ox = px * SHOOT_PX;
        const oy = py * SHOOT_PX;
        this.gfx.fillRect(s.x + ox * cos - oy * sin, s.y + ox * sin + oy * cos, SHOOT_PX, SHOOT_PX);
      }
    }
  }

  private follow(cx: number, cy: number, timeMs: number) {
    for (const star of this.stars) {
      const { img } = star;
      const x = wrap(img.x, cx, FIELD_W);
      const y = wrap(img.y, cy, FIELD_H);

      const dim =
        star.twinkle && Math.floor((timeMs + star.phaseMs) / star.halfMs) % 2 === 1;

      if (x !== img.x || y !== img.y) {
        img.setPosition(x, y);
        star.outside = isOutside(x, y);
        star.dim = dim;
        img.setAlpha(alphaOf(star));
      } else if (dim !== star.dim) {
        star.dim = dim;
        img.setAlpha(alphaOf(star));
      }
    }

    const cam = this.scene.cameras.main;
    const px = cam.scrollX * PARALLAX_SCROLL + cam.width / 2;
    const py = cam.scrollY * PARALLAX_SCROLL + cam.height / 2;

    for (const img of this.far) {
      img.setPosition(wrap(img.x, px, FIELD_W), wrap(img.y, py, FIELD_H));
    }
  }
}
