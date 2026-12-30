import { GRAIN } from "./pixels.ts";
import type { Ramp, TeamRamp } from "./pixels.ts";
import { Sculpt } from "./sculpt.ts";
import type { Point, Shade } from "./sculpt.ts";

export const JOINT = {
  body: 0,
  head: 1,
  right: 2,
  left: 3,
  rightFoot: 4,
  leftFoot: 5,
  crest: 6,
  flame: 7,
} as const;

export type Style = "slash" | "shoot" | "throw" | "hop" | "slam";

export interface Figure {
  /** Drawn pixels from the feet to the top of the head, as on the original sheet. */
  tall: number;
  style: Style;
  /** Where the hands, feet and head turn, in drawn pixels. The front is +z. */
  rest: { right: Point; left: Point; foot: Point; head: Point; crest: Point };
  /** How the weapon hand is held at ease: pitch forward, then roll outward. */
  hold: readonly [pitch: number, roll: number];
  stride: number;
  geometry: ReturnType<Sculpt["finish"]>;
}

type Side = "blue" | "red";

const { body, head, right, left, rightFoot, leftFoot, crest, flame } = JOINT;
const TAU = Math.PI * 2;

const turnOf = (u: number) => (u - 0.5) * TAU;

const legs = (s: Sculpt, x: number, length: number, ramp: Ramp = "ink", thick = 1.3) => {
  for (const [joint, side, group] of [
    [rightFoot, -1, 6],
    [leftFoot, 1, 7],
  ] as const) {
    s.with(joint, group).rod(
      [
        [side * x * -0.25, length, 0],
        [0, length * 0.4, 0],
        [0, 1.2, 0.4],
        [0, 1.2, 4],
      ],
      [thick, thick, thick, thick * 0.9],
      ramp,
      6,
    );
  }
};

const fist = (s: Sculpt, joint: number, ramp: Ramp, r = 4) =>
  s.with(joint, joint === right ? 4 : 5).ball(0, 0, 0, [r, r, r], ramp, 9);

const plume = (s: Sculpt, cloth: Ramp, points: readonly Point[], radii: readonly number[]) =>
  s.with(crest, 3, GRAIN.brush).rod(points, radii, cloth, 9, 4);

const SHIELD = [
  "RRRRRRRRRRR",
  "RTTTTTWWWWR",
  "RTTTTTWWWWR",
  "RTTTTTWWWWR",
  "RTTTTTWWWWR",
  "RTTTTTWWWWR",
  "RTTTTTWWWWR",
  "RWWWWTTTTTR",
  "RWWWWTTTTTR",
  "RWWWWTTTTTR",
  "RWWWWTTTTTR",
  ".RWWWTTTTR.",
  ".RWWWTTTTR.",
  "..RWWTTTR..",
  "...RWTTR...",
  "....RRR....",
] as const;

const SWORD = [
  "..L..",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  "GGGGG",
  "GGGGG",
  "..H..",
  "..H..",
  "..H..",
] as const;

const slit = (u: number, y: number) => {
  const across = Math.abs(turnOf(u)) * 16;
  const down = Math.abs(y - 43) * 0.8;

  return (
    Math.sqrt(across / 14) + Math.sqrt(down / 13) < 1 ||
    across + down < 5 ||
    (down < 1 && across < 17)
  );
};

const warrior = (s: Sculpt, cloth: Ramp, deep: Ramp) => {
  legs(s, 7, 9);
  s.with(body, 1, GRAIN.brush).ball(0, 17, 0, [14, 11.5, 12.5], (_u, v) =>
    v < 0.32 ? deep : cloth,
  );

  s.with(head, 2, GRAIN.brush).sheet(
    (u, v) => {
      const a = turnOf(u);
      const chin = 27 - 7 * Math.max(0, Math.cos(a)) ** 5;
      const y = chin + (59 - chin) * v;
      const r = 17 * (1 - Math.abs((y - 39) / 27) ** 3.4) ** 0.6;

      return [r * Math.sin(a), y, r * Math.cos(a)];
    },
    52,
    30,
    (u, v) => {
      const chin = 27 - 7 * Math.max(0, Math.cos(turnOf(u))) ** 5;

      return slit(u, chin + (59 - chin) * v) ? "ink" : "pale";
    },
    [104, 36],
  );

  s.with(head, 2, GRAIN.bright).lathe(
    0,
    0,
    [
      [12.6, 57.5],
      [11.8, 61],
      [0, 61],
    ],
    "white",
    18,
  );

  plume(
    s,
    cloth,
    [
      [0, 0, 1],
      [0, 9, 3],
      [0, 18, -2],
      [0, 21, -11],
      [0, 15, -19],
      [0, 8, -18],
      [0, 7, -13],
    ],
    [4.5, 7, 8.5, 8.5, 7.5, 5, 2.5],
  );

  fist(s, right, "skin");
  s.with(right, 8)
    .set(0, -7, 0)
    .slab(SWORD, { D: "skin", G: cloth, H: deep, L: "white" }, 2.6, 3.4);
  fist(s, left, "skin");
  s.with(left, 9).set(4, -18, 3, 0, 0.72).slab(SHIELD, { R: "skin", T: cloth, W: "pale" }, 2.2, 4);
};

