import * as T from "three";
import { cover } from "../arena.ts";
import { silhouetteLayer } from "../silhouette.ts";
import { simplifier } from "../simplify.ts";
import { mason } from "./mason.ts";
import type { Look, Mason } from "./mason.ts";
import { arch, brass, column, faceted, island, sentinel, taper } from "./masonry.ts";

const { cos, sin, PI, abs, max, min, floor } = Math;
const quarter = PI / 2;
const chord = 13.6 * sin((15.5 * PI) / 180);
const facing = 13.6 * cos((15.5 * PI) / 180);

const ivory = { tint: 0xc4_b0_92 } satisfies Look;
const ivoryWall = { tint: 0xb9_a3_86, course: 0.62 } satisfies Look;
const clay = { tint: 0xb5_8a_72 } satisfies Look;
const clayWall = { tint: 0xac_80_69, course: 0.58 } satisfies Look;
const moss = { tint: 0x93_9b_88 } satisfies Look;
const mossWall = { tint: 0x86_8c_80, course: 0.66 } satisfies Look;
const dusk = { tint: 0x6f_66_7c } satisfies Look;
const duskWall = { tint: 0x68_60_73, course: 0.6 } satisfies Look;
const rock = { tint: 0x6e_62_60 } satisfies Look;
const rift = { tint: 0x8f_7b_ff, rift: 1 } satisfies Look;

const placeAt = (m: Mason, slot: number, lay: (r: number) => void) => {
  const c = cover[slot];

  if (!c) {
    return;
  }

  m.put(c.x, 0, c.z, Math.atan2(c.x, c.z) + PI, () => {
    lay(c.radius);
  });
};

const across = (m: Mason, turn: number, y: number, lay: () => void) => {
  m.put(0, 0, 0, turn, () => {
    m.put(0, y, facing, 0, lay);
  });
};

const plinth = (m: Mason, r: number, h: number, look: Look) => {
  faceted(
    m,
    [
      [r, -0.5],
      [r, 0.34],
      [r * 0.94, 0.4],
      [r * 0.9, 0.46],
      [r * 0.9, h - 0.26],
      [r * 0.97, h - 0.18],
      [r * 0.97, h],
      [0, h],
    ],
    8,
    look,
    PI / 8,
  );
};

const colonnade = (m: Mason, slot: number, turn: number) => {
  for (const k of [0, 1]) {
    placeAt(m, slot + k, (r) => {
      column(m, r, 8.2, ivory);
    });
  }

  across(m, turn, 8.2, () => {
    const beam = (x0: number, x1: number, y: number, h: number, d: number) => {
      m.block(x1 - x0 - 0.02, h, d, ivory, { x: (x0 + x1) / 2, y, bevel: 0.06, rough: 0.03 });
    };

    beam(-chord - 1.1, -0.1, 0, 0.72, 1.7);
    beam(-0.1, chord + 2.3, 0, 0.72, 1.7);
    beam(-chord - 1.05, chord + 1.7, 0.72, 0.7, 1.5);

    for (let i = 0; i < 9; i += 1) {
      const x = -chord - 0.7 + i * 1.02;
      m.block(0.5, 0.52, 0.14, i % 2 ? brass : ivory, { x, y: 0.8, z: -0.78, bevel: 0.03 });
      m.block(0.5, 0.52, 0.14, ivory, { x, y: 0.8, z: 0.78, bevel: 0.03 });
    }

    for (const [i, x] of [-4.2, -2.45, -0.7, 1.05, 2.8].entries()) {
      m.block(1.72, 0.5, 2.3, ivory, {
        x,
        y: 1.42,
        bevel: 0.1,
        rough: 0.07,
        lean: i === 4 ? -0.05 : 0,
      });
    }

    m.block(1.5, 0.8, 1.3, ivory, { x: -3.6, y: 1.92, bevel: 0.14, rough: 0.3, turn: 0.2 });
  });
  placeAt(m, slot + 2, (r) => {
    column(m, r, 3.9, ivory, { broken: true });
  });
};

