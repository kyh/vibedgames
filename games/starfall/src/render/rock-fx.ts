import type Phaser from "phaser";
import { BlendModes } from "phaser";
import type { Vec } from "../shared/constants.ts";
import { WORLD_H, WORLD_W } from "../shared/constants.ts";
import { RING_2_R, RING_3_R } from "../shared/terrain.ts";
import { REDUCED_MOTION } from "./battle-fx.ts";
import { lerpTint } from "./tint.ts";

const MAX_LUMPS = 150;
const MAX_PUFFS = 46;
const MAX_CRACKS = 18;
const CRACK_MS = 420;
const DRAG = 2.1;
const PAD = 60;

const HOT = 0xff_e0_b0;
const EMBER = 0xff_7a_3a;

interface Lump {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  size: number;
  corners: readonly number[];
  fill: number;
  line: number;
  bornAt: number;
  lifeMs: number;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r0: number;
  r1: number;
  tint: number;
  bornAt: number;
  lifeMs: number;
}

interface Crack {
  points: readonly Vec[];
  bornAt: number;
}

/** One blow to the rock, as every client saw it land. */
export interface RockBlow {
  x: number;
  y: number;
  radius: number;
  /** Way out of the rock, or null in the thick of it. */
  out: Vec | null;
  /** Where rock came off, px. */
  broke: readonly Vec[];
  /** Rock still stands at a point. */
  solid: (x: number, y: number) => boolean;
}

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

const jagged = (n: number) =>
  Array.from({ length: n }, (_, i) => [
    ((i + between(-0.36, 0.36)) * Math.PI * 2) / n,
    between(0.5, 1.25),
  ]).flat();

const face = (blow: RockBlow, inward: number) => {
  for (let d = 0; d <= blow.radius * 1.4 + 12; d += 5) {
    const x = blow.x + Math.cos(inward) * d;
    const y = blow.y + Math.sin(inward) * d;

    if (blow.solid(x, y)) {
      return { x, y } satisfies Vec;
    }
  }

  return null;
};

const tones = (x: number, y: number) => {
  const far = Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2);

  if (far > RING_3_R) {
    return { fill: 0x24_19_4a, line: 0xd9_bd_ff } as const;
  }

  return far > RING_2_R
    ? ({ fill: 0x16_1f_45, line: 0xd3_d9_ff } as const)
    : ({ fill: 0x12_21_3d, line: 0xe6_ef_ff } as const);
};

/** Rock coming apart: cracks that run in from the blow, lumps that tumble out
 *  with their edges still glowing, and the dust they leave behind. */
export class RockFx {
  private readonly scene: Phaser.Scene;

  private readonly body: Phaser.GameObjects.Graphics;

  private readonly glow: Phaser.GameObjects.Graphics;

  private lumps: Lump[] = [];

  private puffs: Puff[] = [];

  private cracks: Crack[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.body = scene.add.graphics().setDepth(4);
    this.glow = scene.add.graphics().setDepth(4.1).setBlendMode(BlendModes.ADD);
  }

  reset() {
    this.lumps = [];
    this.puffs = [];
    this.cracks = [];
    this.body.clear();
    this.glow.clear();
  }

  hit(blow: RockBlow) {
    const v = this.scene.cameras.main.worldView;
    const pad = PAD + blow.radius;

    if (
      blow.x < v.x - pad ||
      blow.x > v.right + pad ||
      blow.y < v.y - pad ||
      blow.y > v.bottom + pad
    ) {
      return;
    }

    const { now } = this.scene.time;
    const calm = REDUCED_MOTION.matches;
    const most = Math.min(calm ? 3 : 12, 3 + Math.floor(blow.radius / 14));
    const stride = Math.max(1, Math.ceil(blow.broke.length / most));

    for (let i = 0; i < blow.broke.length; i += stride) {
      const at = blow.broke[i];

      if (at) {
        this.lump(at, blow, between(5.5, 9) + Math.random() ** 3 * 11, now);
        this.puff(at, blow, now);
      }
    }

    for (let i = 0; i < (calm ? 1 : 3); i += 1) {
      this.lump(blow, blow, between(2, 4.2), now);
    }

    if (blow.out) {
      this.crack(blow, blow.out, now);
    }

    this.lumps.splice(0, this.lumps.length - MAX_LUMPS);
    this.puffs.splice(0, this.puffs.length - MAX_PUFFS);
    this.cracks.splice(0, this.cracks.length - MAX_CRACKS);
  }