const BOW: readonly Point[] = [
  [0, -25, -5],
  [0, -21, 1],
  [0, -11, 3],
  [0, 0, 0],
  [0, 11, 3],
  [0, 21, 1],
  [0, 25, -5],
];

const archer = (s: Sculpt, cloth: Ramp, deep: Ramp) => {
  legs(s, 8, 9);
  s.with(body, 1, GRAIN.brush).ball(0, 17, 0, [15.5, 10.5, 13.5], (_u, v) =>
    v < 0.3 ? deep : cloth,
  );

  s.with(head, 1, GRAIN.flat).lathe(
    0,
    0,
    [
      [10, 25],
      [19, 28.5],
    ],
    "ink",
    18,
  );

  s.with(head, 2, GRAIN.brush).lathe(
    0,
    0,
    [
      [19, 27.5],
      [22, 30],
      [21.5, 33],
      [16.5, 36],
    ],
    "pale",
    26,
  );

  s.with(head, 3, GRAIN.brush).lathe(
    0,
    0,
    [
      [16.8, 34],
      [16.4, 41],
      [14, 48],
      [9, 53],
      [0, 55],
    ],
    (u) => (Math.abs(((u * 5) % 1) - 0.5) < 0.035 ? "ink" : "pale"),
    60,
    1,
    3,
  );

  plume(
    s,
    cloth,
    [
      [0, -2, 0],
      [0, 6, 2],
      [0, 12, -3],
      [0, 10, -10],
      [0, 7, -15],
      [0, 13, -20],
    ],
    [2.5, 4.5, 5.5, 5, 4.5, 2],
  );

  fist(s, right, "skin");
  fist(s, left, "skin");
  s.with(left, 8, GRAIN.brush).rod(BOW, [1.4, 2, 3, 2.6, 3, 2, 1.4], cloth, 7, 3);
  s.with(left, 0, GRAIN.bright).rod(
    [
      [0, -24, -6],
      [0, 0, -7],
      [0, 24, -6],
    ],
    [0.55, 0.55, 0.55],
    "white",
    4,
  );
};

const HAMMER = [".LLLLLL.", "LLLLLLLL", "LLLLLLLL", "DLLLLLLD", "DDDDDDDD", ".DDDDDD."] as const;

const pawn = (s: Sculpt, cloth: Ramp, deep: Ramp) => {
  legs(s, 7, 8);
  s.with(body, 1, GRAIN.brush).ball(0, 14, 0, [13.5, 9.5, 11.5], (_u, v) =>
    v < 0.3 ? deep : cloth,
  );
  s.with(head, 1, GRAIN.flat).ball(0, 23, 0, [13, 7, 12], "ink", 12);

  s.with(head, 2, GRAIN.brush).sheet(
    (u, v) => {
      const a = turnOf(u);
      const lock = Math.abs(((u * 11 + 0.5) % 1) - 0.5) * 2;
      const part = Math.max(0, 1 - Math.abs(a) * 3.2);
      const hem = 23 + 4.5 * lock ** 2 + 5 * part;
      const y = 53 - (53 - hem) * (1 - v) ** 1.25;
      const k = (y - 24) / 29;
      const dome = k > 0 ? 16 * Math.sqrt(Math.max(0, 1 - k ** 2.6)) : 16;
      const flare = y < 34 ? (34 - y) * 0.5 : 0;
      const r = dome + flare;

      return [r * Math.sin(a), y, r * 0.96 * Math.cos(a)];
    },
    66,
    16,
    "hair",
    [104, 36],
  );

  fist(s, right, "skin", 4);
  fist(s, left, "skin", 4);
  s.with(right, 8).rod(
    [
      [0, -7, 0],
      [0, 6, 0],
      [0, 17, 0],
    ],
    [1.8, 1.8, 1.8],
    "stick",
    6,
  );
  s.with(right, 9)
    .set(0, 14, 0, 0, Math.PI / 2)
    .slab(HAMMER, { D: "skin", L: "pale" }, 1.9, 9);
};