const gate = (m: Mason, slot: number, turn: number) => {
  for (const k of [0, 1]) {
    placeAt(m, slot + k, (r) => {
      plinth(m, r, 1.2, clay);
      faceted(
        m,
        [
          [r * 0.84, 1.2],
          [r * 0.78, 5.6],
        ],
        8,
        clayWall,
        PI / 8,
      );
      faceted(
        m,
        [
          [r * 0.82, 1.28],
          [r * 0.88, 1.3],
          [r * 0.88, 1.42],
          [r * 0.8, 1.44],
        ],
        8,
        brass,
        PI / 8,
      );
      faceted(
        m,
        [
          [r * 0.78, 5.6],
          [r * 0.98, 5.8],
          [r * 0.98, 6.1],
          [0, 6.12],
        ],
        8,
        clay,
        PI / 8,
      );
    });
  }

  across(m, turn, 6.1, () => {
    const inner = chord - 1;
    arch(m, inner, 1.05, 1.7, 15, clay);

    for (const side of [-1, 1]) {
      for (let row = 0; row < 6; row += 1) {
        const y = row * 0.72;
        const from = max(0, (inner + 1) ** 2 - (y + 0.3) ** 2) ** 0.5;
        const to = chord + 1.15 - row * 0.1;
        const w = to - from + 0.25;

        if (w > 0.3 && !(side > 0 && row > 4)) {
          m.block(w, 0.7, 1.3, clay, {
            x: side * (to - w / 2),
            y,
            bevel: 0.05,
            rough: 0.05,
          });
        }
      }
    }

    for (let i = 0; i < 7; i += 1) {
      const x = (i - 3) * 1.22;
      const gone = i === 5;
      m.block(1.18, gone ? 0.35 : 0.62, 1.75, clay, { x, y: 3.78, bevel: 0.08, rough: 0.05 });

      if (i % 2 === 0 && i < 5) {
        m.block(0.84, 0.85, 1.5, clay, { x, y: 4.38, bevel: 0.09, rough: 0.08 });
      }
    }

    for (const z of [-1.02, 1.02]) {
      m.put(
        0,
        inner + 0.55,
        z,
        z > 0 ? 0 : PI,
        () => {
          m.turned(
            [
              [0.52, 0],
              [0.52, 0.1],
              [0.4, 0.14],
              [0.36, 0.05],
              [0, 0.2],
            ],
            24,
            brass,
          );
        },
        PI / 2,
      );
    }
  });
  placeAt(m, slot + 2, (r) => {
    plinth(m, r, 0.9, clay);
    faceted(
      m,
      [
        [r * 0.72, 0.9],
        [r * 0.58, 3.3],
        [r * 0.86, 3.9],
        [r * 0.86, 4.05],
      ],
      8,
      clayWall,
      PI / 8,
    );
    bowl(m, 4.02, r * 0.8);
  });
};

const bowl = (m: Mason, y: number, r: number) => {
  m.turned(
    [
      [r * 0.3, y],
      [r * 0.62, y + 0.1],
      [r * 0.96, y + 0.36],
      [r, y + 0.52],
      [r * 0.9, y + 0.52],
      [r * 0.7, y + 0.34],
      [0, y + 0.3],
    ],
    20,
    brass,
  );
};

const watch = (m: Mason, slot: number) => {
  for (const k of [0, 1]) {
    placeAt(m, slot + k, (r) => {
      plinth(m, r, 1.5, moss);
      m.put(
        0,
        1.48,
        -0.12,
        0,
        () => {
          sentinel(m, moss, 1);
        },
        0,
        0,
        1.02,
      );
    });
  }

  placeAt(m, slot + 2, (r) => {
    plinth(m, r, 1.5, moss);
    m.put(0, 1.48, 0, 0.3, () => {
      m.sheet(
        (u, v, out) => {
          const a = -u * 2 * PI;
          const top = v > 0.86 ? 1 - (v - 0.86) / 0.14 : 1;
          const wave = sin(9 * a + 1.5 * sin(3 * a));
          const q = (0.92 - 0.24 * min(v, 0.86)) * (1 + 0.1 * wave * (1 - v * 0.5)) * top;
          const crest = 1.7 + 0.5 * sin(a + 0.6) + 0.2 * sin(a * 4);

          return out.set(q * cos(a), min(v / 0.86, 1) * crest - (1 - top) * 0.15, q * 0.9 * sin(a));
        },
        64,
        12,
        moss,
        5,
        2,
      );
    });
  });
};

