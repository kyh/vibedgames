import { BASE_SPEED, FUSE, SPEED_STEP, ZONE_WARN } from "../shared/constants.ts";
import { hash2 } from "../shared/random.ts";
import { CELL, DIRS, idx, inside } from "./map.ts";
import type { Body, World } from "./world.ts";
import { cellX, cellY } from "./world.ts";

/**
 * Bots: they read the board each think, run from blasts and the zone, open
 * crates, chase pick-ups and hunt anyone in a straight line. Each has a
 * temper (how quick, how bold, how careless) so a field of them thins out
 * the way a lobby of people would.
 */

interface Temper {
  /** Seconds between thinks. */
  think: number;
  /** 0–1: how keen to bomb at a rival rather than a crate. */
  bold: number;
  /** Chance a think skips the escape check: the bot that walks into its own blast. */
  careless: number;
  /** Seconds the bot waits after a bomb lands near it before it reads it. */
  slow: number;
}

interface Mind {
  temper: Temper;
  next: number;
  path: number[];
  /** Earliest time the bot may set another bomb. */
  bombGap: number;
  /** The bomb it means to set on reaching the end of its path. */
  armOnArrive: boolean;
  /** A per-bot number for its dice, so a seed replays the same round. */
  seed: number;
}

const idSeed = (id: string) => {
  let h = 17;

  for (const ch of id) {
    h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 1_000_003;
  }

  return h;
};

const roll = (mind: Mind, now: number, k: number) => hash2(mind.seed, Math.floor(now * 20), k);

const INF = Number.POSITIVE_INFINITY;

const speedOf = (body: Body) => BASE_SPEED + body.speedUps * SPEED_STEP;

export class Bots {
  private readonly minds = new Map<string, Mind>();
  /** Earliest time each cell is in a blast, from bombs set now. Rebuilt each frame. */
  danger = new Float64Array(0);
  private dangerAt = -1;

  mind(body: Body): Mind {
    let mind = this.minds.get(body.id);

    if (!mind) {
      const seed = idSeed(body.id);
      const r = (k: number) => hash2(seed, k, body.skin);
      mind = {
        armOnArrive: false,
        seed,
        bombGap: 0,
        next: 0,
        path: [],
        temper: {
          bold: 0.25 + r(1) * 0.7,
          careless: 0.003 + r(2) * r(2) * 0.03,
          slow: 0.05 + r(3) * 0.3,
          think: 0.14 + r(4) * 0.2,
        },
      };
      this.minds.set(body.id, mind);
    }

    return mind;
  }

  reset() {
    this.minds.clear();
    this.dangerAt = -1;
  }

  forget(id: string) {
    this.minds.delete(id);
  }

  /** When each cell burns next: blasts now, bombs by their (chained) fuses, the zone by its schedule. */
  read(world: World, now: number) {
    if (this.dangerAt === now) {
      return this.danger;
    }

    const g = world.grid;
    const n = g * g;

    if (this.danger.length !== n) {
      this.danger = new Float64Array(n);
    }

    const {danger} = this;
    danger.fill(INF);

    for (let cell = 0; cell < n; cell += 1) {
      if ((world.fireUntil[cell] ?? 0) > now) {
        danger[cell] = now;
      }

      const fall = (world.falls[cell] ?? INF) + world.go;

      if (fall - now < ZONE_WARN + 2.5) {
        danger[cell] = Math.min(danger[cell] ?? INF, fall);
      }
    }

    const bombs = [...world.bombs.values()].map((bomb) => ({
      at: bomb.at,
      cells: world.blastCells(bomb).cells,
      cell: bomb.cell,
    }));

    for (let pass = 0; pass < 3; pass += 1) {
      for (const a of bombs) {
        for (const b of bombs) {
          if (a !== b && a.at < b.at && a.cells.includes(b.cell)) {
            b.at = a.at;
          }
        }
      }
    }

    for (const bomb of bombs) {
      for (const cell of bomb.cells) {
        danger[cell] = Math.min(danger[cell] ?? INF, bomb.at);
      }
    }

    this.dangerAt = now;

    return danger;
  }

  /** Thinks and moves every live bot. `rivals` are all bodies a bot may hunt. */
  step(world: World, now: number, dt: number, place: (body: Body) => void) {
    const danger = this.read(world, now);

    for (const body of world.bodies.values()) {
      if (!body.bot || !body.alive) {
        continue;
      }

      const mind = this.mind(body);

      if (now >= mind.next || this.pathBlocked(world, mind, danger, now)) {
        mind.next = now + mind.temper.think;
        this.think(world, body, mind, danger, now, place);
      }

      this.walk(world, body, mind, dt);
    }
  }

