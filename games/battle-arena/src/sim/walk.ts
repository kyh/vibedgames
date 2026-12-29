import { onTilesChanged, rampDir, TILES } from "../data/terrain.ts";
import {
  GRID_HALF,
  GRID_N,
  HILL_H,
  isBlocked,
  isHill,
  TILE,
  tileCenter,
  tileCoord,
  tileIndex,
} from "../data/tiles.ts";
import { BOSS_PLATFORM_RADIUS, BOSS_POS, OBSTACLES } from "../data/map.ts";
import { destructibleProps } from "../data/props.ts";
import type { Vec2 } from "./math.ts";

const WALL_E = new Uint8Array(GRID_N * GRID_N);
const WALL_S = new Uint8Array(GRID_N * GRID_N);
const EDGE_MATCH = 0.01;

const corners = (i: number) => {
  const t = TILES[i] ?? "trees";

  if (isHill(t)) {
    return [HILL_H, HILL_H, HILL_H, HILL_H];
  }

  const dir = rampDir(t);

  if (!dir) {
    return [0, 0, 0, 0];
  }

  const cx = i % GRID_N;
  const cy = Math.floor(i / GRID_N);
  let behind = 0;
  let ahead = 0;

  while (TILES[tileIndex(cx - dir.x * (behind + 1), cy - dir.y * (behind + 1))] === t) {
    behind += 1;
  }

  while (TILES[tileIndex(cx + dir.x * (ahead + 1), cy + dir.y * (ahead + 1))] === t) {
    ahead += 1;
  }

  const run = behind + 1 + ahead;
  const low = (behind / run) * HILL_H;
  const high = ((behind + 1) / run) * HILL_H;

  return [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([sx = 0, sy = 0]) => (sx * dir.x + sy * dir.y > 0 ? high : low));
};

const differs = (a: number | undefined, b: number | undefined) =>
  Math.abs((a ?? 0) - (b ?? 0)) > EDGE_MATCH;

const open = (i: number) => {
  const t = TILES[i];

  return t !== undefined && !isBlocked(t);
};

const buildWalls = () => {
  const level = TILES.map((_, i) => corners(i));

  for (let cy = 0; cy < GRID_N; cy += 1) {
    for (let cx = 0; cx < GRID_N; cx += 1) {
      const i = tileIndex(cx, cy);
      const here = level[i] ?? [];
      const east = cx + 1 < GRID_N ? level[i + 1] : undefined;
      const south = level[i + GRID_N];
      WALL_E[i] =
        !east ||
        open(i) !== open(i + 1) ||
        (open(i) && (differs(here[1], east[0]) || differs(here[3], east[2])))
          ? 1
          : 0;
      WALL_S[i] =
        !south ||
        open(i) !== open(i + GRID_N) ||
        (open(i) && (differs(here[2], south[0]) || differs(here[3], south[1])))
          ? 1
          : 0;
    }
  }
};

const linked = (cx: number, cy: number, dx: number, dy: number) => {
  if (dx > 0) {
    return WALL_E[tileIndex(cx, cy)] === 0;
  }

  if (dx < 0) {
    return cx > 0 && WALL_E[tileIndex(cx - 1, cy)] === 0;
  }

  return dy > 0 ? WALL_S[tileIndex(cx, cy)] === 0 : cy > 0 && WALL_S[tileIndex(cx, cy - 1)] === 0;
};

const STEP_MAX = 0.4;
const SKIN = 0.02;

const offWall = (p: Vec2, ax: number, ay: number, alongX: boolean, radius: number) => {
  const qx = alongX ? Math.min(ax + TILE, Math.max(ax, p.x)) : ax;
  const qy = alongX ? ay : Math.min(ay + TILE, Math.max(ay, p.y));
  const dx = p.x - qx;
  const dy = p.y - qy;
  const d = Math.hypot(dx, dy);

  if (d >= radius || d < 1e-6) {
    return;
  }

  p.x = qx + (dx / d) * radius;
  p.y = qy + (dy / d) * radius;
};

