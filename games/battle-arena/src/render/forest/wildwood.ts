import * as THREE from "three";
import { hash2 } from "../../data/hash.ts";
import { CAMPS, DELIVERY_PADS, isGolemCamp, OBSTACLES, SPAWNS, TENTS } from "../../data/map.ts";
import {
  bedHeight,
  floorAt,
  readField,
  riverField,
  smoothField,
  surfaceHeight,
  terrainHeight,
  TILES,
  WATER_Y,
} from "../../data/terrain.ts";
import {
  GRID_HALF,
  GRID_N,
  isBlocked,
  TILE,
  tileCenter,
  tileCoord,
  tileIndex,
} from "../../data/tiles.ts";
import { clay } from "./clay.ts";
import type { Piece, Planter } from "./planter.ts";
import {
  boulder,
  flower,
  fringe,
  hedgeBlock,
  lilyPad,
  log,
  mushroom,
  paint,
  pebble,
  pine,
  reeds,
  roundTree,
  softBox,
  starBush,
  tuft,
} from "./shapes.ts";

const TAU = Math.PI * 2;
const BLOSSOM_NEAR = 13;
const GREENS = [0xff_ff_ff, 0xd8_f0_c0, 0xf4_f0_a0, 0xc0_e8_d0].map((c) => new THREE.Color(c));

const BLOSSOM = [0xff_8c_b4, 0xff_a8_a0, 0xff_c0_d0].map((c) =>
  new THREE.Color(c).multiplyScalar(1.5),
);

const PETALS = [0xff_ff_ff, 0xff_d2_4a, 0xff_7f_a8, 0x9a_b8_ff].map((c) => new THREE.Color(c));
const TINT = new THREE.Color();

const pickOf = <T>(list: readonly T[], k: number) =>
  list[Math.floor(k * list.length) % list.length];

export const forestPieces = (coarse: boolean) => {
  const leaves = clay(
    0xff_ff_ff,
    {
      depth: 0.72,
      drift: 0.28,
      fade: true,
      glow: 0.35,
      pits: 0.34,
      relief: "leaf",
      size: 1.15,
      sway: 0.016,
    },
    { roughness: 0.9, vertexColors: true },
  );

  const blades = clay(
    0xff_ff_ff,
    { depth: 0.2, glow: 0.3, pits: 0.05, relief: "stroke", size: 2, sway: 0.09 },
    { roughness: 0.85, side: THREE.DoubleSide, vertexColors: true },
  );

  const edge = clay(
    0xff_ff_ff,
    { depth: 0.2, drift: 0.3, pits: 0.05, relief: "stroke", size: 2 },
    { roughness: 0.85, side: THREE.DoubleSide, vertexColors: true },
  );

  const earth = clay(
    0xa8_6c_3e,
    { depth: 0.5, pits: 0.34, relief: "stroke", size: 2.6 },
    { roughness: 0.92 },
  );

  const stone = clay(
    0xff_ff_ff,
    { depth: 0.38, drift: 0.15, pits: 0.26, relief: "stroke", size: 2.2 },
    { roughness: 0.88, vertexColors: true },
  );

  const slab = clay(
    0xd8_c4_a0,
    { depth: 0.32, drift: 0.12, pits: 0.22, relief: "stroke", size: 2.4 },
    { roughness: 0.88 },
  );

  const wood = clay(
    0xff_ff_ff,
    { depth: 0.5, pits: 0.32, relief: "stroke", size: 1.6 },
    { roughness: 0.85, vertexColors: true },
  );

  const plain = clay(
    0xff_ff_ff,
    { depth: 0.12, pits: 0.06, relief: "stroke", size: 1.2 },
    { roughness: 0.6, vertexColors: true },
  );

  const puffDetail = coarse ? 1 : 2;

  const pieces = {
    boulder: { casts: true, geo: boulder(), mat: stone },
    bush: { casts: true, geo: starBush(), mat: blades, seen: 60 },
    clod: { casts: false, geo: softBox(3, 4.6), mat: earth },
    flower: { casts: false, geo: flower(), mat: plain, seen: 34 },
    fringe: { casts: false, geo: fringe(), mat: edge, seen: 36 },
    hedge: { casts: true, geo: hedgeBlock(puffDetail), mat: leaves },
    lily: { casts: false, geo: lilyPad(), mat: plain, seen: 45 },
    log: { casts: false, geo: log(), mat: wood },
    mushroom: { casts: false, geo: mushroom(), mat: plain, seen: 40 },
    pebble: { casts: false, geo: pebble(), mat: stone, seen: 34 },
    pine: { casts: true, geo: pine(), mat: leaves },
    plank: { casts: true, geo: paint(softBox(2, 7), 0x9a_64_38, 0xd2_98_5c), mat: wood },
    reeds: { casts: false, geo: reeds(), mat: blades, seen: 55 },
    rock: { casts: true, geo: paint(softBox(4, 4), 0x82_7a_70, 0xc8_c2_b2), mat: stone },
    slab: { casts: false, geo: softBox(3, 6), mat: slab },
    tree0: { casts: true, geo: roundTree(0, puffDetail), mat: leaves },
    tree1: { casts: true, geo: roundTree(1, puffDetail), mat: leaves },
    tree2: { casts: true, geo: roundTree(2, puffDetail), mat: leaves },
    tuft: { casts: false, geo: tuft(), mat: blades, seen: 34 },
  } satisfies Record<string, Piece>;

  if (coarse) {
    for (const piece of Object.values<Piece>(pieces)) {
      if (piece.seen !== undefined) {
        piece.seen *= 0.62;
      }
    }
  }

  return pieces;
};