  /**
   * The same brain, steering a person's body instead of moving it: which
   * way to press and whether to set a bomb now. For playtests and demos.
   */
  advise(world: World, body: Body, now: number) {
    const danger = this.read(world, now);
    const mind = this.mind(body);
    let bomb = false;

    if (now >= mind.next || this.pathBlocked(world, mind, danger, now)) {
      mind.next = now + mind.temper.think;
      this.think(world, body, mind, danger, now, () => {
        bomb = true;
      });
    }

    let next = mind.path[0];

    while (next !== undefined && Math.abs(cellX(next, world.grid) - body.x) + Math.abs(cellY(next, world.grid) - body.y) < 0.06) {
      mind.path.shift();
      next = mind.path[0];
    }

    if (next === undefined) {
      const ddx = Math.round(body.x) - body.x;
      const ddy = Math.round(body.y) - body.y;

      return { bomb, dx: Math.abs(ddx) > 0.05 ? Math.sign(ddx) : 0, dy: Math.abs(ddx) <= 0.05 && Math.abs(ddy) > 0.05 ? Math.sign(ddy) : 0 };
    }

    const ddx = cellX(next, world.grid) - body.x;
    const ddy = cellY(next, world.grid) - body.y;

    return Math.abs(ddx) >= Math.abs(ddy) ? { bomb, dx: Math.sign(ddx), dy: 0 } : { bomb, dx: 0, dy: Math.sign(ddy) };
  }

  private pathBlocked(world: World, mind: Mind, danger: Float64Array, now: number) {
    const next = mind.path[0];

    if (next === undefined) {
      return false;
    }

    return (danger[next] ?? INF) < now + 0.45 || world.cells[next] !== CELL.floor || world.bombAt(next) !== null;
  }

  private walk(world: World, body: Body, mind: Mind, dt: number) {
    const next = mind.path[0];

    if (next === undefined) {
      const tx = Math.round(body.x);
      const ty = Math.round(body.y);
      const ix = Math.abs(tx - body.x) > 0.04 ? Math.sign(tx - body.x) : 0;
      const iy = ix === 0 && Math.abs(ty - body.y) > 0.04 ? Math.sign(ty - body.y) : 0;
      world.move(body, ix, iy, dt);

      return;
    }

    const tx = cellX(next, world.grid);
    const ty = cellY(next, world.grid);
    const ddx = tx - body.x;
    const ddy = ty - body.y;

    if (Math.abs(ddx) + Math.abs(ddy) <= speedOf(body) * dt + 1e-3) {
      body.pace = Math.hypot(ddx, ddy) / Math.max(dt, 1e-3);

      if (Math.hypot(ddx, ddy) > 1e-3) {
        body.face = Math.atan2(ddy, ddx);
      }

      body.x = tx;
      body.y = ty;
      mind.path.shift();

      return;
    }

    if (Math.abs(ddx) >= Math.abs(ddy)) {
      world.move(body, Math.sign(ddx), 0, dt);
    } else {
      world.move(body, 0, Math.sign(ddy), dt);
    }
  }

  private search(world: World, body: Body, danger: Float64Array, now: number, extra?: { cells: Set<number>; at: number }) {
    const g = world.grid;
    const start = idx(Math.round(body.x), Math.round(body.y), g);
    const parent = new Map<number, number>([[start, -1]]);
    const arrive = new Map<number, number>([[start, now]]);
    const queue = [start];
    const stride = 1 / speedOf(body);
    const limit = 14;

    for (let head = 0; head < queue.length; head += 1) {
      const at = queue[head] ?? start;
      const t = arrive.get(at) ?? now;

      if (t - now > limit * stride) {
        continue;
      }

      const x = cellX(at, g);
      const y = cellY(at, g);

      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        const n = idx(nx, ny, g);

        if (!inside(nx, ny, g) || parent.has(n) || world.cells[n] !== CELL.floor) {
          continue;
        }

        if (world.bombAt(n) && !body.through.has(n)) {
          continue;
        }

        const tn = t + stride;
        const d = Math.min(danger[n] ?? INF, extra?.cells.has(n) === true ? extra.at : INF);

        if (d < tn + 0.35 && d + 0.75 > t) {
          continue;
        }

        parent.set(n, at);
        arrive.set(n, tn);
        queue.push(n);
      }
    }