const fire = (s: Sculpt, size: number) =>
  s.with(flame, 0, GRAIN.fire).rod(
    [
      [0, -2, 0],
      [0, 5 * size, 1],
      [0, 12 * size, -1],
      [0, 20 * size, -4],
    ],
    [3 * size, 5.8 * size, 4.4 * size, 0.6],
    "flame",
    12,
    4,
  );

const ears = (s: Sculpt, y: number, reach: number, ramp: Ramp) => {
  for (const side of [-1, 1]) {
    s.with(head, 8).rod(
      [
        [side * 9, y, 1],
        [side * (9 + reach * 0.6), y + 3, 0],
        [side * (9 + reach), y + 11, -2],
      ],
      [4, 3, 0.4],
      ramp,
      7,
    );
  }
};

const hood = (u: number, v: number, cloth: Ramp, deep: Ramp) => {
  if (Math.abs(turnOf(u)) < 0.95 && v > 0.06 && v < 0.36) {
    return null;
  }

  return Math.sin(v * 34 + u * 4) > 0.86 ? deep : cloth;
};

const torch = (s: Sculpt, cloth: Ramp, deep: Ramp) => {
  legs(s, 8, 9);
  s.with(body, 1, GRAIN.brush).lathe(
    0,
    0,
    [
      [16, 8],
      [16.5, 14],
      [15.5, 22],
      [14, 32],
    ],
    (_u, v) => (v < 0.2 ? deep : cloth),
    22,
    0.86,
    3,
  );
  s.with(body, 9).lathe(
    0,
    0,
    [
      [17.2, 16],
      [17.2, 20],
    ],
    "stick",
    20,
    0.88,
  );
  s.with(body, 9).set(6, 13, 14.6).box(5, 6, 3, "stick");

  s.with(head, 2, GRAIN.brush).lathe(
    0,
    0,
    [
      [14.5, 29],
      [16, 36],
      [15, 43],
      [11, 51],
      [5, 60],
      [0, 66],
    ],
    (u, v) => hood(u, v, cloth, deep),
    34,
    1,
    4,
  );
  s.with(head, 10, GRAIN.dark).ball(0, 37, 2, [13, 9, 11.5], "moss", 12);
  s.with(head, 11).rod(
    [
      [0, 41, 11],
      [0, 40, 18],
      [0, 36, 25],
      [0, 30, 29],
    ],
    [5, 4.4, 3, 0.8],
    "goblin",
    8,
  );
  ears(s, 44, 12, "goblin");

  fist(s, right, "goblin", 4.4);
  fist(s, left, "goblin", 4.4);
  s.with(right, 12).rod(
    [
      [0, -10, 0],
      [0, 4, 0],
      [0, 17, 0],
    ],
    [2.2, 2.2, 2.6],
    "stick",
    7,
  );
  s.with(right, 13).lathe(
    0,
    0,
    [
      [3, 15],
      [5, 19],
      [4.4, 24],
      [0, 25],
    ],
    "pale",
    10,
  );
  fire(s, 1);
};

const stick = (s: Sculpt, x: number, y: number, z: number, lean: number) => {
  s.set(x, y, z, 0, 0, lean).rod(
    [
      [0, 0, 0],
      [0, 6, 0],
      [0, 13, 0],
    ],
    [2.9, 2.9, 2.9],
    "dynamite",
    8,
    2,
  );
  s.ball(0, 13, 0, [2.9, 1.2, 2.9], "dynamite", 8);
  s.rod(
    [
      [0, 13, 0],
      [0.6, 16, 0],
      [1.6, 18, 0],
    ],
    [0.9, 0.9, 0.7],
    "pale",
    5,
    2,
  );
};