  private lump(at: Vec, blow: RockBlow, size: number, now: number) {
    const out = blow.out ?? { x: 0, y: 0 };
    const dx = at.x - blow.x;
    const dy = at.y - blow.y;
    const far = Math.hypot(dx, dy) || 1;
    const push = between(70, 210) * (10 / (size + 5));
    const small = size < 5;

    this.lumps.push({
      ...tones(at.x, at.y),
      bornAt: now,
      corners: jagged(small ? 4 : 5 + Math.floor(Math.random() * 3)),
      lifeMs: small ? between(260, 520) : between(620, 1150),
      rot: Math.random() * Math.PI * 2,
      size,
      spin: between(-7, 7) * (small ? 1.6 : 0.8),
      vx: ((dx / far) * 0.55 + out.x + between(-0.45, 0.45)) * push,
      vy: ((dy / far) * 0.55 + out.y + between(-0.45, 0.45)) * push,
      x: at.x + between(-5, 5),
      y: at.y + between(-5, 5),
    });
  }

  private puff(at: Vec, blow: RockBlow, now: number) {
    const out = blow.out ?? { x: 0, y: 0 };

    this.puffs.push({
      bornAt: now,
      lifeMs: between(420, 800),
      r0: between(5, 9),
      r1: between(18, 32),
      tint: tones(at.x, at.y).line,
      vx: out.x * between(14, 44),
      vy: out.y * between(14, 44),
      x: at.x,
      y: at.y,
    });
  }

  private crack(blow: RockBlow, out: Vec, now: number) {
    const inward = Math.atan2(-out.y, -out.x);

    for (let k = 0; k < 2; k += 1) {
      let turn = inward + between(-0.9, 0.9);
      const p = face(blow, inward);

      if (!p) {
        return;
      }

      const points: Vec[] = [{ ...p }];

      for (let i = 0; i < 4; i += 1) {
        const step = between(0.16, 0.36) * Math.min(90, blow.radius + 16);
        turn += between(-0.75, 0.75);
        p.x += Math.cos(turn) * step;
        p.y += Math.sin(turn) * step;

        if (!blow.solid(p.x, p.y)) {
          break;
        }

        points.push({ ...p });
      }

      if (points.length > 1) {
        this.cracks.push({ bornAt: now, points });
      }
    }
  }

  update(dt: number, now: number) {
    const { body, glow } = this;
    body.clear();
    glow.clear();
    this.puffs = this.puffs.filter((p) => now - p.bornAt < p.lifeMs);
    this.lumps = this.lumps.filter((l) => now - l.bornAt < l.lifeMs);
    this.cracks = this.cracks.filter((c) => now - c.bornAt < CRACK_MS);

    for (const p of this.puffs) {
      const k = (now - p.bornAt) / p.lifeMs;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      body.fillStyle(p.tint, 0.1 * (1 - k) ** 1.4);
      body.fillCircle(p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - (1 - k) ** 2));
    }

    for (const c of this.cracks) {
      const k = (now - c.bornAt) / CRACK_MS;
      glow.lineStyle(1.8 * (1 - k * 0.6), lerpTint(HOT, EMBER, k), (1 - k) ** 1.3);
      glow.beginPath();
      glow.moveTo(c.points[0]?.x ?? 0, c.points[0]?.y ?? 0);

      for (const p of c.points) {
        glow.lineTo(p.x, p.y);
      }

      glow.strokePath();
    }

    const slow = Math.exp(-DRAG * dt);

    for (const l of this.lumps) {
      l.vx *= slow;
      l.vy *= slow;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.rot += l.spin * dt;
      this.drawLump(l, (now - l.bornAt) / l.lifeMs);
    }
  }

  private drawLump(l: Lump, k: number) {
    const fade = Math.min(1, (1 - k) * 2.4);
    const size = l.size * (1 - k * 0.45);
    const heat = Math.max(0, 1 - k * 3.2);

    trace(this.body, l, size);
    this.body.fillStyle(l.fill, fade).fillPath();
    this.body.lineStyle(1.3, l.line, fade * 0.85).strokePath();

    if (heat > 0) {
      trace(this.glow, l, size);
      this.glow.lineStyle(2.2, lerpTint(EMBER, HOT, heat), heat * 0.8).strokePath();
    }
  }
}

const trace = (g: Phaser.GameObjects.Graphics, l: Lump, size: number) => {
  g.beginPath();

  for (let i = 0; i < l.corners.length; i += 2) {
    const a = l.rot + (l.corners[i] ?? 0);
    const reach = size * (l.corners[i + 1] ?? 1);
    const x = l.x + Math.cos(a) * reach;
    const y = l.y + Math.sin(a) * reach;

    if (i === 0) {
      g.moveTo(x, y);
    } else {
      g.lineTo(x, y);
    }
  }

  g.closePath();
};