const nearAny = (x: number, y: number, spots: readonly { x: number; y: number }[], r: number) =>
  spots.some((s) => Math.hypot(s.x - x, s.y - y) < r);

const TENT_BERTH = 2.7;
const BUSH_BERTH = 2.05;
const GOLEMS = CAMPS.filter(isGolemCamp);

const treeTint = (x: number, y: number, k: number) => {
  if (nearAny(x, y, GOLEMS, BLOSSOM_NEAR) && k < 0.62) {
    return pickOf(BLOSSOM, k * 3.7) ?? TINT;
  }

  return TINT.copy(pickOf(GREENS, k * 5.3) ?? TINT).multiplyScalar(0.86 + k * 0.3);
};

const THICKET = [
  [-0.5, -0.5],
  [0.5, -0.45],
  [-0.45, 0.5],
  [0.5, 0.5],
] as const;

const plantTrees = (plants: Planter, inner: Float32Array) => {
  for (let cy = 0; cy < GRID_N; cy += 1) {
    for (let cx = 0; cx < GRID_N; cx += 1) {
      const t = TILES[tileIndex(cx, cy)];

      if (t !== "trees") {
        continue;
      }

      const k = hash2(cx, cy);
      const x = tileCenter(cx);
      const y = tileCenter(cy);
      const depth = readField(inner, x, y);
      const front = depth < 0.93;

      if (!front && hash2(cx + 40, cy) > 0.5) {
        continue;
      }

      const wander = front ? 0.3 : 0.9;
      const px = x + (hash2(cx, cy + 1) - 0.5) * 2 * wander;
      const py = y + (hash2(cx + 1, cy) - 0.5) * 2 * wander;

      if (nearAny(px, py, TENTS, TENT_BERTH)) {
        for (const [ox, oy] of front ? THICKET : []) {
          if (!nearAny(x + ox, y + oy, TENTS, BUSH_BERTH)) {
            plants.put("bush", x + ox, bedHeight(x + ox, y + oy), y + oy, {
              size: 1.3 + hash2(cx + ox, cy + oy) * 0.4,
              shade: 0.85 + k * 0.3,
              turn: (k + ox) * TAU,
            });
          }
        }

        continue;
      }

      const tall = front ? 1.05 + k * 0.4 : 1.5 + k * 0.65;
      const pink = nearAny(px, py, GOLEMS, BLOSSOM_NEAR);

      const kind =
        !pink && hash2(cx * 3, cy * 5) < 0.24 ? "pine" : `tree${Math.floor(hash2(cy, cx) * 3)}`;

      plants.put(kind, px, bedHeight(px, py), py, {
        lean: [(k - 0.5) * 0.12, (hash2(cx + 9, cy) - 0.5) * 0.12],
        stretch: [tall * 1.08, tall * (0.92 + hash2(cy, cx + 3) * 0.2), tall * 1.08],
        tint: treeTint(px, py, hash2(cx + 7, cy + 11)),
        turn: k * TAU,
      });
    }
  }
};