const tnt = (s: Sculpt, cloth: Ramp, deep: Ramp) => {
  legs(s, 8, 9);
  s.with(body, 1, GRAIN.brush).ball(0, 18, 2, [14, 11, 12], "moss", 14);
  s.with(body, 9, GRAIN.plank).lathe(
    0,
    -14,
    [
      [9, 9],
      [12, 15],
      [12.5, 24],
      [11, 30],
    ],
    (_u, v) => (v > 0.86 || v < 0.14 ? "skin" : cloth),
    20,
    0.86,
    4,
  );

  for (const [i, [x, z, lean]] of (
    [
      [-7, -11, 0.2],
      [0, -10, 0.02],
      [7, -11, -0.2],
      [-4, -17, 0.12],
      [4, -17, -0.12],
    ] as const
  ).entries()) {
    s.with(body, 10 + (i % 2));
    stick(s, x, 26, z, lean);
  }

  s.with(head, 2).ball(0, 35, 3, [14, 11, 12], (_u, v) => (v < 0.4 ? "moss" : "goblin"), 16);
  s.with(head, 9, GRAIN.brush).lathe(
    0,
    2,
    [
      [14, 30],
      [14.4, 27],
      [12, 23],
    ],
    deep,
    18,
  );

  for (const side of [-1, 1]) {
    s.with(head, 8)
      .set(side * 6.6, 38, 12)
      .ball(0, 0, 0, [6.4, 6.4, 3.6], "white", 12);
    s.with(head, 8, GRAIN.bright)
      .set(side * 6.2, 37.6, 14)
      .ball(0, 0, 0, [3.6, 3.6, 2.6], "yolk", 10);
  }

  s.with(head, 11).rod(
    [
      [0, 33, 14],
      [0, 31.5, 20],
      [0, 28, 25],
    ],
    [4, 3, 0.7],
    "goblin",
    8,
  );
  ears(s, 37, 11, "goblin");
  fist(s, left, "goblin", 4.4);
  fist(s, right, "goblin", 4.4);
  s.with(right, 12);
  stick(s, 0, -4, 0, 0);
  s.with(flame, 0, GRAIN.fire).ball(1.6, 1, 0, [3.4, 4.6, 3.4], "flame", 10);
};

const LETTERS = ["TTT.N..N.TTT", ".T..NN.N..T.", ".T..N.NN..T.", ".T..N..N..T."] as const;

const girth = (y: number) => 20.5 - ((y - 21) / 12) ** 2 * 3.6;

const barrel = (s: Sculpt, cloth: Ramp, deep: Ramp) => {
  legs(s, 8, 9);

  const staves: Shade = (u, v) => {
    const y = 8 + 26 * v;

    if (Math.abs(y - 13) < 1.7 || Math.abs(y - 29) < 1.7) {
      return "pale";
    }

    const across = Math.floor(turnOf(u) * 7.4 + 6);
    const down = Math.floor((26 - y) / 2.4);
    const letter = LETTERS[down]?.[across];

    return letter !== undefined && letter !== "." ? "white" : cloth;
  };

  s.with(body, 1, GRAIN.plank).sheet(
    (u, v) => {
      const y = 8 + 26 * v;
      const r = girth(y);

      return [r * Math.sin(turnOf(u)), y, r * Math.cos(turnOf(u))];
    },
    56,
    22,
    staves,
    [128, 26],
  );
  s.with(body, 1, GRAIN.flat).lathe(
    0,
    0,
    [
      [16, 33],
      [15, 40],
      [0, 40],
    ],
    "ink",
    18,
  );

  for (const side of [-1, 1]) {
    s.with(body, 2)
      .set(side * 5.4, 38.5, 13.6)
      .ball(0, 0, 0, [3.4, 3.2, 2], "white", 9);
    s.with(body, 0)
      .set(side * 5, 38.4, 15.4)
      .ball(0, 0, 0, [1.2, 1.5, 0.9], "ink", 7);
  }

  s.with(crest, 3, GRAIN.plank).lathe(
    0,
    0,
    [
      [17.6, 0],
      [18.4, 2.5],
      [16, 6],
      [9, 9],
      [0, 10],
    ],
    (_u, v) => (v < 0.2 ? deep : cloth),
    24,
    1,
    2,
  );
  s.with(crest, 4).rod(
    [
      [0, 8, 0],
      [-2, 14, 0],
      [3, 19, 0],
      [0, 25, 0],
    ],
    [2.6, 2.4, 2.4, 2],
    "pale",
    7,
    3,
  );
  s.with(flame, 0, GRAIN.fire).ball(0, 1, 0, [3.4, 4.6, 3.4], "flame", 10);
  fist(s, right, cloth, 3.2);
  fist(s, left, cloth, 3.2);
};

