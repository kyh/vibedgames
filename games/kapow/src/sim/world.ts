import {
  BASE_SPEED,
  BODY_RADIUS,
  CHAIN_DELAY,
  DROP_CHANCE,
  FIRE_TIME,
  FUSE,
  GRID,
  MAX_BOMBS,
  MAX_RANGE,
  MAX_SPEED_UPS,
  PICKUPS,
  SPEED_STEP,
  START_BOMBS,
  START_RANGE,
} from "../shared/constants.ts";
import type { PickupKind } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import type { Rng } from "../shared/random.ts";
import { CELL, DIRS, generateMap, idx, inside, isBlocking } from "./map.ts";
import type { GameMap } from "./map.ts";
import { fallTable } from "./zone.ts";

export interface Body {
  id: string;
  name: string;
  skin: number;
  bot: boolean;
  x: number;
  y: number;
  /** Facing, radians on the board (0 = +x, π/2 = +y). */
  face: number;
  /** Cells a second the body moved last frame (for the walk cycle). */
  pace: number;
  alive: boolean;
  bombs: number;
  range: number;
  speedUps: number;
  kills: number;
  /** Finishing place once out: 1 is the winner. 0 while alive. */
  place: number;
  killer: string | null;
  diedAt: number;
  /** Bomb cells the body stood on when they were set: it may walk off them, not back on. */
  through: Set<number>;
  /** Which ways were open on the last diagonal input, to turn into a gap as it opens. */
  opens: Opens | null;
}

export interface Bomb {
  id: number;
  cell: number;
  owner: string;
  range: number;
  /** When it was set and when it goes off (sim seconds). */
  set: number;
  at: number;
}

export interface Fire {
  id: number;
  owner: string;
  center: number;
  cells: number[];
  at: number;
}

export interface Pickup {
  id: number;
  cell: number;
  kind: PickupKind;
  /** Where it flew from (a dead body's drop) and when it appeared. */
  from: number;
  at: number;
}

export type WorldEvent =
  | { type: "bomb"; bomb: Bomb }
  | { type: "fire"; fire: Fire }
  | { type: "crate"; cell: number; kind: number }
  | { type: "pickup"; pickup: Pickup }
  | { type: "take"; pickup: Pickup; body: string }
  | { type: "burn-pickup"; pickup: Pickup }
  | { type: "death"; body: Body; cause: "fire" | "zone" }
  | { type: "zone"; cell: number };

interface Opens {
  x: boolean;
  y: boolean;
  pickY: boolean;
}

const diagonalPicksY = (was: Opens | null, canX: boolean, canY: boolean, yMore: boolean) => {
  if (canX !== canY) {
    return canY;
  }

  if (!canX || was === null) {
    return yMore;
  }

  if (was.x !== was.y) {
    return !was.y;
  }

  return was.pickY;
};

const speedOf = (body: Body) => BASE_SPEED + body.speedUps * SPEED_STEP;

export const cellX = (cell: number, grid = GRID) => cell % grid;
export const cellY = (cell: number, grid = GRID) => Math.trunc(cell / grid);

export const newBody = (id: string, name: string, skin: number, bot: boolean, x = 0, y = 0) => {
  const body: Body = {
    alive: true,
    bombs: START_BOMBS,
    bot,
    diedAt: 0,
    face: Math.PI / 2,
    id,
    kills: 0,
    killer: null,
    name,
    opens: null,
    pace: 0,
    place: 0,
    range: START_RANGE,
    skin,
    speedUps: 0,
    through: new Set(),
    x,
    y,
  };

  return body;
};

const BURN_RADIUS = 0.15;

/**
 * One round's board and everything on it. The host steps it in full; a guest
 * keeps the same object in step from the host's writes and moves only its own
 * body through it.
 */
export class World {
  readonly grid: number;
  readonly map: GameMap;
  readonly cells: Uint8Array;
  /** Sim time each cell's blast cools, and who set it. */
  readonly fireUntil: Float64Array;
  readonly fireOwner: (string | null)[];
  /** Burn count per cell, for the scorch marks. */
  readonly scorch: Uint8Array;
  /** Seconds after the go each cell is crushed by the zone. */
  readonly falls: Float32Array;
  readonly bodies = new Map<string, Body>();
  readonly bombs = new Map<number, Bomb>();
  readonly fires = new Map<number, Fire>();
  readonly pickups = new Map<number, Pickup>();
  /** Grave cells and whose they are. */
  readonly graves = new Map<number, string>();
  readonly events: WorldEvent[] = [];
  /** Sim time of the go. */
  go = 0;
  nextId = 1;
  private rng: Rng;
  /** How many have gone out, so places count down from the field. */
  out = 0;
  /** Cells the zone takes, in falling order, and how many have fallen. */
  readonly fallOrder: number[];
  zoneDone = 0;

