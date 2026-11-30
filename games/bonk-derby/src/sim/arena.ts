/** A piece of board (or a hole cut in it), seen from above. */
export type Slab =
  | { kind: "box"; x: number; z: number; hx: number; hz: number; round: number }
  | { kind: "disc"; x: number; z: number; r: number };

export interface Spawn {
  x: number;
  z: number;
  /** Heading a car drops in with. */
  a: number;
}

export type HazardDef =
  | { kind: "bumper"; x: number; z: number; r: number }
  | {
      kind: "sweeper";
      x: number;
      z: number;
      /** Pivot to tip. */
      length: number;
      /** Radians per second; the sign is the way it turns. */
      rate: number;
      phase: number;
    }
  | {
      kind: "piston";
      x: number;
      z: number;
      /** The way it fires. */
      a: number;
      /** How far the head travels. */
      reach: number;
      /** Seconds between shots, and this piston's offset into that cycle. */
      period: number;
      phase: number;
    };

/** Something solid standing on the board: a low wall, or a ramp climbing along heading `a`. */
export type Block =
  | { kind: "wall"; x: number; z: number; hx: number; hz: number; a: number; h: number }
  | { kind: "ramp"; x: number; z: number; hx: number; hz: number; a: number; h: number };

/** The desk the board stands on: its top, against the board's at 0. */
export const DESK_Y = -4.5;

export interface ArenaDef {
  id: string;
  name: string;
  /** The board is the union of these, less the holes. */
  solids: readonly Slab[];
  /** What is left of the board once the ends have dropped away. */
  core: readonly Slab[];
  holes: readonly Slab[];
  /** Where the round starts, one per car. */
  grid: readonly Spawn[];
  /** Where a car drops back in: all on the core. */
  spawns: readonly Spawn[];
  /** Where power cubes land. */
  pads: readonly (readonly [number, number])[];
  hazards: readonly HazardDef[];
  blocks: readonly Block[];
}

export interface Arena {
  def: ArenaDef;
  /** Half extents of the box that holds every solid. */
  halfX: number;
  halfZ: number;
}

const wrapTurn = (a: number) => {
  const turn = Math.PI * 2;
  const r = ((a % turn) + turn) % turn;

  return r > Math.PI ? r - turn : r;
};

const inside = (slab: Slab, x: number, z: number) => {
  if (slab.kind === "disc") {
    return slab.r - Math.hypot(x - slab.x, z - slab.z);
  }

  const qx = Math.abs(x - slab.x) - (slab.hx - slab.round);
  const qz = Math.abs(z - slab.z) - (slab.hz - slab.round);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);

  return slab.round - outside;
};

/**
 * Distance from (x, z) to the nearest edge of the board: positive on it,
 * negative off it. `late` is the board after its ends have dropped. Exact near
 * a single edge, a fair estimate where shapes meet.
 */
export const edgeDistance = (arena: Arena, x: number, z: number, late = false) => {
  let d = Number.NEGATIVE_INFINITY;

  for (const solid of late ? arena.def.core : arena.def.solids) {
    d = Math.max(d, inside(solid, x, z));
  }

  for (const hole of arena.def.holes) {
    d = Math.min(d, -inside(hole, x, z));
  }

  return d;
};

/** Distance from (x, z) to the nearest hole's edge: positive outside every hole. */
export const holeDistance = (arena: Arena, x: number, z: number) => {
  let d = Number.POSITIVE_INFINITY;

  for (const hole of arena.def.holes) {
    d = Math.min(d, -inside(hole, x, z));
  }

  return d;
};

/**
 * The same board with only the shapes that can matter within `reach` of (x, z):
 * every distance asked of it there comes out exactly as the whole board's would.
 */
export const narrowed: (arena: Arena, x: number, z: number, reach: number) => Arena = (
  arena,
  x,
  z,
  reach,
) => {
  const slack = reach * 2;

  const most = (slabs: readonly Slab[]) => {
    const scores = slabs.map((slab) => inside(slab, x, z));
    const best = Math.max(...scores);

    return slabs.filter((_slab, i) => (scores[i] ?? 0) >= best - slack);
  };

  return {
    ...arena,
    def: {
      ...arena.def,
      core: most(arena.def.core),
      holes: most(arena.def.holes),
      solids: most(arena.def.solids),
    },
  };
};

export const onBoard = (arena: Arena, x: number, z: number, late = false) =>
  edgeDistance(arena, x, z, late) > 0;