const spireWidth = (y: number) => 1.5 - 0.075 * y;

const obelisks = (m: Mason, slot: number) => {
  const inlay = (w0: number, w1: number, y0: number, y1: number) => {
    for (let side = 0; side < 4; side += 1) {
      m.put(0, 0, 0, side * quarter, () => {
        const d0 = w0 / 2 + 0.012;
        const d1 = w1 / 2 + 0.012;
        m.hewn(
          [
            new T.Vector3(-0.06, y0, d0 - 0.04),
            new T.Vector3(0.06, y0, d0 - 0.04),
            new T.Vector3(-0.05, y1, d1 - 0.04),
            new T.Vector3(0.05, y1, d1 - 0.04),
            new T.Vector3(-0.06, y0, d0),
            new T.Vector3(0.06, y0, d0),
            new T.Vector3(-0.05, y1, d1),
            new T.Vector3(0.05, y1, d1),
          ],
          rift,
          0.01,
        );
      });
    }
  };

  const spire = (from: number, to: number) => {
    taper(m, spireWidth(from), spireWidth(to), from, to, dusk, 0.09);
    inlay(spireWidth(from + 0.5), spireWidth(to - 0.5), from + 0.5, to - 0.5);
  };

  const foot = (r: number) => {
    plinth(m, r, 0.8, dusk);
    taper(m, r * 1.34, r * 1.28, 0.8, 1.1, brass, 0.05);
  };

  placeAt(m, slot, (r) => {
    foot(r);
    spire(1.1, 8.6);
    taper(m, 0.9, 0.02, 8.6, 9.7, brass, 0.02);
  });
  placeAt(m, slot + 1, (r) => {
    foot(r);
    spire(1.1, 4.3);
    m.put(
      0.16,
      0.95,
      0.1,
      0.34,
      () => {
        spire(4.4, 7.1);
      },
      0.05,
      0.09,
    );
    m.put(
      -0.1,
      1.9,
      0.2,
      -0.5,
      () => {
        spire(7.3, 8.6);
        taper(m, 0.9, 0.02, 8.6, 9.7, brass, 0.02);
      },
      -0.1,
      -0.12,
    );

    for (let i = 0; i < 7; i += 1) {
      const a = i * 2.4;
      const s = 0.14 + 0.2 * m.random();
      m.block(s * 1.5, s, s, dusk, {
        x: cos(a) * (0.7 + 0.35 * m.random()),
        y: 4.5 + i * 0.58,
        z: sin(a) * 0.8,
        turn: a,
        lean: a,
        bevel: 0.04,
        rough: 0.12,
      });
    }
  });
  placeAt(m, slot + 2, (r) => {
    for (const [x, z, h, w] of [
      [0, 0, 4.3, 0.52],
      [-0.56, 0.16, 3.1, 0.45],
      [0.5, 0.32, 2.3, 0.44],
      [0.36, -0.5, 3.4, 0.42],
      [-0.3, -0.58, 1.7, 0.42],
      [-0.1, 0.66, 1.2, 0.4],
    ] satisfies [number, number, number, number][]) {
      m.put(
        x * r,
        0,
        z * r,
        h,
        () => {
          faceted(
            m,
            [
              [w * r, -0.5],
              [w * r * 0.94, h - 0.08],
              [w * r * 0.84, h],
              [0, h + 0.06],
            ],
            6,
            dusk,
          );
        },
        z * 0.05,
        -x * 0.05,
      );
    }
  });
};

interface Stand {
  look: Look;
  wall: Look;
  spread: number;
  tiers: number;
  whole: (angle: number) => number;
}

const around = (m: Mason, r: number, angle: number, y: number, lay: () => void) => {
  m.put(r * sin(angle), y, r * cos(angle), angle, lay);
};