const offWalls = (p: Vec2, radius: number) => {
  const cx = tileCoord(p.x);
  const cy = tileCoord(p.y);

  for (let y = Math.max(0, cy - 1); y <= Math.min(GRID_N - 1, cy + 1); y += 1) {
    for (let x = Math.max(0, cx - 1); x <= Math.min(GRID_N - 1, cx + 1); x += 1) {
      const i = tileIndex(x, y);
      const right = (x + 1) * TILE - GRID_HALF;
      const low = (y + 1) * TILE - GRID_HALF;

      if (WALL_E[i] === 1) {
        offWall(p, right, low - TILE, false, radius);
      }

      if (WALL_S[i] === 1) {
        offWall(p, right - TILE, low, true, radius);
      }
    }
  }
};

const nearestOpen = (cx: number, cy: number, fits = open) => {
  for (let ring = 0; ring < GRID_N; ring += 1) {
    let best = -1;
    let bestD = Infinity;

    for (let y = cy - ring; y <= cy + ring; y += 1) {
      for (let x = cx - ring; x <= cx + ring; x += 1) {
        const inside = x >= 0 && y >= 0 && x < GRID_N && y < GRID_N;
        const d = Math.hypot(x - cx, y - cy);

        if (inside && d < bestD && fits(tileIndex(x, y))) {
          best = tileIndex(x, y);
          bestD = d;
        }
      }
    }

    if (best !== -1) {
      return best;
    }
  }

  return tileIndex(cx, cy);
};

/** A place to stand at or beside (x, y): a blink, a throw or a shove that ends
 *  among the trees comes down on the nearest open ground, clear of walls. */
export const standAt = (x: number, y: number, radius: number) => {
  const cx = tileCoord(x);
  const cy = tileCoord(y);
  const p = { x, y };

  if (!open(tileIndex(cx, cy))) {
    const at = nearestOpen(cx, cy);
    const ox = tileCenter(at % GRID_N);
    const oy = tileCenter(Math.floor(at / GRID_N));
    const reach = TILE / 2 - SKIN;
    p.x = Math.min(ox + reach, Math.max(ox - reach, x));
    p.y = Math.min(oy + reach, Math.max(oy - reach, y));
  }

  offWalls(p, radius);
  offWalls(p, radius);

  return p;
};

/** Walk a body from one point toward another, sliding along cliffs and tree
 *  lines. Short steps keep a dash from passing through a wall. */
export const walk = (fromX: number, fromY: number, toX: number, toY: number, radius: number) => {
  const p = standAt(fromX, fromY, radius);
  const far = Math.hypot(toX - fromX, toY - fromY);
  const steps = Math.max(1, Math.ceil(far / STEP_MAX));

  for (let k = 0; k < steps; k += 1) {
    p.x += (toX - fromX) / steps;
    p.y += (toY - fromY) / steps;
    offWalls(p, radius);
  }

  offWalls(p, radius);

  return p;
};

const DIAGONAL = Math.SQRT2;
const FIELD_CACHE = 48;
const UNREACHED = 1e9;
const SOLID_COST = 30;
const BODY = 0.76;
const DAIS_BERTH = 0.85;
const TOUCH = 0.05;
const WIDE_BODY = 0.97;
const props = destructibleProps();

/** How wide a body is to walls and routes. A golem's shoulders brush the
 *  hedges, so anything that fits a tile can walk home through it. */
export const footing = (radius: number) => Math.min(radius, WIDE_BODY);

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

interface Lanes {
  body: number;
  edgeCost: Float32Array;
  taken: Uint8Array;
  routes: Map<number, Float32Array>;
}

const lanesFor = (body: number) => {
  const lanes: Lanes = {
    body,
    edgeCost: new Float32Array(GRID_N * GRID_N * NEIGHBOURS.length),
    routes: new Map(),
    taken: new Uint8Array(GRID_N * GRID_N),
  };

  return lanes;
};