const PROBE = 0.35;

/** Unit vector at (x, z) pointing away from the nearest edge, towards more board. */
export const inward = (arena: Arena, x: number, z: number, late = false) => {
  const gx = edgeDistance(arena, x + PROBE, z, late) - edgeDistance(arena, x - PROBE, z, late);
  const gz = edgeDistance(arena, x, z + PROBE, late) - edgeDistance(arena, x, z - PROBE, late);
  const length = Math.hypot(gx, gz);

  return length > 1e-6 ? { x: gx / length, z: gz / length } : { x: 0, z: 0 };
};

const extent = (slab: Slab) =>
  slab.kind === "disc"
    ? { x: Math.abs(slab.x) + slab.r, z: Math.abs(slab.z) + slab.r }
    : { x: Math.abs(slab.x) + slab.hx, z: Math.abs(slab.z) + slab.hz };

const LANE = 44;
const LANE_STEP = 0.8;
const LANE_ROOM = 2.2;
const HEADINGS = 64;

const toyAt = (hazard: HazardDef, x: number, z: number) => {
  const gap = Math.hypot(x - hazard.x, z - hazard.z);

  if (hazard.kind === "bumper") {
    return gap < hazard.r + LANE_ROOM;
  }

  return hazard.kind === "sweeper" && gap < hazard.length + LANE_ROOM;
};

/** How far a car at (x, z) can drive along heading `a` before an edge, a hole, a rail or a toy. */
export const clearRun = (arena: Arena, x: number, z: number, a: number, late = false) => {
  const cos = Math.cos(a);
  const sin = Math.sin(a);

  for (let far = 0; far < LANE; far += LANE_STEP) {
    const px = x + cos * far;
    const pz = z + sin * far;

    const shut =
      edgeDistance(arena, px, pz, late) < LANE_ROOM ||
      blockAt(arena, px, pz, 1.3) !== null ||
      arena.def.hazards.some((hazard) => toyAt(hazard, px, pz));

    if (shut) {
      return far;
    }
  }

  return LANE;
};

const aimed = (arena: Arena, spot: Spawn, late: boolean) => {
  let best = spot.a;
  let most = -1;

  for (let i = 0; i < HEADINGS; i += 1) {
    const a = wrapTurn(spot.a + (i * Math.PI * 2) / HEADINGS);
    const turned = Math.abs(wrapTurn(a - spot.a));
    const score = clearRun(arena, spot.x, spot.z, a, late) - turned * 1.5;

    if (score > most) {
      most = score;
      best = a;
    }
  }

  return { ...spot, a: best } satisfies Spawn;
};

/**
 * A board ready to play. Every start and drop point is turned to face the
 * longest clear road from where it stands, as near its drawn heading as that
 * allows: drop points by the board as it is after the rim has gone.
 */
export const buildArena = (def: ArenaDef) => {
  let halfX = 1;
  let halfZ = 1;

  for (const solid of def.solids) {
    const reach = extent(solid);
    halfX = Math.max(halfX, reach.x);
    halfZ = Math.max(halfZ, reach.z);
  }

  const drawn = { def, halfX, halfZ } satisfies Arena;

  return {
    def: {
      ...def,
      grid: def.grid.map((spot) => aimed(drawn, spot, false)),
      spawns: def.spawns.map((spot) => aimed(drawn, spot, true)),
    },
    halfX,
    halfZ,
  } satisfies Arena;
};

const box = (x: number, z: number, hx: number, hz: number, round: number) =>
  ({ hx, hz, kind: "box", round, x, z }) satisfies Slab;

const disc = (x: number, z: number, r: number) => ({ kind: "disc", r, x, z }) satisfies Slab;

/** One car length: the unit the boards are laid out in. */
export const CL = 2.4;

const quad = (x: number, z: number) =>
  [
    [x, z],
    [-x, -z],
    [x, -z],
    [-x, z],
  ] as const;

const pair = (x: number, z: number) =>
  [
    [x, z],
    [-x, -z],
  ] as const;

const lanes = (x: number, z: number, a: number) =>
  quad(x, z).map(
    ([px, pz]) =>
      ({
        a: Math.atan2(Math.sin(a) * Math.sign(pz / z), Math.cos(a) * Math.sign(px / x)),
        x: px,
        z: pz,
      }) satisfies Spawn,
  );