const BLADE = [
  "..L..",
  ".LLD.",
  "LLLDD",
  "LLLDD",
  "LLLDD",
  "LLLDD",
  "LLLDD",
  "LLLDD",
  ".LLD.",
  ".LLD.",
  ".LLD.",
  "HHHHHHH",
  "HHHHHHH",
  "...H...",
  "...H...",
] as const;

const RIM: readonly Ramp[] = ["bark", "stick", "bone"];

const bands: Shade = (_u, v) => RIM[Number(v >= 0.4) + Number(v >= 0.62)] ?? "bone";

const skull = (s: Sculpt) => {
  legs(s, 6, 14, "bone", 1.7);
  s.with(body, 1).rod(
    [
      [0, 12, 0],
      [0, 20, -1],
      [0, 30, 0],
    ],
    [2.2, 2, 2.2],
    "bone",
    6,
  );
  s.with(body, 2).ball(0, 14, 0, [7.5, 3.2, 5], "bone", 12);

  for (const y of [20, 24.5, 29]) {
    s.with(body, 2).rod(
      [
        [0, y, -4.5],
        [-8, y, -1],
        [-6, y - 1.4, 5],
        [0, y - 1.8, 6.4],
        [6, y - 1.4, 5],
        [8, y, -1],
        [0, y, -4.5],
      ],
      [1.4, 1.4, 1.4],
      "bone",
      5,
    );
  }

  s.with(head, 3).ball(0, 46, 0, [17, 15.5, 16], "bone", 20);
  s.with(head, 3).ball(0, 35, 6, [9.5, 5, 8], "bone", 12);

  for (const side of [-1, 1]) {
    s.with(head, 0)
      .set(side * 6.4, 45, 12.6)
      .ball(0, 0, 0, [5, 6.4, 3.8], "ink", 10);
    s.with(head, 0, GRAIN.bright)
      .set(side * 6, 44.6, 15.9)
      .ball(0, 0, 0, [1.5, 1.5, 1], "socket", 6);
    s.with(head, 0)
      .set(side * 2, 33, 13.4)
      .box(1.2, 3.6, 1.6, "ink");
  }

  s.with(head, 0).ball(0, 38, 14.4, [1.5, 1.8, 1.2], "ink", 6);
  fist(s, right, "bone", 3.6);
  fist(s, left, "bone", 3.6);
  s.with(right, 8).set(0, -5, 0).slab(BLADE, { D: "rock", H: "bark", L: "steel" }, 2.2, 3);
  s.with(left, 9)
    .set(3, 0, 5, Math.PI / 2, 0.5)
    .lathe(
      0,
      0,
      [
        [13, -1.6],
        [13.6, 1],
        [11, 2.6],
        [4.4, 3.4],
        [4, 5.6],
        [0, 6],
      ],
      bands,
      20,
      1,
      2,
    );
};

const spotted: Shade = (u, v) => {
  if (v < 0.36) {
    return "belly";
  }

  const spot = [
    [0.12, 0.66],
    [0.26, 0.56],
    [0.72, 0.62],
    [0.86, 0.7],
    [0.34, 0.74],
    [0.64, 0.5],
  ].some(([x = 0, y = 0]) => Math.hypot((u - x) * 2.4, v - y) < 0.075);

  return spot ? "spot" : "fur";
};