const NARROW = lanesFor(BODY);
const WIDE = lanesFor(WIDE_BODY + TOUCH);
const lanesOf = (radius: number) => (radius > BODY ? WIDE : NARROW);

const gapToStep = (o: Vec2, i: number, dx: number, dy: number) => {
  const x = o.x - tileCenter(i % GRID_N);
  const y = o.y - tileCenter(Math.floor(i / GRID_N));
  const along = (x * dx + y * dy) / (Math.max(1, dx * dx + dy * dy) * TILE);
  const t = Math.min(1, Math.max(0, along));

  return Math.hypot(x - dx * TILE * t, y - dy * TILE * t);
};

const priceSteps = ({ body, edgeCost, taken }: Lanes) => {
  for (let i = 0; i < edgeCost.length; i += 1) {
    const [dx, dy] = NEIGHBOURS[i % NEIGHBOURS.length] ?? [0, 0];
    edgeCost[i] = dx !== 0 && dy !== 0 ? DIAGONAL : 1;
  }

  taken.fill(0);

  for (const o of [...OBSTACLES, ...props]) {
    const gap = o.radius + body;
    const ox = tileCoord(o.x);
    const oy = tileCoord(o.y);

    for (let k = 0; k < 25; k += 1) {
      const i = tileIndex(ox - 2 + (k % 5), oy - 2 + Math.floor(k / 5));

      if (gapToStep(o, i, 0, 0) < gap) {
        taken[i] = 1;
      }

      for (const [n, [dx, dy]] of NEIGHBOURS.entries()) {
        if (gapToStep(o, i, dx, dy) < gap) {
          edgeCost[i * NEIGHBOURS.length + n] = SOLID_COST;
        }
      }
    }
  }
};

const daisGap = (x: number, y: number) =>
  Math.hypot(x - BOSS_POS.x, y - BOSS_POS.y) - BOSS_PLATFORM_RADIUS;

const routable = (i: number) =>
  open(i) && daisGap(tileCenter(i % GRID_N), tileCenter(Math.floor(i / GRID_N))) > DAIS_BERTH;

const canStep = (cx: number, cy: number, dx: number, dy: number) => {
  if (dx === 0 || dy === 0) {
    return linked(cx, cy, dx, dy);
  }

  return (
    linked(cx, cy, dx, 0) &&
    linked(cx, cy, 0, dy) &&
    linked(cx + dx, cy, 0, dy) &&
    linked(cx, cy + dy, dx, 0)
  );
};

const spread = ({ edgeCost }: Lanes, goal: number) => {
  const far = new Float32Array(GRID_N * GRID_N).fill(UNREACHED);
  far[goal] = 0;
  let front = [goal];

  while (front.length > 0) {
    const next = new Set<number>();

    for (const i of front) {
      const cx = i % GRID_N;
      const cy = Math.floor(i / GRID_N);
      const base = far[i] ?? 0;

      for (const [n, [dx, dy]] of NEIGHBOURS.entries()) {
        const to = i + dx + dy * GRID_N;

        if (!routable(to) || !canStep(cx, cy, dx, dy)) {
          continue;
        }

        const d = base + (edgeCost[i * NEIGHBOURS.length + n] ?? 1);

        if (d + 1e-4 < (far[to] ?? 0)) {
          far[to] = d;
          next.add(to);
        }
      }
    }

    front = [...next];
  }

  return far;
};

const routeTo = (lanes: Lanes, goal: number) => {
  const { routes } = lanes;
  const known = routes.get(goal);

  if (known) {
    routes.delete(goal);
    routes.set(goal, known);

    return known;
  }

  const far = spread(lanes, goal);
  routes.set(goal, far);

  if (routes.size > FIELD_CACHE) {
    const [oldest] = routes.keys();

    if (oldest !== undefined) {
      routes.delete(oldest);
    }
  }

  return far;
};

