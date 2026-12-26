import type Phaser from "phaser";
import { BlendModes } from "phaser";

import { BASE_H, BASE_W } from "../config.ts";
import type { Weather } from "../data/biomes.ts";
import { REDUCED_MOTION } from "../sys/screen.ts";
import { hash } from "./terrain.ts";

/** A biome's own weather, or a storm's. */
export type Air = Weather | "rain";

interface Kind {
  vx: number;
  vy: number;
  sway: number;
  n: number;
  size: readonly [number, number];
  alpha: number;
  add: boolean;
  tints: readonly number[];
}

const KINDS = {
  ash: {
    add: true,
    alpha: 0.75,
    n: 46,
    size: [1, 2],
    sway: 10,
    tints: [0xff_7a_3c, 0xff_b4_5c, 0xc0_4a_2a],
    vx: 9,
    vy: -26,
  },
  motes: {
    add: true,
    alpha: 0.7,
    n: 40,
    size: [1, 3],
    sway: 18,
    tints: [0xb0_5c_ff, 0xe8_3f_a0, 0xd8_8a_ff],
    vx: 0,
    vy: -9,
  },
  petals: {
    add: false,
    alpha: 0.85,
    n: 34,
    size: [2, 3],
    sway: 16,
    tints: [0xe8_3f_a0, 0x34_e5_c8, 0xc4_3a_86],
    vx: -26,
    vy: 22,
  },
  rain: {
    add: true,
    alpha: 0.5,
    n: 110,
    size: [1, 2],
    sway: 0,
    tints: [0x9f_b4_ff, 0xb9_9c_ff, 0x6f_86_c8],
    vx: -70,
    vy: 620,
  },
  snow: {
    add: false,
    alpha: 0.85,
    n: 70,
    size: [1, 2],
    sway: 9,
    tints: [0xff_ff_ff, 0xcf_ea_ff],
    vx: -16,
    vy: 42,
  },
  spores: {
    add: true,
    alpha: 0.6,
    n: 42,
    size: [1, 3],
    sway: 22,
    tints: [0x9c_ff_3c, 0xc6_ff_5a, 0x5c_c0_2a],
    vx: 5,
    vy: -12,
  },
} satisfies Record<Air, Kind>;

const MARGIN = 12;

const wrap = (v: number, span: number) => ((v % span) + span) % span;

/** Air that belongs to the biome: it fills the screen wherever the camera goes, at three depths. */
export class WeatherField {
  private readonly bits: Phaser.GameObjects.Image[] = [];
  private kind: Kind = KINDS.petals;
  private t = 0;

  constructor(scene: Phaser.Scene) {
    const most = Math.max(...Object.values(KINDS).map((k) => k.n));

    for (let i = 0; i < most; i += 1) {
      this.bits.push(scene.add.image(0, 0, "fx-px").setScrollFactor(0).setVisible(false));
    }
  }

  set(weather: Air) {
    this.kind = KINDS[weather];

    for (const [i, bit] of this.bits.entries()) {
      const size = this.kind.size[i % 3 === 0 ? 1 : 0];
      const near = hash(i * 3.3);
      const flat = weather === "petals";
      const long = weather === "rain" ? 5 + near * 4 : 1;
      bit
        .setVisible(i < this.kind.n)
        .setTint(this.kind.tints[i % this.kind.tints.length])
        .setScale(size / 2, (flat ? size / 4 : size / 2) * long)
        .setRotation(weather === "rain" ? 0.11 : 0)
        .setAlpha(this.kind.alpha * (0.35 + near * 0.65))
        .setDepth(near > 0.72 ? 52 : -7)
        .setBlendMode(this.kind.add ? BlendModes.ADD : BlendModes.NORMAL);
    }
  }

  update(dt: number, scrollX: number, scrollY: number) {
    this.t += REDUCED_MOTION.matches ? dt * 0.25 : dt;
    const { n, sway, vx, vy } = this.kind;
    const w = BASE_W + MARGIN * 2;
    const h = BASE_H + MARGIN * 2;

    for (let i = 0; i < n; i += 1) {
      const near = 0.4 + hash(i * 3.3) * 0.75;
      const swing = Math.sin(this.t * (0.7 + hash(i * 1.7)) + i) * sway;
      const x = hash(i * 7.1) * w + this.t * vx * near + swing - scrollX * near;
      const y = hash(i * 11.9) * h + this.t * vy * near - scrollY * near;
      this.bits[i]?.setPosition(Math.round(wrap(x, w) - MARGIN), Math.round(wrap(y, h) - MARGIN));
    }
  }

  destroy() {
    for (const bit of this.bits) {
      bit.destroy();
    }
  }
}
