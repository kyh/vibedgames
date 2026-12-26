import { TILE } from "../config.ts";
import { CELL } from "./grid.ts";
import type { Grid } from "./grid.ts";

/** A run of floor a body can stand along: columns x0..x1, feet in row r. */
export interface Surf {
  x0: number;
  x1: number;
  r: number;
}

const PLAIN_RISE = 3;
const DASH_RISE = 5;
const UP_GAP = 5;
const DASH_GAP = 2;
const DOWN_GAP = 6;
const SIDE = 12;
const EDGE = 4;
const INSET = 12;
const AT_TAKEOFF = 6;
const BODY_HALF = 6;

export type NavPoint = {
  x: number;
  y: number;
};

export interface NavBody extends NavPoint {
  grounded: boolean;
}

export interface NavStep {
  /** Where to steer, in px from the player. */
  dx: number;
  /** The surface being climbed to, in px from the feet (negative = above); 0 when already level. */
  dy: number;
  /** The run-up is done: take off now. */
  jump: boolean;
  /** Hold down to fall through the jump-through platform underfoot. */
  drop: boolean;
  /** Where the hop comes down, for a body that leaps ballistically; null while walking. */
  land: NavPoint | null;
}

const left = (s: Surf) => s.x0 * TILE;
const right = (s: Surf) => (s.x1 + 1) * TILE;
const top = (s: Surf) => (s.r + 1) * TILE;
const hgap = (a: Surf, b: Surf) => Math.max(0, b.x0 - a.x1 - 1, a.x0 - b.x1 - 1);

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

const into = (s: Surf, x: number) =>
  right(s) - left(s) < INSET * 2
    ? (left(s) + right(s)) / 2
    : clamp(x, left(s) + INSET, right(s) - INSET);

const standable = (g: Grid, x: number, r: number) => {
  const open = (row: number) => !g.isSolidCell(x, row) && !g.isOneWayCell(x, row);

  return (
    (g.isSolidCell(x, r + 1) || g.isOneWayCell(x, r + 1)) &&
    open(r) &&
    open(r - 1) &&
    g.cell(x, r) !== CELL.spike
  );
};

const surfacesFromGrid = (g: Grid) => {
  const out: Surf[] = [];

  for (let r = 1; r < g.rows - 1; r += 1) {
    let x0 = -1;

    for (let x = 0; x <= g.cols; x += 1) {
      const stand = x < g.cols && standable(g, x, r);

      if (stand && x0 < 0) {
        x0 = x;
      } else if (!stand && x0 >= 0) {
        out.push({ r, x0, x1: x - 1 });
        x0 = -1;
      }
    }
  }

  return out;
};

const headroom = (grid: Grid, x: number, a: Surf, b: Surf, straightUp: boolean) => {
  const c0 = Math.floor((x - BODY_HALF) / TILE);
  const c1 = Math.floor((x + BODY_HALF - 0.01) / TILE);

  for (let r = straightUp ? b.r - 1 : b.r; r <= a.r; r += 1) {
    if (grid.isSolidCell(c0, r) || grid.isSolidCell(c1, r)) {
      return false;
    }
  }

  return true;
};

const takeoff = (grid: Grid, a: Surf, b: Surf, x: number) => {
  const lo = Math.max(left(a), left(b));
  const hi = Math.min(right(a), right(b));

  if (lo >= hi) {
    const edge =
      right(b) <= left(a)
        ? Math.max(left(a) + EDGE, right(b) + SIDE)
        : Math.min(right(a) - EDGE, left(b) - SIDE);

    return headroom(grid, edge, a, b, false) ? edge : null;
  }

  const under = into(b, clamp(x, lo, hi));

  if (grid.isOneWayCell(Math.floor(under / TILE), b.r + 1)) {
    return headroom(grid, under, a, b, true) ? under : null;
  }

  const sides = [left(b) - SIDE, right(b) + SIDE].filter(
    (sx) => sx >= left(a) + EDGE && sx <= right(a) - EDGE && headroom(grid, sx, a, b, true),
  );

  const [nearest] = sides.toSorted((p, q) => Math.abs(p - x) - Math.abs(q - x));

  return nearest ?? null;
};

const HOP_ARC = 1;

const airway = (grid: Grid, a: Surf, b: Surf) => {
  const from = b.x0 > a.x1 ? a.x1 : a.x0;
  const to = b.x0 > a.x1 ? b.x0 : b.x1;
  const high = Math.min(a.r, b.r);

  const clear = (c0: number, c1: number, r0: number, r1: number) => {
    for (let r = r0; r <= r1; r += 1) {
      for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c += 1) {
        if (grid.isSolidCell(c, r)) {
          return false;
        }
      }
    }

    return true;
  };

  for (let feet = high; feet >= high - HOP_ARC; feet -= 1) {
    if (
      clear(from, to, feet - 1, feet) &&
      clear(from, from, feet - 1, a.r) &&
      clear(to, to, feet - 1, b.r)
    ) {
      return true;
    }
  }

  return false;
};