/** Can a body go straight from a to b without meeting a wall? */
export const clearWalk = (ax: number, ay: number, bx: number, by: number, radius = 0.6) => {
  const far = Math.hypot(bx - ax, by - ay);

  if (far < 1e-3) {
    return true;
  }

  const ux = (bx - ax) / far;
  const uy = (by - ay) / far;
  const beside = Math.min(far, Math.max(0, (BOSS_POS.x - ax) * ux + (BOSS_POS.y - ay) * uy));
  const passes = beside > 0 && beside < far;

  if (passes && daisGap(ax + ux * beside, ay + uy * beside) < radius) {
    return false;
  }

  for (const side of [-radius, radius]) {
    const ox = ax - uy * side;
    const oy = ay + ux * side;
    let cx = tileCoord(ox);
    let cy = tileCoord(oy);

    for (let d = 0.35; d < far + 0.35; d += 0.35) {
      const reach = Math.min(d, far);
      const nx = tileCoord(ox + ux * reach);
      const ny = tileCoord(oy + uy * reach);

      if (nx === cx && ny === cy) {
        continue;
      }

      const dx = Math.sign(nx - cx);
      const dy = Math.sign(ny - cy);

      if (!canStep(cx, cy, dx, dy)) {
        return false;
      }

      cx = nx;
      cy = ny;
    }
  }

  return true;
};

const goalTile = (x: number, y: number) => {
  const cx = tileCoord(x);
  const cy = tileCoord(y);

  return routable(tileIndex(cx, cy)) ? tileIndex(cx, cy) : nearestOpen(cx, cy, routable);
};

/** Walking distance between two points, in world units. */
export const walkDistance = (ax: number, ay: number, bx: number, by: number) => {
  const d = routeTo(NARROW, goalTile(bx, by))[goalTile(ax, ay)] ?? UNREACHED;

  return d >= UNREACHED ? Infinity : d * TILE;
};

interface Solid extends Vec2 {
  radius: number;
}

const inTheWay = (ax: number, ay: number, to: Vec2, radius: number) => {
  const far = Math.hypot(to.x - ax, to.y - ay) || 1;
  const ux = (to.x - ax) / far;
  const uy = (to.y - ay) / far;
  let nearest = far;
  let hit: Solid | null = null;

  for (const list of [OBSTACLES, props]) {
    for (const o of list) {
      const along = (o.x - ax) * ux + (o.y - ay) * uy;
      const across = (o.x - ax) * uy - (o.y - ay) * ux;

      if (along > 0 && along < nearest && Math.abs(across) < o.radius + radius - TOUCH) {
        nearest = along;
        hit = o;
      }
    }
  }

  return hit;
};

const openWalk = (ax: number, ay: number, to: Vec2, radius: number) =>
  clearWalk(ax, ay, to.x, to.y, radius) && !inTheWay(ax, ay, to, radius);

const LOOK_AHEAD = 7;
const ARRIVED = 0.3;

const downhill = ({ edgeCost }: Lanes, far: Float32Array, from: number) => {
  const cx = from % GRID_N;
  const cy = Math.floor(from / GRID_N);
  let to = from;
  let least = far[from] ?? UNREACHED;

  for (const [n, [dx, dy]] of NEIGHBOURS.entries()) {
    const i = from + dx + dy * GRID_N;
    const d = (far[i] ?? UNREACHED) + (edgeCost[from * NEIGHBOURS.length + n] ?? 1);

    if (
      routable(i) &&
      canStep(cx, cy, dx, dy) &&
      (far[i] ?? UNREACHED) < UNREACHED &&
      d <= least + 1e-3
    ) {
      to = i;
      least = d - 1e-3;
    }
  }

  return to;
};

const tilePoint = (i: number) => ({
  x: tileCenter(i % GRID_N),
  y: tileCenter(Math.floor(i / GRID_N)),
});