const seats = (m: Mason, { look, wall, spread, tiers, whole }: Stand) => {
  for (let i = -1; i < tiers; i += 1) {
    const r = 28.3 + 1.3 * i;
    const count = Math.round((2 * spread * r) / 2.7);
    const step = (2 * spread) / count;

    for (let k = 0; k < count; k += 1) {
      const angle = -spread + (k + 0.5) * step;
      const left = whole(angle) * tiers;
      const ragged = m.random();

      if (i >= 0 && i > left - ragged * 1.1) {
        continue;
      }

      const top = i < 0 ? 1.5 : 1.15 + 0.74 * (i + 1);
      const h = i < 0 ? 3 : 1.15;
      const loose = i > left - 2.2 ? 0.16 : 0.03;
      around(m, r, angle, top - h, () => {
        m.block(step * r * 0.992, h, i < 0 ? 0.8 : 1.36, i < 0 ? wall : look, {
          bevel: 0.06,
          rough: loose,
          lean: (m.random() - 0.5) * loose * 0.4,
        });

        if (i < 0) {
          m.block(step * r * 0.996, 0.26, 1.1, look, { y: h, bevel: 0.07, rough: 0.03 });
        }
      });
    }
  }
};

const rubble = (m: Mason, count: number, spread: number, near: number, far: number, look: Look) => {
  for (let i = 0; i < count; i += 1) {
    const angle = (m.random() - 0.5) * 2 * spread;
    const r = near + (far - near) * m.random();
    const s = 0.5 + 1.3 * m.random() ** 2;
    around(m, r, angle, 1 + max(0, r - 28) * 0.45 * m.random(), () => {
      m.block(s * 1.5, s * 0.8, s, look, {
        turn: m.random() * 6,
        lean: (m.random() - 0.5) * 0.9,
        bevel: 0.1,
        rough: 0.25 * s,
      });
    });
  }
};

const bay = (
  m: Mason,
  w: number,
  h: number,
  half: number,
  spring: number,
  look: Look,
  wall: Look,
) => {
  const deep = 1.2;
  const pier = (w - 2 * half) / 2;

  for (const side of [-1, 1]) {
    m.block(pier, spring, deep, wall, { x: side * (w / 2 - pier / 2), bevel: 0.03 });
  }

  const steps = 8;

  for (let i = 0; i < steps; i += 1) {
    const edge = (k: number) => {
      const a = PI - (k / steps) * PI;

      return [half * cos(a), spring + half * sin(a)] as const;
    };

    const [x0, y0] = edge(i);
    const [x1, y1] = edge(i + 1);
    const left = i === 0 ? -w / 2 : x0;
    const right = i === steps - 1 ? w / 2 : x1;
    const d = deep / 2;
    m.hewn(
      [
        new T.Vector3(left, i === 0 ? spring : y0, -d),
        new T.Vector3(right, i === steps - 1 ? spring : y1, -d),
        new T.Vector3(left, h, -d),
        new T.Vector3(right, h, -d),
        new T.Vector3(left, i === 0 ? spring : y0, d),
        new T.Vector3(right, i === steps - 1 ? spring : y1, d),
        new T.Vector3(left, h, d),
        new T.Vector3(right, h, d),
      ],
      wall,
      0,
    );
  }

  m.put(0, spring, -deep / 2 - 0.02, 0, () => {
    arch(m, half, 0.42, 0.24, 9, look, 0);
  });
  m.block(w * 0.996, 0.34, 1.6, look, { y: h, bevel: 0.07, rough: 0.03 });
};

const pilaster = (m: Mason, x: number, y: number, h: number, look: Look) => {
  m.put(x, y, -0.72, 0, () => {
    m.block(0.86, 0.3, 0.86, look, { bevel: 0.05 });
    m.turned(
      [
        [0.36, 0.3],
        [0.31, h - 0.4],
        [0.46, h - 0.14],
      ],
      14,
      look,
    );
    m.block(0.98, 0.2, 0.98, look, { y: h - 0.2, bevel: 0.05 });
  });
};

