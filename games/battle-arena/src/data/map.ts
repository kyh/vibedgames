import { THRONE_RADIUS } from "./config.ts";
import type { Vec2 } from "../sim/math.ts";
import type { MapData } from "./map-format.ts";
import { paintTile, settleTiles } from "./terrain.ts";
import { tileAt } from "./tiles.ts";

export const HEX_R = 62;
export const APOTHEM = HEX_R * Math.cos(Math.PI / 6);
export const HALF = HEX_R;

export const ARENA = {
  apothem: APOTHEM,
  half: HALF,
  hexR: HEX_R,
  throne: { radius: THRONE_RADIUS, x: 0, y: 0 },
} as const;

/** Outward unit normal of hex edge k (edge centered at 30° + k·60°). */
export const EDGE_ANGLES: number[] = Array.from(
  { length: 6 },
  (_, k) => Math.PI / 6 + (k * Math.PI) / 3,
);

export const BOSS_POS: Vec2 = { x: 0, y: 0 };
export const BOSS_PLATFORM_RADIUS = 5;
export const BOSS_HEIGHT = 1.6;

export interface SpawnPoint {
  slot: number;
  x: number;
  y: number;
  facing: number;
}

const SPAWN_R = APOTHEM - 9;

/** Six camps at the six edge midpoints; each faces the center. */
export const SPAWNS: SpawnPoint[] = EDGE_ANGLES.map((a, i) => {
  const x = Math.cos(a) * SPAWN_R;
  const y = Math.sin(a) * SPAWN_R;

  return { facing: Math.atan2(-y, -x), slot: i, x, y };
});

const both = (p: Vec2) => [p, { x: -p.x, y: -p.y }] satisfies Vec2[];

/** Item drops: the clearings beside the east and west bridges, and the two
 *  fords where the river leaves its pools. */
export const DELIVERY_PADS: Vec2[] = [...both({ x: 26.5, y: 5 }), ...both({ x: -13.5, y: 25.5 })];

/** Neutral skeleton camps and the golems' glades. `pack` overrides the default
 *  skeleton lineup; `respawnSec` the cadence. */
export interface CampSpec {
  id: string;
  x: number;
  y: number;
  pack?: string[];
  respawnSec?: number;
}

const CAMP_SITES = [
  { x: 40, y: 0 },
  { x: 18.5, y: 30.5 },
  { x: -22, y: 34 },
] as const;

export const CAMPS: CampSpec[] = [
  ...CAMP_SITES.map((p, i) => ({ id: `camp${i}`, x: p.x, y: p.y })),
  ...CAMP_SITES.map((p, i) => ({ id: `camp${i + 3}`, x: -p.x, y: -p.y })),
  ...both({ x: 27, y: 42 }).map((p, i) => ({
    id: `golem${i}`,
    pack: ["frostgolem"],
    respawnSec: 120,
    x: p.x,
    y: p.y,
  })),
];

export const isGolemCamp = (c: CampSpec) => c.id.startsWith("golem");

/** A spot beside a site on the rim: `out` away from the throne, `side` along it. */
export const beside = (site: Vec2, out: number, side: number) => {
  const a = Math.atan2(site.y, site.x);

  return {
    x: site.x + Math.cos(a) * out - Math.sin(a) * side,
    y: site.y + Math.sin(a) * out + Math.cos(a) * side,
  } satisfies Vec2;
};

/** Where the loose dressing stands beside its camp, base or glade, as
 *  [out, side] for `beside`. */
export const DRESSING = {
  banner: [2.2, 1.9],
  chest: [2.4, 0],
  ore: [3.4, 0],
  pickaxes: [3, 1.8],
  swords: [2.8, -2.2],
  torches: [
    [-4.6, -2.6],
    [-4.6, 2.6],
  ],
} as const;

const THRONE_TORCH_R = 8.2;

/** The six torches round the dais. */
export const THRONE_TORCHES: Vec2[] = Array.from({ length: 6 }, (_, i) => {
  const a = (i * Math.PI) / 3;

  return { x: Math.cos(a) * THRONE_TORCH_R, y: Math.sin(a) * THRONE_TORCH_R };
});

const TENT_WALL = 1.75;

/** Three tents behind every spawn: the big one at the back, a small one either side. */
export const TENTS = SPAWNS.flatMap((s) =>
  (
    [
      [0, 5.6, 1.35, 0],
      [4.9, 4.7, 0.95, -0.7],
      [-4.9, 4.7, 0.95, 0.7],
    ] as const
  ).map(([side, out, size, lean]) => ({ ...beside(s, out, side), lean, size, slot: s.slot })),
);

/** Lower than this and a shot flies over it: it only blocks bodies. */
export const SHOT_CLEARS = 1.2;

const TRIP = 1;

/** `model` is a render hint only — the sim reads x/y/radius/height. A shot is
 *  stopped by anything taller than SHOT_CLEARS. */
export interface Obstacle {
  x: number;
  y: number;
  radius: number;
  height: number;
  model?: string;
  /** Canvas, not stone: what a shot sounds and looks like when it hits. */
  cloth?: boolean;
}

/** Old stones: a pair of posts at the outer end of every bridge, a ring of
 *  standing stones round the throne, and more to fight around on the open
 *  ground outside the moat. All of them stop shots. Exported
 *  separately from OBSTACLES so the map editor can recover the pristine default
 *  after a custom map was applied. */