const plantHem = (plants: Planter) => {
  for (let cy = 1; cy < GRID_N - 1; cy += 1) {
    for (let cx = 1; cx < GRID_N - 1; cx += 1) {
      if (TILES[tileIndex(cx, cy)] !== "trees") {
        continue;
      }

      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const beside = TILES[tileIndex(cx + dx, cy + dy)];

        if (beside === undefined || isBlocked(beside) || beside === "river") {
          continue;
        }

        for (const slide of [-0.5, 0.5]) {
          const k = hash2(cx * 7 + dx + slide * 4, cy * 11 + dy * 3);
          const x = tileCenter(cx) + dx * 0.72 - dy * slide + (k - 0.5) * 0.3;
          const y = tileCenter(cy) + dy * 0.72 + dx * slide;

          if (k < 0.42) {
            plants.put("bush", x, 0.06, y, {
              size: 0.72 + k * 0.7,
              shade: 0.85 + hash2(cx, cy + dx) * 0.35,
              turn: k * 20,
            });
          } else if (k < 0.5) {
            plants.put("mushroom", x + dx * 0.3, 0.09, y + dy * 0.3, {
              size: 0.9 + k,
              turn: k * 30,
            });
          } else if (k < 0.57) {
            plants.put("boulder", x, 0.02, y, { size: 0.5 + k * 0.5, turn: k * 40 });
          }
        }
      }
    }
  }
};

const plantHedges = (plants: Planter) => {
  for (let cy = 0; cy < GRID_N; cy += 1) {
    for (let cx = 0; cx < GRID_N; cx += 1) {
      if (TILES[tileIndex(cx, cy)] === "hedge") {
        const k = hash2(cx, cy);
        plants.put("hedge", tileCenter(cx), 0, tileCenter(cy), {
          stretch: [1, 1.05 + k * 0.2, 1],
          shade: 0.92 + k * 0.2,
          turn: Math.floor(k * 4) * (Math.PI / 2),
        });
      }
    }
  }
};

const keepClear = (x: number, y: number) =>
  nearAny(x, y, SPAWNS, 5.4) || nearAny(x, y, DELIVERY_PADS, 2.4) || nearAny(x, y, OBSTACLES, 1.2);

const TUFT_SITES = 3;

const plantMeadow = (plants: Planter, bare: Float32Array) => {
  const n = GRID_N * TUFT_SITES;
  const step = TILE / TUFT_SITES;

  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const k = hash2(i, j);
      const x = (i + hash2(i + 5, j)) * step - GRID_HALF;
      const y = (j + hash2(i, j + 5)) * step - GRID_HALF;
      const t = floorAt(x, y);
      const lawn = t === "grass" || t === "hill";

      if (keepClear(x, y)) {
        continue;
      }

      if (!lawn) {
        if (t === "path" && k < 0.16) {
          plants.put("pebble", x, bedHeight(x, y), y, { size: 0.7 + k * 6, turn: k * 60 });
        }

        continue;
      }

      const open = readField(bare, x, y);

      if (open > 0.3) {
        continue;
      }

      const top = terrainHeight(x, y) - 0.01;

      const patch =
        Math.sin(x * 0.42 + 2) * Math.sin(y * 0.37 + 1) + Math.sin((x + y) * 0.21) * 0.6;

      if (patch > 0.75 && k < 0.34) {
        plants.put("flower", x, top, y, {
          size: 0.85 + k * 1.2,
          tint: pickOf(PETALS, hash2(Math.round(x / 7), Math.round(y / 7))) ?? TINT,
          turn: k * 50,
        });
      } else if (k < 0.26 + patch * 0.08) {
        plants.put("tuft", x, top, y, {
          size: 0.8 + hash2(j, i) * 0.7,
          shade: 0.86 + hash2(j + 2, i) * 0.3,
          turn: k * 50,
        });
      }
    }
  }
};