const grandstand = (m: Mason) => {
  const stand = {
    look: ivory,
    wall: ivoryWall,
    spread: 0.62,
    tiers: 7,
    whole: (a: number) => 1.25 - abs(a + 0.1) ** 3 * 4,
  };

  seats(m, stand);
  rubble(m, 16, 0.66, 28.5, 36, ivory);
  const r = 38;
  const width = 4.5;
  const count = 11;

  for (let i = 0; i < count; i += 1) {
    const angle = ((i - (count - 1) / 2) * width) / r;
    const upper = i > 1 && i < 8;

    if (i === count - 1) {
      continue;
    }

    around(m, r, angle, 5.4, () => {
      m.block(width, 7, 1.2, ivoryWall, { y: -7, bevel: 0.02 });
      bay(m, width, 5.9, 1.45, 3.3, ivory, ivoryWall);
      pilaster(m, -width / 2, 0, 5.9, ivory);

      if (upper) {
        m.put(0, 6.24, 0, 0, () => {
          bay(m, width, 4.6, 1.15, 2.5, ivory, ivoryWall);
          pilaster(m, -width / 2, 0, 4.6, ivory);
        });
      } else {
        m.block(1.6, 1.2, 1.2, ivory, { x: -1.3, y: 6.24, bevel: 0.1, rough: 0.35 });
      }

      if (i === 1) {
        m.block(1.3, 2.9, 1.2, ivoryWall, { x: 1.6, y: 6.2, bevel: 0.1, rough: 0.5 });
      }
    });
  }
};

const processional = (m: Mason) => {
  for (const side of [-1, 1]) {
    m.put(0, 0, 0, side * 0.43, () => {
      seats(m, {
        look: clay,
        wall: clayWall,
        spread: 0.24,
        tiers: 5,
        whole: (a) => 0.75 - side * a * 1.9,
      });
    });
  }

  for (let i = 0; i < 11; i += 1) {
    m.block(8.6 - i * 0.12, 0.42 + i * 0.36, 0.8, clay, {
      y: 0,
      z: 27.6 + i * 0.62,
      bevel: 0.05,
      rough: 0.05,
    });
  }

  m.put(0, 4, 36, 0, () => {
    for (const side of [-1, 1]) {
      m.block(4.2, 9.4, 4.4, clayWall, { x: side * 5.9, y: -3, bevel: 0.1 });
      m.block(4.7, 0.6, 4.9, clay, { x: side * 5.9, y: 6.4, bevel: 0.12 });
      m.block(4, side > 0 ? 3.4 : 5.4, 4.1, clayWall, {
        x: side * 5.9,
        y: 7,
        bevel: 0.1,
        rough: side > 0 ? 0.5 : 0,
      });

      if (side < 0) {
        m.block(4.6, 0.6, 4.7, clay, { x: side * 5.9, y: 12.4, bevel: 0.12 });
        m.block(1.2, 1, 1.2, clay, { x: side * 7.2, y: 13, bevel: 0.1, rough: 0.1 });
        m.block(1.2, 1, 1.2, clay, { x: side * 4.6, y: 13, bevel: 0.1, rough: 0.1 });
      }

      for (const x of [-1.5, 1.5]) {
        m.put(side * 5.9 + x, -3, -2.4, 0, () => {
          column(m, 0.5, 9.4, clay, { fine: 0.5 });
        });
      }
    }

    m.put(0, 5.2, 0, 0, () => {
      arch(m, 3.8, 1.3, 3.6, 17, clay);
    });

    for (let row = 0; row < 3; row += 1) {
      for (let i = 0; i < 4 - row; i += 1) {
        m.block(2, 0.9, 3.2, clay, {
          x: -3.2 + i * 2.05,
          y: 10.1 + row * 0.92,
          bevel: 0.08,
          rough: 0.14,
        });
      }
    }
  });
  rubble(m, 14, 0.6, 28.5, 33, clay);

  for (let i = 0; i < 6; i += 1) {
    m.block(5.6 - i * 0.3, 1.1, 3.4, clay, {
      x: sin(i * 2) * 0.6,
      y: 2.4 - i * 0.55 - (i > 3 ? 1.5 : 0),
      z: 42 + i * 4.1,
      turn: sin(i * 5) * 0.12 * i,
      lean: sin(i * 3) * 0.03 * i,
      bevel: 0.2,
      rough: 0.3,
    });
  }
};