  constructor(seed: number, players: number, go: number, grid = GRID) {
    this.grid = grid;
    this.map = generateMap(seed, players, grid);
    this.cells = new Uint8Array(this.map.cells);
    this.fireUntil = new Float64Array(grid * grid);
    this.fireOwner = Array.from({ length: grid * grid }, () => null);
    this.scorch = new Uint8Array(grid * grid);
    this.falls = fallTable(grid);
    this.go = go;
    this.rng = seeded(seed + 0x5e_ed);
    this.fallOrder = [...this.falls.keys()]
      .filter((cell) => Number.isFinite(this.falls[cell]))
      .toSorted((a, b) => (this.falls[a] ?? 0) - (this.falls[b] ?? 0));
  }

  /** Reseed the host's dice (a new host carries on with its own). */
  reseed(seed: number) {
    this.rng = seeded(seed);
  }

  cell(x: number, y: number) {
    return inside(x, y, this.grid) ? (this.cells[idx(x, y, this.grid)] ?? CELL.zone) : CELL.zone;
  }

  bombAt(cell: number) {
    for (const bomb of this.bombs.values()) {
      if (bomb.cell === cell) {
        return bomb;
      }
    }

    return null;
  }

  alive() {
    let n = 0;

    for (const body of this.bodies.values()) {
      if (body.alive) {
        n += 1;
      }
    }

    return n;
  }

  /** Can a body step into this cell (ignoring the bombs it stands on)? */
  open(x: number, y: number, body: Body | null) {
    if (isBlocking(this.cell(x, y))) {
      return false;
    }

    const at = idx(x, y, this.grid);
    const bomb = this.bombAt(at);

    return !bomb || (body !== null && body.through.has(at));
  }

  /**
   * Moves a body by the stick (`ix`, `iy`, each -1, 0 or 1 after snapping) for
   * `dt` seconds along the grid's lanes, sliding it round corners it is nearly
   * past, the way grid games forgive a turn pressed a hair early.
   */
  move(body: Body, ix: number, iy: number, dt: number) {
    if (!body.alive) {
      body.pace = 0;

      return;
    }

    const x0 = body.x;
    const y0 = body.y;
    let left = speedOf(body) * dt;

    let ax = 0;
    let ay = 0;

    if (ix !== 0 && iy !== 0) {
      const canX = this.canHead(body, Math.sign(ix), 0);
      const canY = this.canHead(body, 0, Math.sign(iy));
      const pickY = diagonalPicksY(body.opens, canX, canY, Math.abs(iy) > Math.abs(ix));
      body.opens = { pickY, x: canX, y: canY };

      if (pickY) {
        ay = Math.sign(iy);
      } else {
        ax = Math.sign(ix);
      }
    } else {
      body.opens = null;
      ax = Math.sign(ix);
      ay = Math.sign(iy);
    }

    if (ax !== 0 || ay !== 0) {
      for (let guard = 0; guard < 4 && left > 1e-6; guard += 1) {
        left = ax === 0 ? this.stepAxis(body, 0, ay, left) : this.stepAxis(body, ax, 0, left);
      }
    }

    const moved = Math.hypot(body.x - x0, body.y - y0);
    body.pace = dt > 0 ? moved / dt : 0;

    if (moved > 1e-4) {
      body.face = Math.atan2(body.y - y0, body.x - x0);
    } else if (ax !== 0 || ay !== 0) {
      body.face = Math.atan2(ay, ax);
    }

    this.forgetBombs(body);
  }

  private canHead(body: Body, dx: number, dy: number) {
    const cx = Math.round(body.x);
    const cy = Math.round(body.y);

    return this.open(cx + dx, cy + dy, body);
  }