const trapdoor = (grid: Grid, s: Surf, x: number, lo: number, hi: number) => {
  let best: number | null = null;
  let c0 = -1;

  for (let c = Math.floor(lo / TILE); c <= Math.floor(hi / TILE); c += 1) {
    const open = c * TILE < hi && grid.isOneWayCell(c, s.r + 1);

    if (open && c0 < 0) {
      c0 = c;
    } else if (!open && c0 >= 0) {
      const spot = into({ r: s.r, x0: c0, x1: c - 1 }, x);
      best = best === null || Math.abs(spot - x) < Math.abs(best - x) ? spot : best;
      c0 = -1;
    }
  }

  return best;
};

const wayDown = (grid: Grid, a: Surf, b: Surf) => {
  const lo = Math.max(left(a), left(b));
  const hi = Math.min(right(a), right(b));

  if (trapdoor(grid, a, lo, lo, hi) !== null) {
    return true;
  }

  return !grid.isSolidCell(a.x0 - 1, a.r) || !grid.isSolidCell(a.x1 + 1, a.r);
};

const hopCost = (grid: Grid, a: Surf, b: Surf) => {
  const rise = a.r - b.r;
  const gap = hgap(a, b);

  if (rise > DASH_RISE) {
    return null;
  }

  let reach = DOWN_GAP;

  if (rise > PLAIN_RISE) {
    reach = DASH_GAP;
  } else if (rise >= 0) {
    reach = UP_GAP;
  }

  if (gap > reach || (rise >= 0 && takeoff(grid, a, b, left(a)) === null)) {
    return null;
  }

  const apart = Math.max(a.x0, b.x0) > Math.min(a.x1, b.x1);

  if (apart ? !airway(grid, a, b) : rise < 0 && !wayDown(grid, a, b)) {
    return null;
  }

  return 1 + (rise > PLAIN_RISE ? 1.5 : 0) + gap * 0.2;
};

interface Hop {
  from: Surf;
  cost: number;
}

const navGraph = (grid: Grid) => {
  const hopsInto = new Map<Surf, Hop[]>();
  const routes = new Map<Surf, Map<Surf, Surf>>();
  const surfs = surfacesFromGrid(grid);

  for (const to of surfs) {
    const hops: Hop[] = [];

    for (const from of surfs) {
      const cost = from === to ? null : hopCost(grid, from, to);

      if (cost !== null) {
        hops.push({ cost, from });
      }
    }

    hopsInto.set(to, hops);
  }

  const towards = (goal: Surf) => {
    const known = routes.get(goal);

    if (known) {
      return known;
    }

    const next = new Map<Surf, Surf>();
    const cost = new Map<Surf, number>([[goal, 0]]);
    const open = new Set<Surf>([goal]);

    while (open.size > 0) {
      let near: Surf | null = null;

      for (const s of open) {
        if (near === null || (cost.get(s) ?? 0) < (cost.get(near) ?? 0)) {
          near = s;
        }
      }

      if (near === null) {
        break;
      }

      open.delete(near);

      for (const hop of hopsInto.get(near) ?? []) {
        const total = (cost.get(near) ?? 0) + hop.cost;

        if (total < (cost.get(hop.from) ?? Number.POSITIVE_INFINITY)) {
          cost.set(hop.from, total);
          next.set(hop.from, near);
          open.add(hop.from);
        }
      }
    }

    routes.set(goal, next);

    return next;
  };

  return { surfs, towards };
};

const graphs = new WeakMap<Grid, ReturnType<typeof navGraph>>();

const graphOf = (grid: Grid) => {
  let found = graphs.get(grid);

  if (!found) {
    found = navGraph(grid);
    graphs.set(grid, found);
  }

  return found;
};

export const surfacesOf = (grid: Grid) => graphOf(grid).surfs;

const surfaceAt = (surfs: readonly Surf[], p: NavPoint) => {
  const r = Math.round(p.y / TILE) - 1;
  const cx = Math.floor(p.x / TILE);

  return (
    surfs.find((s) => s.r === r && cx >= s.x0 && cx <= s.x1) ??
    surfs.find((s) => s.r === r && cx >= s.x0 - 1 && cx <= s.x1 + 1) ??
    null
  );
};

const surfaceUnder = (surfs: readonly Surf[], p: NavPoint) => {
  const r = Math.ceil(p.y / TILE - 0.5) - 1;
  const cx = Math.floor(p.x / TILE);
  let best: Surf | null = null;

  for (const s of surfs) {
    if (s.r >= r && cx >= s.x0 && cx <= s.x1 && (best === null || s.r < best.r)) {
      best = s;
    }
  }

  return best;
};

const direct = (body: NavBody, target: NavPoint) => {
  const dx = target.x - body.x;
  const dy = target.y - body.y;

  return { drop: dy > TILE, dx, dy, jump: dy < -TILE && Math.abs(dx) < 4 * TILE, land: null };
};