const gnoll = (s: Sculpt) => {
  legs(s, 8, 13, "mane", 2.3);

  s.with(body, 1).ball(0, 28, -4, [15, 17, 18], spotted, 26);
  s.with(body, 2, GRAIN.brush).rod(
    [
      [0, 40, -20],
      [0, 50, -13],
      [0, 56, -2],
      [0, 60, 9],
    ],
    [5, 10.5, 11.5, 4],
    "mane",
    12,
    4,
  );
  s.with(head, 3).ball(0, 43, 8, [11.5, 10, 11.5], "fur", 16);
  s.with(head, 3).rod(
    [
      [0, 40, 14],
      [0, 38, 21],
      [0, 36, 27],
    ],
    [7, 5.4, 4],
    "belly",
    10,
  );
  s.with(head, 8).ball(0, 38.5, 29, [3.6, 3, 2.6], "spot", 8);

  for (const side of [-1, 1]) {
    s.with(head, 9)
      .set(side * 9, 52, 5)
      .ball(0, 0, 0, [3.6, 5, 2.4], "belly", 9);
    s.with(head, 10, GRAIN.bright)
      .set(side * 6, 45.6, 17)
      .ball(0, 0, 0, [2.8, 2.4, 2], "white", 8);
    s.with(head, 0, GRAIN.bright)
      .set(side * 3, 32, 25)
      .ball(0, 0, 0, [1, 2.4, 1], "white", 6);
  }

  s.with(crest, 11, GRAIN.brush).rod(
    [
      [0, 0, 2],
      [0, -2, -10],
      [0, 6, -18],
      [0, 17, -17],
    ],
    [3, 3.4, 5, 2],
    "mane",
    8,
  );
  fist(s, right, "mane", 4.6);
  fist(s, left, "mane", 4.6);
  s.with(right, 12).rod(
    [
      [0, -10, 0],
      [0, 4, 0],
      [0, 20, 0],
    ],
    [2.4, 2.2, 2.4],
    "pale",
    7,
  );

  for (const [y, z] of [
    [-11, -2.6],
    [-11, 2.6],
    [21, -2.8],
    [21, 2.8],
  ] as const) {
    s.with(right, 12).ball(0, y, z, [3, 3.4, 3.4], "pale", 8);
  }
};

const minotaur = (s: Sculpt) => {
  legs(s, 14, 20, "hoof", 5);
  s.with(body, 1, GRAIN.brush).ball(
    0,
    45,
    -2,
    [30, 28, 24],
    (_u, v) => (v < 0.24 ? "hoof" : "hide"),
    22,
  );
  s.with(body, 9, GRAIN.brush).ball(0, 62, -6, [35, 15, 20], "hide", 18);
  s.with(body, 10, GRAIN.brush).ball(0, 47, 17, [14, 14, 9], "hoof", 14);

  for (const [x, y, z, tilt] of [
    [-30, 70, -2, 0.7],
    [30, 70, -2, -0.7],
    [-20, 76, -10, 0.35],
    [20, 76, -10, -0.35],
    [-27, 58, -20, 0.9],
    [27, 58, -20, -0.9],
  ] as const) {
    s.with(body, 9, GRAIN.brush)
      .set(x, y, z, -0.3, 0, tilt)
      .rod(
        [
          [0, -6, 0],
          [0, 3, 0],
          [0, 13, -2],
        ],
        [8, 6, 0.6],
        "hide",
        8,
      );
  }

  s.with(head, 2, GRAIN.brush).ball(0, 68, 14, [17, 18, 17], "hide", 18);
  s.with(head, 3).ball(0, 56, 28, [10.5, 8.5, 8], "hoof", 12);
  s.with(head, 8).ball(0, 59, 34.5, [6.5, 4, 3], "spot", 10);
  s.with(head, 11, GRAIN.bright)
    .set(0, 51, 36, Math.PI / 2)
    .lathe(
      0,
      0,
      [
        [5.6, -1.4],
        [6.8, 0],
        [5.6, 1.4],
        [4.2, 0],
        [5.6, -1.4],
      ],
      "gold",
      16,
    );
  s.with(head, 9, GRAIN.brush).rod(
    [
      [0, 82, 24],
      [0, 88, 12],
      [0, 82, 0],
    ],
    [4, 8, 5],
    "hide",
    8,
  );

  for (const side of [-1, 1]) {
    s.with(head, 12).rod(
      [
        [side * 13, 78, 14],
        [side * 24, 80, 14],
        [side * 30, 90, 16],
        [side * 27, 102, 19],
      ],
      [5, 5, 3.8, 0.8],
      "horn",
      9,
    );
    s.with(head, 0, GRAIN.bright)
      .set(side * 7.5, 68, 29.5)
      .ball(0, 0, 0, [2.8, 2, 1.6], "white", 7);
    s.with(head, 13)
      .set(side * 18, 68, 9)
      .ball(0, 0, 0, [7, 4, 3], "hide", 8);
  }

  for (const joint of [right, left]) {
    s.with(joint, joint === right ? 4 : 5, GRAIN.brush).ball(0, 0, 0, [9, 9, 9], "hide", 12);
    s.with(joint, joint === right ? 4 : 5, GRAIN.brush).ball(0, 12, -5, [10, 11, 10], "hide", 12);
  }

  s.with(right, 12).rod(
    [
      [0, -18, 4],
      [0, 20, 4],
      [0, 52, 4],
    ],
    [3, 3, 3],
    "bark",
    8,
  );
  s.with(right, 13, GRAIN.brush).set(0, 40, 4).box(27, 25, 42, "steel");
};