  private stepAxis(body: Body, dx: number, dy: number, dist: number) {
    const along = dx === 0 ? "y" : "x";
    const across = dx === 0 ? "x" : "y";
    const dir = dx === 0 ? dy : dx;
    const lane = Math.round(body[across]);
    const off = body[across] - lane;
    const here = Math.round(body[along]);

    const at = (a: number, p: number) =>
      along === "x" ? this.open(a, p, body) : this.open(p, a, body);

    if (at(here + dir, lane)) {
      let rest = dist;

      if (Math.abs(off) > 1e-4) {
        const s = Math.min(dist, Math.abs(off));
        body[across] -= Math.sign(off) * s;
        rest -= s;
      }

      body[along] += dir * rest;

      return 0;
    }

    const lean = Math.sign(off);

    if (Math.abs(off) > 0.12 && at(here + dir, lane + lean) && at(here, lane + lean)) {
      const s = Math.min(dist, 1 - Math.abs(off));
      body[across] += lean * s;

      return dist - s;
    }

    const toCentre = (here - body[along]) * dir;

    if (toCentre > 1e-6) {
      body[along] += dir * Math.min(dist, toCentre);
    }

    return 0;
  }

  /** Cells a body's footprint overlaps. */
  footprint(x: number, y: number, r = BODY_RADIUS) {
    const out: number[] = [];

    for (let cy = Math.round(y - r); cy <= Math.round(y + r); cy += 1) {
      for (let cx = Math.round(x - r); cx <= Math.round(x + r); cx += 1) {
        if (inside(cx, cy, this.grid)) {
          out.push(idx(cx, cy, this.grid));
        }
      }
    }

    return out;
  }

  private forgetBombs(body: Body) {
    if (body.through.size === 0) {
      return;
    }

    const under = new Set(this.footprint(body.x, body.y, 0.45));

    for (const cell of body.through) {
      if (!under.has(cell)) {
        body.through.delete(cell);
      }
    }
  }

  /** Where a body would set a bomb now. */
  bombCell(body: Body) {
    return idx(Math.round(body.x), Math.round(body.y), this.grid);
  }

  activeBombs(owner: string) {
    let n = 0;

    for (const bomb of this.bombs.values()) {
      if (bomb.owner === owner) {
        n += 1;
      }
    }

    return n;
  }

  canBomb(body: Body) {
    const cell = this.bombCell(body);

    return (
      body.alive &&
      this.cells[cell] === CELL.floor &&
      !this.bombAt(cell) &&
      this.activeBombs(body.id) < body.bombs
    );
  }

  /** Sets a bomb (host, or a guest's prediction); lets every body standing on it walk off. */
  placeBomb(
    owner: string,
    cell: number,
    range: number,
    now: number,
    given?: number,
    at = now + FUSE,
  ) {
    const id = given ?? this.takeId();
    const bomb: Bomb = { at, cell, id, owner, range, set: now };
    this.nextId = Math.max(this.nextId, id + 1);
    this.bombs.set(id, bomb);

    for (const body of this.bodies.values()) {
      if (body.alive && this.footprint(body.x, body.y, BODY_RADIUS + 0.02).includes(cell)) {
        body.through.add(cell);
      }
    }

    this.events.push({ bomb, type: "bomb" });

    return bomb;
  }

  private takeId() {
    const id = this.nextId;
    this.nextId += 1;

    return id;
  }

  /** Cells a bomb's blast reaches, stopping at walls and at the first crate. */
  blastCells(bomb: Pick<Bomb, "cell" | "range">) {
    const g = this.grid;
    const x0 = cellX(bomb.cell, g);
    const y0 = cellY(bomb.cell, g);
    const cells = [bomb.cell];
    const stops: number[] = [];

    for (const [dx, dy] of DIRS) {
      for (let r = 1; r <= bomb.range; r += 1) {
        const x = x0 + dx * r;
        const y = y0 + dy * r;

        if (!inside(x, y, g)) {
          break;
        }

        const kind = this.cells[idx(x, y, g)];

        if (kind === CELL.hard || kind === CELL.pillar || kind === CELL.zone) {
          break;
        }

        cells.push(idx(x, y, g));

        if (kind === CELL.crate || kind === CELL.grave) {
          stops.push(idx(x, y, g));
          break;
        }
      }
    }

    return { cells, stops };
  }

  /** The host's fuses: every bomb due goes off, chains a hair apart. */
  detonate(now: number) {
    let any = true;

    while (any) {
      any = false;

      for (const bomb of this.bombs.values()) {
        if (bomb.at <= now) {
          this.explode(bomb, now);
          any = true;
          break;
        }
      }
    }
  }

  private explode(bomb: Bomb, now: number) {
    this.bombs.delete(bomb.id);
    const { cells } = this.blastCells(bomb);
    const fire: Fire = { at: now, cells, center: bomb.cell, id: this.takeId(), owner: bomb.owner };

    for (const cell of cells) {
      const other = this.bombAt(cell);

      if (other) {
        other.at = Math.min(other.at, now + CHAIN_DELAY);
      }
    }

    this.applyFire(fire, true);
  }