const joinRoute = ({ taken }: Lanes, far: Float32Array, ax: number, ay: number, radius: number) => {
  const here = goalTile(ax, ay);
  let best = here;
  let least = Infinity;

  for (const [dx, dy] of [[0, 0] as const, ...NEIGHBOURS]) {
    const i = here + dx + dy * GRID_N;

    if (taken[i] === 1 || !routable(i)) {
      continue;
    }

    const p = tilePoint(i);
    const shut = openWalk(ax, ay, p, radius) ? 0 : SOLID_COST;
    const d = (far[i] ?? UNREACHED) + Math.hypot(p.x - ax, p.y - ay) / TILE + shut;

    if (d < least) {
      best = i;
      least = d;
    }
  }

  return best;
};

const lastTile = ({ taken }: Lanes, to: Vec2, radius: number) => {
  const own = goalTile(to.x, to.y);

  if (taken[own] === 0) {
    return own;
  }

  let best = own;
  let least = Infinity;

  for (let k = 0; k < 25; k += 1) {
    const i = own + (k % 5) - 2 + (Math.floor(k / 5) - 2) * GRID_N;
    const p = tilePoint(i);
    const d = Math.hypot(p.x - to.x, p.y - to.y);

    if (d < least && taken[i] === 0 && routable(i) && openWalk(p.x, p.y, to, radius)) {
      best = i;
      least = d;
    }
  }

  return best;
};

/** Where to head next to get from a to b: b itself when the way is clear, else
 *  the farthest point of the shortest path that can be walked to directly. A
 *  pure function of its arguments, so every client agrees. */
export const nextWaypoint = (ax: number, ay: number, bx: number, by: number, radius = BODY) => {
  if (openWalk(ax, ay, { x: bx, y: by }, radius)) {
    return { x: bx, y: by };
  }

  const lanes = lanesOf(radius);
  const far = routeTo(lanes, lastTile(lanes, { x: bx, y: by }, radius));
  let at = joinRoute(lanes, far, ax, ay, radius);
  let best = tilePoint(at);

  if (Math.hypot(best.x - ax, best.y - ay) < ARRIVED) {
    best = tilePoint(downhill(lanes, far, at));
  }

  for (let k = 0; k < LOOK_AHEAD; k += 1) {
    const to = downhill(lanes, far, at);

    if (to === at) {
      break;
    }

    at = to;
    const p = tilePoint(at);

    if (openWalk(ax, ay, p, radius)) {
      best = p;
    }
  }

  return best;
};

const SOLID_MARGIN = 0.35;

const pastSolid = (ax: number, ay: number, to: Vec2, o: Solid, radius: number) => {
  const far = Math.hypot(o.x - ax, o.y - ay) || 1;
  const ux = (o.x - ax) / far;
  const uy = (o.y - ay) / far;
  const gap = o.radius + radius + SOLID_MARGIN;
  const near = (to.x - ax) * -uy + (to.y - ay) * ux >= 0 ? 1 : -1;

  for (const side of [near, -near]) {
    const p = { x: o.x - uy * gap * side, y: o.y + ux * gap * side };

    if (clearWalk(ax, ay, p.x, p.y, radius)) {
      return p;
    }
  }

  return to;
};

/** Unit heading to walk from a toward b, round trees, cliffs and stones. */
export const heading = (ax: number, ay: number, bx: number, by: number, radius = 0.6) => {
  const way = nextWaypoint(ax, ay, bx, by, radius);
  const solid = inTheWay(ax, ay, way, radius);
  const to = solid ? pastSolid(ax, ay, way, solid, radius) : way;
  const d = Math.hypot(to.x - ax, to.y - ay);

  return d < 1e-3 ? { x: 0, y: 0 } : { x: (to.x - ax) / d, y: (to.y - ay) / d };
};

const rebuild = () => {
  buildWalls();

  for (const lanes of [NARROW, WIDE]) {
    priceSteps(lanes);
    lanes.routes.clear();
  }
};

rebuild();

onTilesChanged(rebuild);