const colossus = (m: Mason) => {
  seats(m, {
    look: moss,
    wall: mossWall,
    spread: 0.64,
    tiers: 6,
    whole: (a) => 0.2 + abs(a + 0.06) * 1.5,
  });
  rubble(m, 26, 0.5, 28.6, 35, moss);
  m.put(0, -9, 52, 0, () => {
    island(m, 11, 16, rock, 1.4);
    m.put(0, 0, 0, PI, () => {
      faceted(
        m,
        [
          [6.4, 0],
          [6.2, 3.4],
          [5.4, 3.6],
          [5.2, 7.4],
          [5.9, 7.9],
          [5.9, 8.6],
          [0, 8.6],
        ],
        8,
        mossWall,
        PI / 8,
      );
    });
    m.put(
      0,
      8.5,
      0,
      PI,
      () => {
        sentinel(m, moss, 0.8);
      },
      0,
      0,
      4.3,
    );
  });
};

const ringGate = (m: Mason) => {
  seats(m, {
    look: dusk,
    wall: duskWall,
    spread: 0.62,
    tiers: 4,
    whole: (a) => 0.35 + 0.5 * sin(a * 9 + 1),
  });
  rubble(m, 20, 0.62, 28.4, 33, dusk);
  m.put(
    0,
    11,
    42,
    0.12,
    () => {
      const count = 20;

      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * 2 * PI + 0.2;
        const loose = [2, 3, 4, 12].includes(i);
        const lift = loose ? 1.7 + 0.9 * (i % 3) : 0.12 * (i % 2);

        m.put(
          (9 + lift) * cos(a),
          (9 + lift) * sin(a),
          loose ? (i % 2) * 2 - 1 : 0,
          0,
          () => {
            m.block(1.7, 2.76, 2, dusk, { y: -1.38, bevel: 0.16, rough: 0.1 });

            if (!loose) {
              m.block(0.16, 1.9, 2.1, i % 2 ? brass : rift, { x: -0.5, y: -0.95, bevel: 0.03 });
            }
          },
          loose ? 0.4 : 0,
          a + (loose ? 0.35 : 0),
        );
      }
    },
    0.06,
    0.2,
  );
  m.put(0, -9, 46, 0, () => {
    island(m, 9, 13, rock, 1.3);
  });

  for (const side of [-1, 1]) {
    m.put(
      side * 9.5,
      0,
      33,
      side * 0.2,
      () => {
        taper(m, 2.2, 1.5, -1, side > 0 ? 7 : 12, dusk, 0.12);

        if (side < 0) {
          taper(m, 1.5, 0.05, 12, 13.8, brass, 0.03);
        }
      },
      0,
      side * -0.05,
    );
  }
};

const rim = (m: Mason) => {
  for (let q = 0; q < 4; q += 1) {
    m.put(0, 0, 0, q * quarter, () => {
      const look = [ivory, clay, moss, dusk][(q + 3) % 4] ?? ivory;

      for (let i = 0; i < 6; i += 1) {
        const angle = ((i - 2.5) * 2.3) / 27.6;
        const spilt = i === 2 || i === 3;
        around(m, 27.6, angle, spilt ? -1.2 : -0.9, () => {
          m.block(2.26, spilt ? 0.95 : 1.5, 1.3, look, { bevel: 0.1, rough: 0.12 });
        });
      }

      for (const side of [-1, 1]) {
        around(m, 27.5, side * 0.235, -1, () => {
          faceted(
            m,
            [
              [1.1, 0],
              [1.05, 2.6],
              [0.8, 2.8],
              [0.62, 3.6],
              [0.9, 4],
              [0, 4.02],
            ],
            8,
            look,
            PI / 8,
          );
          bowl(m, 4, 0.95);
        });
      }
    });
  }
};

const outlands = (m: Mason) => {
  const looks = [ivory, clay, moss, dusk];

  for (let i = 0; i < 9; i += 1) {
    const angle = i * 0.71 + 0.05 + m.random() * 0.2;
    const r = 62 + 34 * m.random();
    const size = 4 + 5 * m.random();
    const look = looks[i % 4] ?? ivory;
    around(m, r, angle, -13 + 19 * m.random(), () => {
      island(m, size, size * 1.9, rock);

      for (let k = 0; k < 3; k += 1) {
        const h = size * (0.7 + 0.9 * m.random());
        m.put((k - 1) * size * 0.45, 0, sin(k * 4) * size * 0.25, 0, () => {
          if (k === floor(i % 3)) {
            bay(m, size * 0.5, h, size * 0.14, h * 0.55, look, look);
          } else {
            m.turned(
              [
                [size * 0.1, 0],
                [size * 0.08, h],
                [size * 0.12, h + 0.3],
                [0, h + 0.4],
              ],
              10,
              look,
            );
          }
        });
      }
    });
  }
};