  /** Lights a blast's cells: crates open, loose pick-ups burn. `host` rolls the drops. */
  applyFire(fire: Fire, host: boolean) {
    this.fires.set(fire.id, fire);
    this.nextId = Math.max(this.nextId, fire.id + 1);
    this.events.push({ fire, type: "fire" });

    for (const cell of fire.cells) {
      this.fireUntil[cell] = Math.max(this.fireUntil[cell] ?? 0, fire.at + FIRE_TIME);
      this.fireOwner[cell] = fire.owner;
      this.scorch[cell] = Math.min(255, (this.scorch[cell] ?? 0) + 1);
      const kind = this.cells[cell];

      if (kind === CELL.crate || kind === CELL.grave) {
        this.openCell(cell);

        if (host && kind === CELL.crate && this.rng() < DROP_CHANCE) {
          this.dropPickup(cell, cell, fire.at + 0.25, this.rollKind());
        }
      }

      for (const pickup of this.pickups.values()) {
        if (pickup.cell === cell && pickup.at < fire.at - 0.05) {
          this.pickups.delete(pickup.id);
          this.events.push({ pickup, type: "burn-pickup" });
        }
      }
    }
  }

  openCell(cell: number) {
    const kind = this.cells[cell] ?? CELL.floor;

    if (kind !== CELL.crate && kind !== CELL.grave) {
      return;
    }

    this.cells[cell] = CELL.floor;
    this.graves.delete(cell);
    this.events.push({ cell, kind, type: "crate" });
  }

  private rollKind() {
    const r = this.rng();

    if (r < 0.38) {
      return "bomb";
    }

    return r < 0.74 ? "fire" : "speed";
  }

  dropPickup(cell: number, from: number, at: number, kind: PickupKind, given?: number) {
    const id = given ?? this.takeId();
    const pickup: Pickup = { at, cell, from, id, kind };
    this.nextId = Math.max(this.nextId, id + 1);
    this.pickups.set(id, pickup);
    this.events.push({ pickup, type: "pickup" });

    return pickup;
  }

  pickupAt(cell: number) {
    for (const pickup of this.pickups.values()) {
      if (pickup.cell === cell) {
        return pickup;
      }
    }

    return null;
  }

  /** A body standing on a pick-up takes it. Returns what it took. */
  collect(body: Body, now: number) {
    if (!body.alive) {
      return null;
    }

    const cell = this.bombCell(body);
    const pickup = this.pickupAt(cell);

    if (!pickup || pickup.at > now) {
      return null;
    }

    this.pickups.delete(pickup.id);
    grant(body, pickup.kind);
    this.events.push({ body: body.id, pickup, type: "take" });

    return pickup;
  }

  /** Is this spot in a blast now? Returns who lit it, or null. */
  burning(x: number, y: number, now: number) {
    for (const cell of this.footprint(x, y, BURN_RADIUS)) {
      if ((this.fireUntil[cell] ?? 0) > now) {
        return this.fireOwner[cell] ?? "";
      }
    }

    return null;
  }

  /** Has the zone crushed this spot by now? */
  crushed(x: number, y: number, now: number) {
    const cell = idx(Math.round(x), Math.round(y), this.grid);

    return (this.falls[cell] ?? 0) + this.go <= now;
  }

  /** Lets the zone fall on every cell due by `now`. */
  fallZone(now: number) {
    const since = now - this.go;

    while (this.zoneDone < this.fallOrder.length) {
      const cell = this.fallOrder[this.zoneDone] ?? 0;

      if ((this.falls[cell] ?? Infinity) > since) {
        return;
      }

      this.zoneDone += 1;

      const bomb = this.bombAt(cell);

      if (bomb) {
        this.bombs.delete(bomb.id);
      }

      const pickup = this.pickupAt(cell);

      if (pickup) {
        this.pickups.delete(pickup.id);
      }

      this.graves.delete(cell);
      this.cells[cell] = CELL.zone;
      this.events.push({ cell, type: "zone" });
    }
  }