    return { arrive, parent, start };
  }

  private pathTo(parent: Map<number, number>, goal: number) {
    const path: number[] = [];
    let at = goal;

    while ((parent.get(at) ?? -1) !== -1) {
      path.unshift(at);
      at = parent.get(at) ?? -1;
    }

    return path;
  }

  private safe(danger: Float64Array, cell: number, extra?: Set<number>) {
    return (danger[cell] ?? INF) === INF && extra?.has(cell) !== true;
  }

  private refuge(world: World, body: Body, danger: Float64Array, now: number, extra?: { cells: Set<number>; at: number }) {
    const { arrive, parent } = this.search(world, body, danger, now, extra);
    let best = -1;
    let bestT = INF;

    for (const [cell, t] of arrive) {
      if (this.safe(danger, cell, extra?.cells) && t < bestT) {
        best = cell;
        bestT = t;
      }
    }

    return best === -1 ? null : this.pathTo(parent, best);
  }

  private think(
    world: World,
    body: Body,
    mind: Mind,
    danger: Float64Array,
    now: number,
    place: (body: Body) => void,
  ) {
    const g = world.grid;
    const here = idx(Math.round(body.x), Math.round(body.y), g);
    const threat = danger[here] ?? INF;

    if (threat < INF) {
      const fresh = [...world.bombs.values()].some(
        (b) => b.owner !== body.id && now - b.set < mind.temper.slow,
      );

      if (!fresh || threat - now < 0.8) {
        const path = this.refuge(world, body, danger, now);
        mind.path = path ?? [];
        mind.armOnArrive = false;

        return;
      }
    }

    if (mind.armOnArrive && mind.path.length === 0) {
      mind.armOnArrive = false;
      this.tryBomb(world, body, mind, danger, now, place);

      return;
    }

    if (mind.path.length > 0 && !mind.armOnArrive && roll(mind, now, 1) < 0.5) {
      return;
    }

    if (this.rivalInLine(world, body, here) && roll(mind, now, 2) < mind.temper.bold) {
      if (this.tryBomb(world, body, mind, danger, now, place)) {
        return;
      }
    }

    const { arrive, parent } = this.search(world, body, danger, now);
    const zoneSoon = now - world.go + 9;
    let best = -1;
    let bestScore = 0;
    let bestArm = false;

    for (const [cell, t] of arrive) {
      if (!this.safe(danger, cell)) {
        continue;
      }

      const x = cellX(cell, g);
      const y = cellY(cell, g);
      const dist = (t - now) * speedOf(body);
      let score = 0;
      let arm = false;
      const pickup = world.pickupAt(cell);

      if (pickup) {
        score += 9;
      }

      if (world.activeBombs(body.id) < body.bombs && now >= mind.bombGap) {
        let crates = 0;

        for (const [dx, dy] of DIRS) {
          for (let r = 1; r <= body.range; r += 1) {
            const kind = world.cell(x + dx * r, y + dy * r);

            if (kind === CELL.crate || kind === CELL.grave) {
              crates += 1;
            }

            if (kind !== CELL.floor && kind !== CELL.water) {
              break;
            }
          }
        }

        if (crates > 0) {
          score += 2 + crates * 1.6;
          arm = true;
        }

        if (this.rivalInLine(world, body, cell)) {
          score += 3 + mind.temper.bold * 5;
          arm = true;
        }
      }

      if ((world.falls[cell] ?? INF) < zoneSoon) {
        score -= 20;
      }

      score -= (Math.abs(x - g / 2) + Math.abs(y - g / 2)) * 0.012;
      score /= 1 + dist * 0.35;
      score += hash2(cell, Math.floor(now), body.skin) * 0.15;

      if (score > bestScore) {
        bestScore = score;
        best = cell;
        bestArm = arm;
      }
    }

    if (best === -1) {
      mind.path = [];
      mind.armOnArrive = false;

      return;
    }

    mind.path = this.pathTo(parent, best);
    mind.armOnArrive = bestArm;

    if (mind.path.length === 0 && bestArm) {
      mind.armOnArrive = false;
      this.tryBomb(world, body, mind, danger, now, place);
    }
  }

  private rivalInLine(world: World, body: Body, from: number) {
    const g = world.grid;
    const x0 = cellX(from, g);
    const y0 = cellY(from, g);

    for (const other of world.bodies.values()) {
      if (!other.alive || other === body) {
        continue;
      }

      const ox = Math.round(other.x);
      const oy = Math.round(other.y);

      if (ox !== x0 && oy !== y0) {
        continue;
      }

      const d = Math.abs(ox - x0) + Math.abs(oy - y0);

      if (d === 0 || d > body.range) {
        continue;
      }

      const dx = Math.sign(ox - x0);
      const dy = Math.sign(oy - y0);
      let clear = true;

      for (let r = 1; r < d; r += 1) {
        const kind = world.cell(x0 + dx * r, y0 + dy * r);

        if (kind !== CELL.floor && kind !== CELL.water) {
          clear = false;
          break;
        }
      }

      if (clear) {
        return true;
      }
    }

    return false;
  }

  private tryBomb(
    world: World,
    body: Body,
    mind: Mind,
    danger: Float64Array,
    now: number,
    place: (body: Body) => void,
  ) {
    if (!world.canBomb(body) || now < mind.bombGap) {
      return false;
    }

    const cell = world.bombCell(body);
    const blast = new Set(world.blastCells({ cell, range: body.range }).cells);
    const careless = now - world.go > 12 && hash2(mind.seed, Math.floor(now / 6), 3) < mind.temper.careless;
    body.through.add(cell);
    const path = this.refuge(world, body, danger, now, { at: now + FUSE, cells: blast });

    if (!path && !careless) {
      body.through.delete(cell);
      mind.bombGap = now + 1.2;

      return false;
    }

    place(body);
    mind.bombGap = now + 0.4;
    mind.path = path ?? [];
    mind.next = now + 0.1;

    return true;
  }
}