/** Every stone that does not move, in one geometry. The pillars come first, then what lies around the floor. */
export const ruins = () => {
  const m = mason(7);

  for (const [q, raise] of [colonnade, gate, watch, obelisks].entries()) {
    raise(m, 5 + q * 3, quarter * (q + 0.5));
  }

  for (const [q, raise] of [grandstand, processional, colossus, ringGate].entries()) {
    m.put(0, 0, 0, quarter * (q + 0.5), () => {
      raise(m);
    });
  }

  rim(m);
  outlands(m);

  return m.finish();
};

const strays = [0, 0.02, 0.08, 0.16];

const bands = [
  { to: 16, count: 4, shadow: 2 },
  { to: 30, count: 8, shadow: 2 },
  { to: 62, count: 8, shadow: 3 },
  { to: Infinity, count: 4, shadow: -1 },
] as const;

const split = (geometry: T.BufferGeometry) => {
  const { array } = geometry.getIndex() ?? { array: [] };
  const position = geometry.getAttribute("position");

  const wedges = bands.map(({ count, shadow }) =>
    Array.from({ length: count }, () => ({ corners: new Array<number>(), shadow })),
  );

  for (let i = 0; i < array.length; i += 3) {
    const corners = [array[i] ?? 0, array[i + 1] ?? 0, array[i + 2] ?? 0];
    const x = corners.reduce((sum, c) => sum + position.getX(c), 0) / 3;
    const z = corners.reduce((sum, c) => sum + position.getZ(c), 0) / 3;
    const band = wedges[bands.findIndex(({ to }) => Math.hypot(x, z) < to)] ?? [];
    const turn = (Math.atan2(x, z) / PI + 1) / 2;
    band[floor(turn * band.length) % band.length]?.corners.push(...corners);
  }

  return wedges.flat().filter(({ corners }) => corners.length > 0);
};

const dressed = (geometry: T.BufferGeometry, index: number[]) => {
  const part = new T.BufferGeometry();

  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    part.setAttribute(name, attribute);
  }

  return part.setIndex(index);
};

/**
 * Puts the ruins up with the sun on them. On `low` they stand in wedges: one that is out of view
 * is left out, and the farther one is from the camera, the fewer triangles it has.
 */
export const raise = (geometry: T.BufferGeometry, material: T.Material, low: boolean) => {
  const group = new T.Group();

  const stand = (stones: T.BufferGeometry) => {
    const mesh = new T.Mesh(stones, material);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);

    return mesh;
  };

  if (!low) {
    const whole = stand(geometry);
    whole.castShadow = true;
    whole.receiveShadow = true;

    return group;
  }

  const simplify = simplifier(geometry, "grain", 1, 0.02);
  const position = geometry.getAttribute("position");
  const corner = new T.Vector3();
  const dark: number[] = [];

  for (const { corners, shadow } of split(geometry)) {
    const box = new T.Box3();
    const index: number[] = [];
    const starts = [0];
    let indices: Uint32Array = Uint32Array.from(corners);

    for (const i of indices) {
      box.expandByPoint(corner.fromBufferAttribute(position, i));
    }

    for (const [level, stray] of strays.entries()) {
      indices = stray > 0 ? simplify(indices, stray, level === 3) : indices;

      for (const i of indices) {
        index.push(i);

        if (level === shadow) {
          dark.push(i);
        }
      }

      starts.push(index.length);
    }

    const wedge = dressed(geometry, index);
    wedge.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const mesh = stand(wedge);
    mesh.receiveShadow = true;

    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      const away = box.distanceToPoint(corner.setFromMatrixPosition(camera.matrixWorld));
      const level = Number(away > 9) + Number(away > 26);
      const start = starts[level] ?? 0;
      wedge.setDrawRange(start, (starts[level + 1] ?? start) - start);
    };
  }

  const caster = stand(dressed(geometry, dark));
  caster.castShadow = true;
  caster.layers.set(silhouetteLayer);

  return group;
};