  /** Takes a body out of the round: its grave goes down and its pick-ups scatter (host rolls). */
  kill(body: Body, now: number, killer: string | null, cause: "fire" | "zone", host: boolean) {
    if (!body.alive) {
      return;
    }

    body.alive = false;
    body.diedAt = now;
    body.killer = killer;
    body.place = this.alive() + 1;
    this.out += 1;

    if (killer !== null && killer !== body.id) {
      const credit = this.bodies.get(killer);

      if (credit) {
        credit.kills += 1;
      }
    }

    this.events.push({ body, cause, type: "death" });

    if (!host || cause === "zone") {
      return;
    }

    const cell = this.bombCell(body);

    if (this.cells[cell] === CELL.floor && !this.bombAt(cell)) {
      this.cells[cell] = CELL.grave;
      this.graves.set(cell, body.id);
    }

    this.scatter(body, cell, now);
  }

  /** A dead body's pick-ups fly to open cells nearby. */
  scatter(body: Body, from: number, now: number) {
    const kinds: PickupKind[] = [];

    for (let i = START_BOMBS; i < body.bombs; i += 1) {
      kinds.push("bomb");
    }

    for (let i = START_RANGE; i < body.range; i += 1) {
      kinds.push("fire");
    }

    for (let i = 0; i < body.speedUps; i += 1) {
      kinds.push("speed");
    }

    const want = Math.min(4, kinds.length);
    const x0 = cellX(from, this.grid);
    const y0 = cellY(from, this.grid);
    const spots: number[] = [];

    for (let r = 1; r <= 3 && spots.length < want * 3; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) {
            continue;
          }

          const x = x0 + dx;
          const y = y0 + dy;
          const at = idx(x, y, this.grid);

          if (
            inside(x, y, this.grid) &&
            this.cells[at] === CELL.floor &&
            !this.bombAt(at) &&
            !this.pickupAt(at) &&
            (this.fireUntil[at] ?? 0) < now + 0.2
          ) {
            spots.push(at);
          }
        }
      }
    }

    for (let i = 0; i < want && spots.length > 0; i += 1) {
      const k = Math.floor(this.rng() * kinds.length);
      const kind = kinds.splice(k, 1)[0] ?? PICKUPS[0];
      const s = Math.floor(this.rng() * Math.min(spots.length, 8));
      const cell = spots.splice(s, 1)[0] ?? from;
      this.dropPickup(cell, from, now + 0.45, kind);
    }
  }

  /** Cools old blasts out of the list. */
  cool(now: number) {
    for (const fire of this.fires.values()) {
      if (fire.at + FIRE_TIME + 0.2 < now) {
        this.fires.delete(fire.id);
      }
    }
  }

  /** Burns and crushes the bodies this side simulates. */
  judge(now: number, bodies: Iterable<Body>, host: boolean) {
    const fallen: Body[] = [];

    for (const body of bodies) {
      if (!body.alive) {
        continue;
      }

      if (this.crushed(body.x, body.y, now)) {
        this.kill(body, now, null, "zone", host);
        fallen.push(body);
        continue;
      }

      const by = this.burning(body.x, body.y, now);

      if (by !== null) {
        this.kill(body, now, by, "fire", host);
        fallen.push(body);
      }
    }

    const shared = this.alive() + 1;

    for (const body of fallen) {
      body.place = shared;
    }
  }

  /** Is the round over: one or none left standing? */
  isOver() {
    return this.alive() <= 1;
  }

  /**
   * Who won, once the round is over. If the last kids go out together the
   * one with the most knockouts takes it; a dead heat on knockouts is a draw (null).
   */
  champion() {
    const last = [...this.bodies.values()].find((b) => b.alive);

    if (last) {
      last.place = 1;

      return last;
    }

    let latest = -Infinity;

    for (const body of this.bodies.values()) {
      latest = Math.max(latest, body.diedAt);
    }

    const final = [...this.bodies.values()].filter((b) => latest - b.diedAt < 0.05);
    const best = Math.max(...final.map((b) => b.kills));
    const top = final.filter((b) => b.kills === best);

    for (const body of final) {
      body.place = top.length === 1 && body === top[0] ? 1 : 2;
    }

    return top.length === 1 ? (top[0] ?? null) : null;
  }

  drain() {
    return this.events.splice(0);
  }
}

export const grant = (body: Body, kind: PickupKind) => {
  if (kind === "bomb") {
    body.bombs = Math.min(MAX_BOMBS, body.bombs + 1);
  } else if (kind === "fire") {
    body.range = Math.min(MAX_RANGE, body.range + 1);
  } else {
    body.speedUps = Math.min(MAX_SPEED_UPS, body.speedUps + 1);
  }
};