export const buildDefaultObstacles = () => {
  const posts = [
    { x: 24.8, y: 3.2 },
    { x: 24.8, y: 10.8 },
    { x: 4.8, y: 22.8 },
    { x: -4.8, y: 22.8 },
    { x: -24.8, y: 3.2 },
    { x: -24.8, y: 10.8 },
  ];

  const stones = [
    { x: 9.6, y: 0 },
    { x: 4.9, y: 8.4 },
    { x: -4.9, y: 8.4 },
    { x: 17, y: 18.5 },
    { x: 20.5, y: 15 },
    { x: -20, y: 16 },
    { x: 31.4, y: 23.4 },
    { x: -6, y: 33 },
  ];

  const out: Obstacle[] = [];

  const trip = (site: Vec2, [away, side]: readonly [number, number], radius: number) => {
    out.push({ height: TRIP, radius, ...beside(site, away, side) });
  };

  for (const c of CAMPS) {
    if (isGolemCamp(c)) {
      out.push(
        { height: 1.9, radius: 1.45, ...beside(c, ...DRESSING.ore) },
        { height: 1.5, radius: 0.5, ...beside(c, ...DRESSING.pickaxes) },
        { height: 1.5, radius: 0.55, ...beside(c, ...DRESSING.swords) },
      );
    } else {
      const [away, side] = DRESSING.banner;

      for (const along of [-0.45, 0, 0.45]) {
        out.push({ cloth: true, height: 2.2, radius: 0.28, ...beside(c, away, side + along) });
      }

      trip(c, DRESSING.chest, 0.6);
    }
  }

  for (const s of SPAWNS) {
    for (const [away, side] of DRESSING.torches) {
      out.push({ height: 1.9, radius: 0.3, ...beside(s, away, side) });
    }
  }

  for (const p of posts.flatMap(both)) {
    out.push({ height: 2.4, model: "post", radius: 0.6, x: p.x, y: p.y });
  }

  for (const p of stones.flatMap(both)) {
    out.push({ height: 2.6, model: "stone", radius: 1.05, x: p.x, y: p.y });
  }

  return out;
};

const FIXTURES: Obstacle[] = [
  ...TENTS.map((t) => ({ cloth: true, height: 3, radius: TENT_WALL * t.size, x: t.x, y: t.y })),
  ...THRONE_TORCHES.map((p) => ({ ...p, height: 2.2, radius: 0.3 })),
];

/** Everything solid that isn't terrain. The tents and the throne's torches are
 *  part of every map, so they are always in it, custom map or not. */
export const OBSTACLES: Obstacle[] = [...buildDefaultObstacles(), ...FIXTURES];

/** Replace the arena with a custom map — IN PLACE, because the sim and the
 *  renderer both hold references to OBSTACLES and TILES. Must run before world
 *  creation and before Environment.setup. */
export const applyMapData = (data: MapData) => {
  OBSTACLES.length = 0;

  for (const c of data.colliders) {
    OBSTACLES.push({ height: c.height, model: c.model, radius: c.radius, x: c.x, y: c.y });
  }

  OBSTACLES.push(...FIXTURES);

  for (const f of data.floor ?? []) {
    paintTile(tileAt(f.x, f.y), f.t);
  }

  settleTiles();
};

export const isInThrone = (x: number, y: number) => x * x + y * y <= THRONE_RADIUS * THRONE_RADIUS;

const EDGE_NX = EDGE_ANGLES.map((a) => Math.cos(a));
const EDGE_NY = EDGE_ANGLES.map((a) => Math.sin(a));

/** Clamp a point inside the hexagonal arena, leaving a margin for the radius.
 *  Two passes over the 6 edge half-planes so vertex corners resolve cleanly. */
export const clampToArena = (x: number, y: number, radius = 0) => {
  const max = APOTHEM - radius;
  let px = x;
  let py = y;

  for (let pass = 0; pass < 2; pass += 1) {
    for (let k = 0; k < 6; k += 1) {
      const nx = EDGE_NX[k] ?? 0;
      const ny = EDGE_NY[k] ?? 0;
      const d = px * nx + py * ny;

      if (d > max) {
        px -= nx * (d - max);
        py -= ny * (d - max);
      }
    }
  }

  return { x: px, y: py };
};

/** Push a circle (cx,cy,cr) out of any overlapping obstacle / the boss dais.
 *  Returns the corrected position. Used by the sim for collision. */
export const resolveObstacles = (cx: number, cy: number, cr: number) => {
  let x = cx;
  let y = cy;
  const solids = OBSTACLES;

  for (let pass = 0; pass < 2; pass += 1) {
    for (const o of solids) {
      const dx = x - o.x;
      const dy = y - o.y;
      const min = o.radius + cr;
      const d2 = dx * dx + dy * dy;

      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        x += dx * push;
        y += dy * push;
      }
    }

    const bx = x - BOSS_POS.x;
    const by = y - BOSS_POS.y;
    const bmin = BOSS_PLATFORM_RADIUS + cr;
    const bd2 = bx * bx + by * by;

    if (bd2 < bmin * bmin && bd2 > 1e-6) {
      const d = Math.sqrt(bd2);
      const push = (bmin - d) / d;
      x += bx * push;
      y += by * push;
    }
  }

  return { x, y };
};