const facing = (x: number, z: number) =>
  pair(x, z).map(([px, pz]) => ({ a: Math.atan2(-pz, -px), x: px, z: pz }) satisfies Spawn);

const piston = (x: number, z: number, a: number, phase: number, reach = 4 * CL) =>
  ({ a, kind: "piston", period: 6, phase, reach, x, z }) satisfies HazardDef;

const bumper = (x: number, z: number) => ({ kind: "bumper", r: 1.5, x, z }) satisfies HazardDef;

const sweeper = (x: number, z: number, length: number, seconds: number, phase: number) =>
  ({ kind: "sweeper", length, phase, rate: (Math.PI * 2) / seconds, x, z }) satisfies HazardDef;

const ramp = (x: number, z: number, a: number, long = 5.2, wide = 5, h = 1.5) =>
  ({ a, h, hx: long / 2, hz: wide / 2, kind: "ramp", x, z }) satisfies Block;

const wall = (x: number, z: number, long: number, a = 0, h = 1.1) =>
  ({ a, h, hx: long / 2, hz: 0.45, kind: "wall", x, z }) satisfies Block;

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const EAST = 0;
const WEST = Math.PI;

const U = CL * 1.4;

const HOURS = Array.from({ length: 12 }, (_hour, i) => (i * Math.PI) / 6);

/**
 * The boards, in rotation. Each is a sheet of card on a table with holes cut
 * in it; its rim drops away for the last stretch of a round and leaves the
 * core.
 */