const REST = {
  crest: [0, 0, 0],
  foot: [6.5, 0, 0],
  head: [0, 24, 0],
  left: [18, 16, 5],
  right: [-18, 16, 5],
} satisfies Figure["rest"];

const SPECS = {
  archer: {
    build: archer,
    hold: [0, 0],
    rest: { ...REST, crest: [0, 54, -2], left: [20, 16, 7], right: [-19, 15, 4] },
    stride: 9,
    style: "shoot",
    tall: 73,
  },
  barrel: {
    build: barrel,
    hold: [0, 0],
    rest: { ...REST, crest: [0, 42, 0], left: [21, 18, 3], right: [-21, 18, 3] },
    stride: 8,
    style: "hop",
    tall: 67,
  },
  gnoll: {
    build: gnoll,
    hold: [0.35, 0.1],
    rest: {
      ...REST,
      crest: [0, 26, -20],
      foot: [8, 0, 0],
      head: [0, 38, 4],
      left: [13, 20, 15],
      right: [-13, 22, 17],
    },
    stride: 11,
    style: "slash",
    tall: 70,
  },
  minotaur: {
    build: minotaur,
    hold: [-0.35, 0.3],
    rest: {
      ...REST,
      foot: [14, 0, 0],
      head: [0, 58, 6],
      left: [34, 34, 12],
      right: [-36, 36, 12],
    },
    stride: 13,
    style: "slam",
    tall: 100,
  },
  pawn: {
    build: pawn,
    hold: [0.3, 0.25],
    rest: { ...REST, head: [0, 20, 0], left: [17, 13, 4], right: [-17, 13, 4] },
    stride: 9,
    style: "slash",
    tall: 53,
  },
  skull: {
    build: skull,
    hold: [0.15, 0.25],
    rest: { ...REST, head: [0, 31, 0], left: [15, 22, 6], right: [-17, 20, 4] },
    stride: 9,
    style: "slash",
    tall: 62,
  },
  tnt: {
    build: tnt,
    hold: [0.3, 0.2],
    rest: { ...REST, left: [16, 17, 8], right: [-18, 18, 8] },
    stride: 9,
    style: "throw",
    tall: 58,
  },
  torch: {
    build: torch,
    hold: [0.15, 0.3],
    rest: { ...REST, head: [0, 28, 0], left: [19, 18, 4], right: [-20, 20, 4] },
    stride: 9,
    style: "slash",
    tall: 68,
  },
  warrior: {
    build: warrior,
    hold: [0.45, 0.35],
    rest: { ...REST, crest: [0, 59, 0], left: [17, 17, 5], right: [-19, 16, 6] },
    stride: 9,
    style: "slash",
    tall: 86,
  },
} satisfies Record<
  string,
  Omit<Figure, "geometry"> & { build: (s: Sculpt, cloth: Ramp, deep: Ramp) => void }
>;

const teamed = (side: Side, part: TeamRamp) => `${side}${part}` satisfies Ramp;
const cache = new Map<string, Figure>();

const isKind = (kind: string): kind is keyof typeof SPECS => kind in SPECS;

/** The model behind an animation key such as `u-warrior-blue` or `e-gnoll`. */
export const figureFor = (key: string) => {
  const known = cache.get(key);

  if (known) {
    return known;
  }

  const [, kind = "", tint] = key.split("-");
  const { build, ...spec } = SPECS[isKind(kind) ? kind : "pawn"];
  const side = tint === "red" ? "red" : "blue";
  const sculpt = new Sculpt();
  build(sculpt, teamed(side, "Cloth"), teamed(side, "Deep"));
  const figure: Figure = { ...spec, geometry: sculpt.finish() };
  cache.set(key, figure);

  return figure;
};