/** The floor closest to a point with headroom for a body this size, and where on it to land. */
export const footing = (grid: Grid, at: NavPoint, hw: number, h: number) => {
  let best: NavPoint | null = null;
  let far = Number.POSITIVE_INFINITY;

  for (const s of surfacesOf(grid)) {
    const spot = { x: clamp(at.x, left(s) + hw, right(s) - hw), y: top(s) };
    const below = spot.y >= at.y - TILE;
    const miss = Math.abs(spot.x - at.x) + Math.abs(spot.y - at.y) * (below ? 1 : 2);

    if (miss < far && !grid.solidInRect(spot.x - hw, spot.y - h, spot.x + hw, spot.y - 1)) {
      best = spot;
      far = miss;
    }
  }

  return best;
};

/** Whether a body standing at `from` can work its way to `to`. */
export const canReach = (grid: Grid, from: NavPoint, to: NavPoint) => {
  const graph = graphOf(grid);
  const start = surfaceUnder(graph.surfs, from);
  const goal = surfaceUnder(graph.surfs, to);

  return start !== null && goal !== null && (start === goal || graph.towards(goal).has(start));
};

/**
 * One target's route, replanned every frame the player stands somewhere. A hop
 * in flight keeps its landing surface — the standing surface is gone then, and
 * replanning from thin air would steer the player back under the ledge.
 */
export class Navigator {
  private grid: Grid | null = null;
  private standing: Surf | null = null;
  private heading: Surf | null = null;
  private launch: number | null = null;

  step(grid: Grid, body: NavBody, target: NavPoint) {
    if (grid !== this.grid) {
      this.grid = grid;
      this.standing = null;
      this.heading = null;
      this.launch = null;
    }

    const graph = graphOf(grid);
    const { surfs } = graph;

    if (body.grounded) {
      this.standing = surfaceAt(surfs, body) ?? this.standing;
      this.heading = null;
    }

    const goal = surfaceUnder(surfs, target);
    const cur = this.standing;

    if (!cur || !goal) {
      return direct(body, target);
    }

    if (!body.grounded && this.heading) {
      return this.airborne(body, this.heading, target, goal);
    }

    if (cur === goal) {
      return { drop: false, dx: target.x - body.x, dy: 0, jump: false, land: null };
    }

    const next = graph.towards(goal).get(cur);

    if (!next) {
      return direct(body, target);
    }

    this.heading = next;

    return body.grounded
      ? this.grounded(grid, body, cur, next, target.x)
      : this.airborne(body, next, target, goal);
  }

  private airborne(body: NavBody, next: Surf, target: NavPoint, goal: Surf) {
    const dy = top(next) - body.y;
    const over = next === goal ? into(next, target.x) : into(next, body.x);
    const aim = dy < 0 && this.launch !== null ? this.launch : over;

    return { drop: dy > TILE, dx: aim - body.x, dy, jump: false, land: null };
  }

  private grounded(grid: Grid, body: NavBody, cur: Surf, next: Surf, targetX: number) {
    const dy = top(next) - body.y;

    if (next.r <= cur.r) {
      const from = takeoff(grid, cur, next, body.x) ?? into(next, body.x);
      const ready = Math.abs(from - body.x) <= AT_TAKEOFF;
      const straightUp = Math.max(left(cur), left(next)) < Math.min(right(cur), right(next));
      this.launch = straightUp ? from : null;
      const aim = ready && !straightUp ? into(next, body.x) : from;

      return {
        drop: false,
        dx: aim - body.x,
        dy,
        jump: ready,
        land: { x: into(next, from), y: top(next) },
      };
    }

    this.launch = null;
    const lo = Math.max(left(cur), left(next));
    const hi = Math.min(right(cur), right(next));

    if (lo < hi) {
      const over = trapdoor(grid, cur, body.x, lo, hi);

      if (over !== null) {
        const ready = Math.abs(over - body.x) <= AT_TAKEOFF;

        return { drop: ready, dx: over - body.x, dy, jump: false, land: null };
      }
    }

    const mid = (left(cur) + right(cur)) / 2;
    const wantLeft = lo < hi ? targetX < mid : (left(next) + right(next)) / 2 < mid;
    const openLeft = !grid.isSolidCell(cur.x0 - 1, cur.r);
    const openRight = !grid.isSolidCell(cur.x1 + 1, cur.r);
    const goLeft = wantLeft ? openLeft || !openRight : !openRight;
    const pastLip = goLeft ? left(cur) - TILE : right(cur) + TILE;
    const aim = lo < hi ? pastLip : into(next, body.x);
    const wide = hgap(cur, next) > 1;
    const atEdge = aim < body.x ? body.x - left(cur) < SIDE : right(cur) - body.x < SIDE;

    return {
      drop: false,
      dx: aim - body.x,
      dy,
      jump: wide && atEdge,
      land: { x: into(next, body.x), y: top(next) },
    };
  }
}