export const ARENAS: readonly ArenaDef[] = [
  {
    blocks: [ramp(14, 0, EAST), ramp(-14, 0, WEST)],
    core: [box(0, 0, 12 * U, 9 * U, 5.6)],
    grid: [...lanes(24, 18, 3.338), ...lanes(46, 21, 2.945)],
    hazards: [
      sweeper(0, 0, 2.5 * U, 8, 0.6),
      ...quad(10.5 * U, 4.5 * U).map(([x, z]) => bumper(x, z)),
      ...pair(0, 10 * U).map(([x, z]) => bumper(x, z)),
      piston(4.5 * U, 13.5 * U + 1.2, NORTH, 0, 4 * U),
      piston(-4.5 * U, -13.5 * U - 1.2, SOUTH, 3, 4 * U),
      piston(-4.5 * U, 13.5 * U + 1.2, NORTH, 1.5, 4 * U),
      piston(4.5 * U, -13.5 * U - 1.2, SOUTH, 4.5, 4 * U),
      piston(21.5 * U + 1.2, 0, WEST, 2, 4 * U),
      piston(-21.5 * U - 1.2, 0, EAST, 5, 4 * U),
    ],
    holes: [
      box(-6 * U, 0, 0.9 * U, 1.5 * U, 1.2),
      box(6 * U, 0, 0.9 * U, 1.5 * U, 1.2),
      disc(0, -6.4 * U, 1.4 * U),
      disc(0, 6.4 * U, 1.4 * U),
      ...quad(15.5 * U, 2.4 * U).map(([x, z]) => disc(x, z, 1.15 * U)),
      ...quad(9.5 * U, 11 * U).map(([x, z]) => disc(x, z, 1.2 * U)),
    ],
    id: "pinball",
    name: "Pinball",
    pads: [
      [0, -3.7 * U],
      [0, 3.7 * U],
      [-9.2 * U, 0],
      [9.2 * U, 0],
      ...quad(5.5 * U, 7.4 * U),
      ...quad(18.6 * U, 6.6 * U),
      ...quad(3.5 * U, 11.2 * U),
    ],
    solids: [
      box(0, 0, 13 * U, 13.5 * U, 7),
      box(-15 * U, 0, 6.5 * U, 10 * U, 7),
      box(15 * U, 0, 6.5 * U, 10 * U, 7),
    ],
    spawns: [...lanes(31, 19, 3.338), ...lanes(11, 15, 3.338)],
  },
  {
    blocks: [
      ...pair(19.2, 19.2).map(([x, z]) => wall(x, z, 14, -Math.PI / 4)),
      ...pair(19.2, -19.2).map(([x, z]) => wall(x, z, 14, Math.PI / 4)),
      ...quad(55, 12.3).map(([x, z]) => wall(x, z, 14)),
      ...pair(0, 41.3).map(([x, z]) => wall(x, z, 22)),
    ],
    core: [disc(0, 0, 30), box(0, 0, 40, 10, 5)],
    grid: [...lanes(56, 7.5, WEST), ...lanes(12, 37, NORTH)],
    hazards: [
      ...pair(8.5, 0).map(([x, z]) => bumper(x, z)),
      ...pair(0, 11.5).map(([x, z]) => bumper(x, z)),
      piston(45, 14.2, NORTH, 0, 4 * U),
      piston(-45, -14.2, SOUTH, 0, 4 * U),
    ],
    holes: [disc(0, 0, 4.6), ...pair(46, 0).map(([x, z]) => disc(x, z, 3))],
    id: "crossroads",
    name: "Crossroads",
    pads: [
      ...quad(13, 13),
      ...pair(22, 0),
      ...pair(0, 22),
      ...quad(47, 8.5),
      ...pair(0, 36),
      ...pair(58, 0),
    ],
    solids: [box(0, 0, 62, 13, 6), box(0, 0, 15, 42, 6), disc(0, 0, 30)],
    spawns: [...lanes(24, 7.5, WEST), ...lanes(12, 22, NORTH)],
  },
  {
    blocks: [
      ramp(-13, -5.5, NORTH),
      ramp(13, 5.5, SOUTH),
      wall(0, -41, 30),
      wall(0, 41, 30),
      wall(-30, 0, 8, Math.PI / 2),
      wall(30, 0, 8, Math.PI / 2),
    ],
    core: [box(0, 0, 50, 31, 20)],
    grid: [...lanes(32, 23, 3.338), ...lanes(47, 15, 2.945)],
    hazards: [
      sweeper(-44, 0, 7, 7, 0.4),
      sweeper(44, 0, 7, -7, 1.9),
      bumper(0, 0),
      ...pair(22, -26).map(([x, z]) => bumper(x, z)),
      ...pair(-24, -24).map(([x, z]) => bumper(x, z)),
      piston(20, -43.2, SOUTH, 0, 5 * CL),
      piston(-20, 43.2, NORTH, 3, 5 * CL),
    ],
    holes: [
      box(0, -11, 24, 2.8, 2.8),
      box(0, 11, 24, 2.8, 2.8),
      ...pair(40, -24).map(([x, z]) => disc(x, z, 4.5)),
      ...pair(-52, -6).map(([x, z]) => disc(x, z, 3.6)),
    ],
    id: "ring-road",
    name: "Ring Road",
    pads: [
      [-12, 0],
      [12, 0],
      [-24, 0],
      [24, 0],
      ...pair(0, -24),
      ...pair(-13, -21),
      ...pair(30, -18),
      ...pair(-36, -20),
      ...pair(52, -8),
      ...pair(8, -34),
    ],
    solids: [box(0, 0, 62, 42, 26)],
    spawns: [...lanes(29, 23, 3.338), ...facing(0, -23), ...facing(-35, -7)],
  },
  {
    blocks: [
      ramp(-5.8, 17, EAST),
      ramp(5.8, -17, WEST),
      wall(-41, 13, 9, Math.PI / 2),
      wall(41, -13, 9, Math.PI / 2),
      ...pair(15, 0).map(([x, z]) => wall(x, z, 9, Math.PI / 2)),
    ],
    core: [box(0, 0, 44, 28, 7)],
    grid: [...lanes(46, 27.5, WEST), ...lanes(24, 30, NORTH)],
    hazards: [
      ...pair(30, 0).map(([x, z]) => bumper(x, z)),
      ...pair(0, 9.4).map(([x, z]) => bumper(x, z)),
      ...quad(52, 20).map(([x, z]) => bumper(x, z)),
      piston(63.2, 0, WEST, 0, 3.5 * CL),
      piston(-63.2, 0, EAST, 3, 3.5 * CL),
    ],
    holes: [
      disc(0, 0, 5),
      ...quad(30, 10).map(([x, z]) => disc(x, z, 4.4)),
      ...pair(0, 17).map(([x, z]) => disc(x, z, 3.2)),
      ...pair(50, 0).map(([x, z]) => disc(x, z, 3.6)),
      ...[-48, -32, -16, 0, 16, 32, 48].flatMap((x) => [disc(x, -35.5, 2.4), disc(x, 35.5, 2.4)]),
    ],
    id: "hole-punch",
    name: "Hole Punch",
    pads: [
      ...quad(15, 10),
      ...pair(40, 0),
      ...quad(30, 24),
      ...quad(54, 30),
      ...pair(0, 30),
      ...pair(57, 0),
    ],
    solids: [box(0, 0, 62, 42, 9)],
    spawns: [...lanes(36, 24, WEST), ...lanes(13, 22, NORTH)],
  },
  {
    blocks: [
      ramp(-10.4, -12, EAST),
      ramp(10.4, 12, WEST),
      wall(-33, 17, 10, 0.5),
      wall(33, -17, 10, 0.5),
      wall(-58.4, -4, 24, Math.PI / 2),
      wall(58.4, 4, 24, Math.PI / 2),
    ],
    core: [box(-33, 0, 19, 28, 6), box(33, 0, 19, 28, 6), box(0, 0, 16, 4.5, 2)],
    grid: [...lanes(22, 9, 3.338), ...facing(-44, -18), ...facing(-42, 27)],
    hazards: [
      sweeper(-33, 0, 6.5, 7, 0.3),
      sweeper(33, 0, 6.5, -7, 1.2),
      piston(0, -30.2, SOUTH, 0),
      piston(0, 30.2, NORTH, 3),
      ...pair(-20, 27).map(([x, z]) => bumper(x, z)),
      ...pair(50, 22).map(([x, z]) => bumper(x, z)),
    ],
    holes: [
      ...pair(-33, -21).map(([x, z]) => disc(x, z, 4.5)),
      ...pair(-47, 14).map(([x, z]) => box(x, z, 3, 6, 1.2)),
    ],
    id: "twin-decks",
    name: "Twin Decks",
    pads: [
      ...pair(-5, 0),
      ...pair(0, -24),
      ...pair(-22, 12),
      ...pair(-22, -14),
      ...pair(-44, -8),
      ...pair(-40, 26),
      ...pair(-24, -30),
      ...pair(-52, -28),
    ],
    solids: [
      box(-33, 0, 26, 38, 8),
      box(33, 0, 26, 38, 8),
      box(0, -24, 12, 5, 2),
      box(0, 24, 12, 5, 2),
      box(0, 0, 12, 4.5, 2),
      box(3, -12, 5, 3.6, 1.5),
      box(-3, 12, 5, 3.6, 1.5),
    ],
    spawns: [...lanes(22, 11, 3.338), ...facing(-42, -16), ...facing(-24, 21)],
  },
  {
    blocks: quad(46, 8).map(([x, z]) => wall(x, z, 8)),
    core: [box(0, 0, 44, 29, 26)],
    grid: [...lanes(41, 22, WEST), ...lanes(24, 29, NORTH)],
    hazards: [
      sweeper(0, 0, 17, 18, 0.5),
      sweeper(0, 0, 10, -7, 2.4),
      ...quad(40, 14.5).map(([x, z]) => bumper(x, z)),
      piston(0, -39.2, SOUTH, 0, 4 * U),
      piston(0, 39.2, NORTH, 3, 4 * U),
    ],
    holes: pair(46, 0).map(([x, z]) => disc(x, z, 4)),
    id: "clockwork",
    name: "Clockwork",
    pads: [
      ...HOURS.map((turn) => [Math.cos(turn) * 31, Math.sin(turn) * 24] as const),
      ...quad(46, 17),
      ...pair(0, 9),
    ],
    solids: [box(0, 0, 56, 38, 34)],
    spawns: [...lanes(26, 23, WEST), ...lanes(34, 20, NORTH)],
  },
];

const blockLocal = (block: Block, x: number, z: number) => {
  const cos = Math.cos(block.a);
  const sin = Math.sin(block.a);
  const dx = x - block.x;
  const dz = z - block.z;

  return { across: -dx * sin + dz * cos, along: dx * cos + dz * sin };
};

/** The wall or ramp standing within `margin` of (x, z), if any. */
export const blockAt = (arena: Arena, x: number, z: number, margin = 0) => {
  for (const block of arena.def.blocks) {
    const at = blockLocal(block, x, z);

    if (Math.abs(at.along) < block.hx + margin && Math.abs(at.across) < block.hz + margin) {
      return block;
    }
  }

  return null;
};

export const arenaFor = (index: number) => {
  const def = ARENAS[((index % ARENAS.length) + ARENAS.length) % ARENAS.length] ?? ARENAS[0];

  if (!def) {
    throw new Error("no arenas");
  }

  return buildArena(def);
};