const plantBanks = (plants: Planter) => {
  const n = GRID_N * 2;

  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const k = hash2(i + 77, j);
      const x = i + hash2(i, j + 31) - GRID_HALF;
      const y = j + hash2(i + 31, j) - GRID_HALF;
      const wet = readField(riverField, x, y);

      if (wet < 0.3 || floorAt(x, y) === "bridge" || nearAny(x, y, DELIVERY_PADS, 3)) {
        continue;
      }

      const clump = Math.sin(x * 0.31 + 4) + Math.sin(y * 0.27 + 1);

      if (wet < 0.62 && k < 0.13 && clump > 0) {
        plants.put("reeds", x, bedHeight(x, y) - 0.03, y, {
          size: 0.65 + hash2(j, i) * 0.5,
          shade: 0.9 + k * 1.4,
          turn: k * 90,
        });
      } else if (wet > 0.42 && wet < 0.75 && k > 0.94) {
        const s = 0.3 + hash2(j + 3, i) * 0.45;
        plants.put("boulder", x, bedHeight(x, y) - 0.05, y, { size: s, turn: k * 90 });
      } else if (wet > 0.8 && k < 0.05 && clump > 0.5) {
        plants.put("lily", x, WATER_Y + 0.02, y, {
          size: 0.7 + hash2(j, i) * 0.7,
          shade: 0.9 + k * 3,
          turn: k * 90,
        });
      }
    }
  }
};

const isBridge = (cx: number, cy: number) => TILES[tileIndex(cx, cy)] === "bridge";

const plantBridges = (plants: Planter) => {
  for (let cy = 1; cy < GRID_N - 1; cy += 1) {
    for (let cx = 1; cx < GRID_N - 1; cx += 1) {
      if (!isBridge(cx, cy)) {
        continue;
      }

      const span = (dx: number, dy: number) => {
        let n = 0;

        while (isBridge(cx + dx * (n + 1), cy + dy * (n + 1))) {
          n += 1;
        }

        return TILES[tileIndex(cx + dx * (n + 1), cy + dy * (n + 1))] === "river" ? 0 : 1;
      };

      const alongX = span(1, 0) + span(-1, 0) >= span(0, 1) + span(0, -1);
      const x = tileCenter(cx);
      const y = tileCenter(cy);
      const deck = terrainHeight(x, y);

      for (let p = 0; p < 4; p += 1) {
        const k = hash2(cx * 4 + p, cy * 9);
        const at = (p - 1.5) * 0.5;
        const drift = (k - 0.5) * 0.14;
        plants.put(
          "plank",
          x + (alongX ? at : drift),
          deck - 0.07 + (k - 0.5) * 0.035,
          y + (alongX ? drift : at),
          {
            lean: [(k - 0.5) * 0.03, 0],
            stretch: alongX ? [0.46, 0.15, TILE * 1.05] : [TILE * 1.05, 0.15, 0.46],
            shade: 0.8 + k * 0.38,
            turn: (k - 0.5) * 0.04,
          },
        );
      }

      for (const side of [-1, 1]) {
        const sx = alongX ? 0 : side;
        const sy = alongX ? side : 0;

        if (isBridge(cx + sx, cy + sy)) {
          continue;
        }

        const ex = x + sx * 1.02;
        const ey = y + sy * 1.02;
        plants.put("log", ex, deck + 0.02, ey, {
          stretch: [TILE * 1.04, 0.32, 0.32],
          turn: alongX ? 0 : Math.PI / 2,
        });

        if ((cx + cy) % 2 === 0) {
          plants.put("plank", ex, deck - 0.1, ey, { stretch: [0.26, 1.5, 0.26], shade: 0.8 });
        }
      }
    }
  }
};

/** Grow the whole forest into a planter. */
export const plantForest = (plants: Planter) => {
  const inner = smoothField(isBlocked, 3);
  const bare = smoothField((t) => t === "path" || t === "hillpath" || t === "bridge", 1);
  plantTrees(plants, inner);
  plantHem(plants);
  plantHedges(plants);
  plantMeadow(plants, bare);
  plantBanks(plants);
  plantBridges(plants);
};

/** Is this spot open lawn, for scattering loose set dressing? */
export const isLawn = (x: number, y: number) =>
  TILES[tileIndex(tileCoord(x), tileCoord(y))] === "grass" && surfaceHeight(x, y) > -0.05;
