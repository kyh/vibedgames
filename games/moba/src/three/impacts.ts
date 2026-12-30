import type { createBatch } from "./effect-batch.ts";
import { LIFT } from "./projection.ts";

type Draw = ReturnType<typeof createBatch>["draw"];

const white = 0xff_f9_de;

export const createImpacts = (paint: Draw, shine: Draw) => {
  const blast = (
    x: number,
    h: number,
    y: number,
    radius: number,
    p: number,
    structure: boolean,
    quiet: boolean,
  ) => {
    const r = Math.min(structure ? 340 : 200, Math.max(58, radius));
    const flash = Math.max(0, 1 - p * 4);
    const spread = 1 - (1 - p) ** 3;
    paint("glow", x, h, y, 2 * r, 2 * r, 0x33_1a_2c, 0.85 * (1 - p), 0, true);
    shine("glow", x, h + 45, y, 2 * r, 2 * r, 0xff_86_24, flash);

    if (quiet) {
      return;
    }

    const lift = structure ? 95 : 25;

    for (let i = 0; i < (structure ? 20 : 10); i += 1) {
      const a = i * 2.4;
      const t = Math.min(1, p * (1.1 + 0.24 * Math.sin(i * 8)));
      const reach = r * (0.5 + 0.25 * Math.cos(i * 13)) * spread;
      const dx = reach * Math.cos(a);
      const dz = reach * Math.sin(a);
      const height = h + lift * (1 - t) + r * 3.1 * t * (1 - t) * (0.75 + 0.28 * Math.sin(i * 3.7));
      const size = (structure ? 23 : 12) * (0.8 + 0.35 * Math.cos(a)) * Math.min(1, 5 * (1 - t));
      paint(
        "shard",
        x + dx,
        height,
        y + dz,
        size,
        size,
        structure ? 0x83_6b_5c : 0x63_32_28,
        1 - t * t,
        a + t * 7,
      );
      shine("spark", x + dx, height + 3, y + dz + 2, size, 5, 0xff_a4_2a, (1 - t) ** 2, a + t * 7);

      if (i % 2 === 0) {
        const d = r * (0.15 + 0.48 * p);
        paint(
          "smoke",
          x + dx * 0.64,
          h + lift + 1.05 * r * p,
          y + dz * 0.58,
          d,
          d,
          0x55_44_50,
          0.55 * Math.sin(Math.PI * p),
          a + p,
        );
      }
    }
  };

  const quake = (
    x: number,
    h: number,
    y: number,
    radius: number,
    ang: number,
    arc: number,
    p: number,
    quiet: boolean,
  ) => {
    const flash = Math.max(0, 1 - p * 5);
    const spread = 1 - (1 - p) ** 4;
    const stain = 1 - p ** 3;
    paint("glow", x, h - 1, y, 1.5 * radius, 1.5 * radius, 0x2a_16_24, 0.6 * stain, 0, true);
    shine("glow", x, h + 24, y, 1.9 * radius, radius, 0xff_9a_3c, 0.8 * flash);

    for (let i = 0; i < 9; i += 1) {
      const a = ang - arc + (2 * arc * (i + 0.5 + 0.3 * Math.sin(i * 5))) / 9;
      const reach = radius * (0.62 + 0.3 * Math.cos(i * 7)) * Math.min(1, p * 9);
      const cx = x + reach * 0.5 * Math.cos(a);
      const cy = y + reach * 0.5 * Math.sin(a);
      paint("spark", cx, h, cy, reach, 13, 0x2b_17_20, 0.9 * stain, a, true);
      shine("spark", cx, h, cy, reach, 7, 0xff_8a_30, Math.max(0, 1 - p * 2.6), a, true);
    }

    if (quiet) {
      return;
    }

    for (let i = 0; i < 18; i += 1) {
      const a = ang - arc + (2 * arc * (i + 0.5)) / 18 + 0.2 * Math.sin(i * 9);
      const t = Math.min(1, p * (1.25 + 0.3 * Math.sin(i * 8)));
      const reach = radius * (0.3 + 0.62 * (0.5 + 0.5 * Math.cos(i * 13)) * spread);
      const cx = x + reach * Math.cos(a);
      const cy = y + reach * Math.sin(a);
      const height = h + radius * 1.5 * t * (1 - t) * (0.8 + 0.35 * Math.sin(i * 3.7));
      const size = (15 + 9 * Math.cos(i * 4)) * Math.min(1, 6 * (1 - t));
      paint("shard", cx, height, cy, size, size, 0x74_52_44, 1, a + t * 6);

      if (i % 2 === 0) {
        const d = radius * (0.22 + 0.42 * spread);
        const far = radius * (0.4 + 0.55 * spread);

        paint(
          "smoke",
          x + far * Math.cos(a),
          h + 12 + 34 * p,
          y + far * Math.sin(a),
          d,
          d * 0.7,
          0xb8_96_78,
          0.42 * (1 - p) ** 1.5 * Math.min(1, p * 12),
          a + p,
        );
      }
    }
  };

  const bolt = (x: number, h: number, y: number, alpha: number, seed: number) => {
    let dx = 0;

    for (let i = 1; i <= 6; i += 1) {
      const end = i === 6 ? 0 : Math.sin(seed + i * 4) * 19;
      const cx = x + (dx + end) / 2;
      const cy = h + 35 * (i - 0.5);
      const angle = Math.atan2(-35 * LIFT, end - dx);
      const len = Math.hypot(35 * LIFT, end - dx);
      paint("spark", cx, cy, y, len * 1.65, 10, 0x30_85_ef, alpha, angle);
      shine("spark", cx, cy, y, len * 1.6, 5, white, alpha, angle);
      dx = end;
    }

    shine("glint", x, h + 9, y, 74, 66, white, alpha);
    shine("glow", x, h + 62, y, 88, 240, 0x58_ad_ff, alpha);
  };

  const slash = (x: number, h: number, y: number, p: number) => {
    for (let i = 0; i < 3; i += 1) {
      const t = p * 2 - i * 0.48;

      if (t < 0 || t >= 1) {
        continue;
      }

      const angle = 0.69 + i * 2;
      const fade = 1 - t;
      const length = 210 * Math.min(1, 4 * t);
      paint("spark", x, h + 43, y + 20, length, 34, 0x46_0c_77, fade, angle);
      shine("spark", x, h + 43, y + 20, length, 15, 0xe3_63_ff, fade, angle);
      shine("spark", x, h + 43, y + 20, length, 5, white, fade, angle);
      shine(
        "glint",
        x + (Math.cos(angle) * length) / 2,
        h + 43 - (Math.sin(angle) * length) / (2 * LIFT),
        y + 20,
        43,
        43,
        white,
        fade,
      );
    }
  };

  return { blast, bolt, quake, slash };
};
