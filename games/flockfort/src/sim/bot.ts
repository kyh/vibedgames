import {
  SHEEP_SPEED,
  BUILD_REACH,
  GRID,
  LEAP_TIME,
  MAX_CLOVERS,
  PIECES,
  SHEEP_LEAP_CD,
  WOLF_LEAP_CD,
  HURL,
} from "../shared/constants.ts";
import { buildsOf, kitOf } from "../shared/breeds.ts";
import type { Ability } from "../shared/breeds.ts";
import type { PieceKind, Ware } from "../shared/constants.ts";
import { MID, TILE, at, inPen, inside } from "./map.ts";
import { fullHp, isRaised, isWall, shelters, workOf } from "./piece.ts";
import type { Piece } from "./piece.ts";
import { pupsOf, cast } from "./powers.ts";
import { eyesOf, sees } from "./sight.ts";
import { HEARTH, YARD, planYard } from "./yards.ts";
import type { Yard } from "./yards.ts";
import { World, isPup } from "./world.ts";
import type { Unit } from "./world.ts";

interface Mind {
  thinkAt: number;
  vx: number;
  vy: number;
  leapAt: number;
  path: { x: number; y: number }[];
  goal: { x: number; y: number } | null;
  home: { x: number; y: number };
  prey: { x: number; y: number; at: number } | null;
  build: { kind: PieceKind; x: number; y: number }[];
  yard: (Yard & { x: number; y: number }) | null;
  caught: number;
  restUntil: number;
  brave: boolean;
  bought: number;
  still: number;
  wardAt: number;
  warded: boolean;
  shunned: Map<string, number>;
}

const WISHES = [
  "medium",
  "raise",
  "raise",
  "costly",
  "raise",
  "raise",
  "ultimate",
  "medium",
  "raise",
  "raise",
  "costly",
  "raise",
  "raise",
  "raise",
] as const;

const SPARE = 5;

const SHUN_FOR = 12;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const NIMBLE = 14;

const SAVINGS: Ware[] = ["fangs", "paws", "frenzy", "fangs", "watch", "frenzy", "paws"];

const trail = (from: Int32Array, start: number, end: number, half: number) => {
  const path: { x: number; y: number }[] = [];

  for (let cell = end; cell !== start && cell >= 0; cell = from[cell] ?? -1) {
    path.push({ x: (cell % GRID) + half, y: Math.floor(cell / GRID) + half });
  }

  return path.toReversed();
};

/** Cheapest walk between two points for a body; wolves may plan through fort pieces at a price. */
export const findPath = (world: World, unit: Unit, tx: number, ty: number, through: number) => {
  const big = unit.team === "wolf" && !unit.puff;
  const cost = new Float32Array(GRID * GRID).fill(Infinity);
  const from = new Int32Array(GRID * GRID).fill(-1);
  const buckets: number[][] = [];

  const { relief } = world.field;

  const stepped = (x: number, y: number, dx: number, dy: number) =>
    big
      ? relief.broken(x + dx - 1, y + dy - 1, x + dx, y + dy)
      : relief.broken(
          Math.min(x, x + dx),
          Math.min(y, y + dy),
          Math.max(x, x + dx),
          Math.max(y, y + dy),
        );

  const priceAt = (x: number, y: number) => {
    let price = 1;

    for (let oy = big ? -1 : 0; oy <= 0; oy += 1) {
      for (let ox = big ? -1 : 0; ox <= 0; ox += 1) {
        const cx = x + ox;
        const cy = y + oy;

        const ground = world.groundAt(cx, cy);

        if (!inside(cx, cy) || (ground !== TILE.grass && !(big && ground === TILE.tree))) {
          return Infinity;
        }

        if (ground === TILE.tree) {
          price = Math.max(price, through + 9);
        }

        const piece = world.pieces.get(world.tiles[at(cx, cy)] ?? 0);

        if (piece && (big || !shelters(piece.kind))) {
          price = Math.max(price, through + piece.hp / 12);
        }
      }
    }

    return price;
  };

  const snap = (v: number) => Math.min(GRID - 1, Math.max(0, big ? Math.round(v) : Math.floor(v)));
  const start = at(snap(unit.x), snap(unit.y));
  const goal = at(snap(tx), snap(ty));
  const [gx, gy] = [goal % GRID, Math.floor(goal / GRID)];
  const ahead = (x: number, y: number) => Math.abs(x - gx) + Math.abs(y - gy);
  const first = ahead(start % GRID, Math.floor(start / GRID));
  cost[start] = 0;
  buckets[first] = [start];
  let best = start;
  let near = Infinity;

  for (let c = first; c < buckets.length && c < 900; c += 1) {
    for (const cell of buckets[c] ?? []) {
      const x = cell % GRID;
      const y = Math.floor(cell / GRID);
      const spent = cost[cell] ?? 0;

      if (spent + ahead(x, y) !== c) {
        continue;
      }

      const d = Math.hypot(x - gx, y - gy);

      if (d < near) {
        near = d;
        best = cell;
      }

      for (const [dx, dy] of STEPS) {
        const [nx, ny] = [x + dx, y + dy];
        const next = at(nx, ny);

        if (!inside(nx, ny) || (cost[next] ?? 0) <= spent + 1 || stepped(x, y, dx, dy)) {
          continue;
        }

        const total = Math.floor(spent + priceAt(nx, ny));

        if (total < (cost[next] ?? 0)) {
          cost[next] = total;
          from[next] = cell;
          (buckets[total + ahead(nx, ny)] ??= []).push(next);
        }
      }
    }

    if (best === goal) {
      break;
    }
  }

  return trail(from, start, best, big ? 0 : 0.5);
};

const DULL = 24;

const nearest = (unit: Unit, list: Unit[]) => {
  let best: Unit | null = null;
  let least = Infinity;

  for (const other of list) {
    const d = Math.hypot(other.x - unit.x, other.y - unit.y);

    if (d < least) {
      best = other;
      least = d;
    }
  }

  return best ? { d: least, unit: best } : null;
};

/** Drives every seat nobody holds. */
export class Bots {
  private readonly minds = new Map<string, Mind>();
  private readonly calm = new Map<string, number>();
  private readonly rng: () => number;

  constructor(rng: () => number) {
    this.rng = rng;
  }

  mindOf(unit: Unit) {
    let mind = this.minds.get(unit.id);

    if (!mind) {
      const a = this.rng() * Math.PI * 2;
      const r = 13 + this.rng() * 11;
      mind = {
        brave: this.rng() < 0.4,
        bought: 0,
        build: [],
        caught: 0,
        goal: null,
        home: { x: MID + Math.cos(a) * r, y: MID + Math.sin(a) * r },
        leapAt: 0,
        path: [],
        prey: null,
        restUntil: 0,
        still: 0,
        wardAt: 0,
        shunned: new Map(),
        warded: false,
        thinkAt: 0,
        vx: 0,
        vy: 0,
        yard: null,
      };
      this.minds.set(unit.id, mind);
    }

    return mind;
  }

  step(world: World, now: number, dt: number, human: (id: string) => boolean) {
    for (const unit of world.units.values()) {
      if (human(unit.id)) {
        continue;
      }

      const mind = this.mindOf(unit);
      const { x, y } = unit;

      if (unit.hop && !unit.puff) {
        mind.path = World.glide(unit, now) ? mind.path : [];
      } else if (unit.dazedUntil > now) {
        mind.vx = 0;
        mind.vy = 0;
        continue;
      } else if (unit.puff) {
        const t = now * 0.5 + unit.skin;
        world.walk(unit, Math.cos(t) * 0.22, Math.sin(t * 1.3) * 0.22, dt, now);
      } else if (unit.team === "wolf") {
        this.wolf(world, unit, mind, now, dt);
      } else {
        this.sheep(world, unit, mind, now, dt);
      }

      if (unit.hop || unit.puff) {
        mind.vx = 0;
        mind.vy = 0;
      } else {
        if (unit.team === "wolf" || mind.path.length === 0) {
          Bots.spread(world, unit, dt);
        }

        Bots.steady(world, unit, mind, { x, y }, dt);
        Bots.unjam(unit, mind, Math.hypot(unit.x - x, unit.y - y), now, dt);
      }

      if (!unit.hop) {
        world.unstick(unit);
      }
    }

    for (const id of this.minds.keys()) {
      if (!world.units.has(id)) {
        this.minds.delete(id);
      }
    }
  }

  private static steady(
    world: World,
    unit: Unit,
    mind: Mind,
    from: { x: number; y: number },
    dt: number,
  ) {
    const k = 1 - Math.exp(-dt * NIMBLE);
    mind.vx += ((unit.x - from.x) / dt - mind.vx) * k;
    mind.vy += ((unit.y - from.y) / dt - mind.vy) * k;

    if (Math.hypot(mind.vx, mind.vy) < 0.05) {
      mind.vx = 0;
      mind.vy = 0;
    }

    unit.x = from.x;
    unit.y = from.y;
    world.move(unit, mind.vx * dt, mind.vy * dt);
  }

  private static unjam(unit: Unit, mind: Mind, moved: number, now: number, dt: number) {
    mind.still = mind.path.length > 0 && moved < dt ? mind.still + dt : 0;

    if (unit.team === "wolf" || mind.still < 0.5) {
      return;
    }

    const [job] = mind.build;

    if (job) {
      mind.shunned.set(`${job.x},${job.y}`, now + SHUN_FOR);
    }

    mind.still = 0;
    mind.path = [];
    mind.build = [];
  }

  private static spread(world: World, unit: Unit, dt: number) {
    const wolf = unit.team === "wolf";
    const want = wolf ? 2.2 : 1.2;
    const flat = wolf ? 0.6 : 1;

    for (const other of world.units.values()) {
      if (other === unit || other.team !== unit.team || other.puff || other.air > 0) {
        continue;
      }

      const dx = unit.x - other.x;
      const dy = (unit.y - other.y) * flat;
      const far = Math.hypot(dx, dy);

      if (far < want) {
        const a =
          far < 0.05 ? unit.skin * 2.4 + (unit.id < other.id ? 0 : Math.PI) : Math.atan2(dy, dx);

        const push = Math.min(0.2, (want - far) * dt * 8);
        world.move(unit, Math.cos(a) * push, Math.sin(a) * push);
      }
    }
  }

  private static leap(world: World, unit: Unit, mind: Mind, now: number) {
    const spot = now >= mind.leapAt ? world.leapSpot(unit, now) : null;

    if (!spot || Math.hypot(spot.x - unit.x, spot.y - unit.y) < 2) {
      return;
    }

    mind.leapAt = now + (unit.team === "wolf" ? WOLF_LEAP_CD : SHEEP_LEAP_CD) * 1.2;
    unit.hop = {
      at: now,
      high: true,
      time: LEAP_TIME,
      x0: unit.x,
      x1: spot.x,
      y0: unit.y,
      y1: spot.y,
    };
  }

  private static straight(world: World, unit: Unit, to: { x: number; y: number }) {
    const far = Math.hypot(to.x - unit.x, to.y - unit.y);

    if (far > 9) {
      return false;
    }

    for (let d = 0.3; d < far; d += 0.3) {
      const k = d / far;

      if (!world.fits(unit, unit.x + (to.x - unit.x) * k, unit.y + (to.y - unit.y) * k)) {
        return false;
      }
    }

    return world.fits(unit, to.x, to.y);
  }

  private static follow(world: World, unit: Unit, mind: Mind, now: number, dt: number) {
    let [next] = mind.path;

    while (next && Math.hypot(next.x - unit.x, next.y - unit.y) < 0.3) {
      mind.path.shift();
      [next] = mind.path;
    }

    while (mind.path[1] && Bots.straight(world, unit, mind.path[1])) {
      mind.path.shift();
      [next] = mind.path;
    }

    if (next) {
      const far = Math.hypot(next.x - unit.x, next.y - unit.y);
      world.walk(unit, (next.x - unit.x) / far, (next.y - unit.y) / far, dt, now);
    }

    return next ?? null;
  }

  private wolf(world: World, unit: Unit, mind: Mind, now: number, dt: number) {
    if (unit.catches !== mind.caught) {
      mind.caught = unit.catches;
      mind.restUntil = now + HURL;
    }

    if (now < world.huntAt || now < mind.restUntil) {
      return;
    }

    const eyes = eyesOf(world, "wolf", now);
    const flock = [...world.units.values()].filter((u) => u.team === "sheep" && !u.puff);
    const seen = flock.filter((u) => sees(world, eyes, "wolf", u, now));
    const target = nearest(unit, seen);

    for (const { id } of seen) {
      this.calm.set(id, now);
    }

    if (target) {
      mind.prey = { at: now, x: target.unit.x, y: target.unit.y };
      const face = Math.atan2(target.unit.y - unit.y, target.unit.x - unit.x);

      if (this.rng() < dt * 3 && Bots.press(world, unit, now, target)) {
        return;
      }

      if (world.biteTarget(unit, face).sheep) {
        unit.face = face;
        world.bite(unit, face, now);

        return;
      }

      const near = target.unit.markedUntil > now ? 8.5 : 5;
      const keen = target.unit.markedUntil > now ? 3 : 0.6;

      if (target.d < near && target.d > 2.6 && this.rng() < dt * keen && !isPup(unit)) {
        unit.face = face;
        Bots.leap(world, unit, mind, now);

        return;
      }
    }

    if (now >= mind.thinkAt) {
      this.planHunt(world, unit, mind, now, flock);
    }

    const bx = unit.x;
    const by = unit.y;
    const next = Bots.follow(world, unit, mind, now, dt);

    if (next && Math.hypot(unit.x - bx, unit.y - by) < dt * 1.5) {
      const face = Math.atan2(next.y - by, next.x - bx);
      const { piece, tree } = world.biteTarget(unit, face);
      unit.face = face;

      if (piece || tree >= 0) {
        world.bite(unit, face, now);
      }
    }
  }

  private static spend(
    world: World,
    unit: Unit,
    ability: Ability,
    now: number,
    aim: { x: number; y: number },
  ) {
    const slot = kitOf(unit.breed).indexOf(ability);

    return slot !== -1 && cast(world, unit, slot, now, aim);
  }

  private static press(
    world: World,
    unit: Unit,
    now: number,
    { d, unit: prey }: { d: number; unit: Unit },
  ) {
    if (isPup(unit)) {
      return false;
    }

    const wall = world.barrier(unit.x, unit.y, prey.x, prey.y)?.piece;
    const guarded = world.piecesNear(prey.x, prey.y, 5).length;
    const walled = wall !== undefined && wall !== null;
    const crowded = walled && world.piecesNear(unit.x, unit.y, 3).length > 1;

    const plan: [Ability, boolean][] = [
      ["quake", guarded > 7 && d < 13],
      ["cloak", d > 7],
      ["nightfall", d < 12],
      ["hunt", d < 12],
      ["slam", crowded],
      ["charge", walled && d < 9],
      ["rally", d < 9],
      ["scent", d < 11 && prey.markedUntil < now],
      ["bola", d < 10 && prey.markedUntil < now + 2],
      ["pup", d < 14],
      ["howl", d > 3 && d < 11 && pupsOf(world, unit).length > 1],
      ["fetch", d < 10 && !walled && pupsOf(world, unit).length > 0],
    ];

    const done = plan.find(
      ([ability, fits]) => fits && Bots.spend(world, unit, ability, now, prey),
    );

    return done !== undefined && done[0] !== "cloak";
  }

  private seek(world: World, unit: Unit, mind: Mind, now: number) {
    const tried = (ability: Ability) => Bots.spend(world, unit, ability, now, mind.prey ?? unit);

    if (!mind.prey) {
      return this.rng() < 0.4 && (tried("howl") || tried("scent"));
    }

    const near = world.piecesNear(unit.x, unit.y, 3.2).length;
    const far = Math.hypot(mind.prey.x - unit.x, mind.prey.y - unit.y);

    return (
      (near > 2 && (tried("slam") || tried("rally"))) || (near > 0 && far > 3 && tried("charge"))
    );
  }

  private reconsider(world: World, unit: Unit, mind: Mind, now: number) {
    if (mind.prey && now - mind.prey.at > 5.5) {
      mind.prey = null;
      mind.goal = null;
    }

    if (!mind.prey && World.ringed(unit) && world.worn > 0.7) {
      mind.goal = this.lookout(world);
    }
  }

  private planHunt(world: World, unit: Unit, mind: Mind, now: number, flock: Unit[]) {
    mind.thinkAt = now + 0.45 + this.rng() * 0.25;

    this.reconsider(world, unit, mind, now);

    const lure = mind.prey ? undefined : Bots.lure(world, unit);

    if (lure) {
      mind.prey = { at: now, x: lure.x + 1, y: lure.y + 1 };
    }

    if (!mind.prey && (!mind.goal || Math.hypot(mind.goal.x - unit.x, mind.goal.y - unit.y) < 3)) {
      const puffs = [...world.units.values()].some((u) => u.puff);
      const quiet = (u: Unit) => now - Math.max(world.huntAt - 10, this.calm.get(u.id) ?? 0);
      const [calmest] = flock.toSorted((a, b) => quiet(b) - quiet(a));
      const dull = calmest !== undefined && quiet(calmest) > DULL;
      const hint = dull ? calmest : flock[Math.floor(this.rng() * flock.length)];

      if (hint && this.rng() < (dull ? 0.7 : 0.35)) {
        const off = () => (this.rng() - 0.5) * (dull ? 9 : 16);
        mind.goal = { x: hint.x + off(), y: hint.y + off() };
      } else if (puffs && !world.shut && world.worn < 0.5 && this.rng() < 0.4) {
        const a = this.rng() * Math.PI * 2;
        mind.goal = { x: MID + Math.cos(a) * 9, y: MID + Math.sin(a) * 9 };
      } else {
        mind.goal = this.lookout(world);
      }
    }

    const to = mind.prey ?? mind.goal;

    if (to) {
      mind.path = findPath(world, unit, to.x, to.y, 7);
    }

    this.shop(world, unit, mind, now);
  }

  private static lure(world: World, unit: Unit) {
    return [...world.pieces.values()].find(
      (p) => workOf(p) === "decoy" && Math.hypot(p.x + 1 - unit.x, p.y + 1 - unit.y) < 8,
    );
  }

  private lookout(world: World) {
    const spot = () => ({ x: 5 + this.rng() * (GRID - 10), y: 5 + this.rng() * (GRID - 10) });
    const [a, b] = [spot(), spot()];

    return world.heightAt(b.x, b.y) > world.heightAt(a.x, a.y) ? b : a;
  }

  private shop(world: World, unit: Unit, mind: Mind, now: number) {
    if (isPup(unit)) {
      return;
    }

    this.seek(world, unit, mind, now);

    const ware = SAVINGS[mind.bought % SAVINGS.length] ?? "fangs";

    if (World.priceOf(unit, ware) === Infinity) {
      mind.bought += 1;
    } else if (unit.gold > World.priceOf(unit, ware) + 4) {
      mind.bought += 1;
      world.buy(unit, ware, now);
    }
  }

  private sheep(world: World, unit: Unit, mind: Mind, now: number, dt: number) {
    const eyes = eyesOf(world, "sheep", now);

    const pack = [...world.units.values()].filter(
      (u) => u.team === "wolf" && sees(world, eyes, "sheep", u, now),
    );

    const threat = now < world.huntAt - 1 ? null : nearest(unit, pack);

    if (threat && threat.d < 9) {
      const { wardAt } = mind;

      if (now >= wardAt) {
        mind.wardAt = now + 0.35;
        mind.warded = Bots.sealed(world, unit, pack);
      }

      if (threat.d > (mind.warded ? 2.4 : 3) && this.hold(world, unit, mind, now, dt, threat)) {
        return;
      }

      this.flee(world, unit, mind, now, dt, threat);

      return;
    }

    if (now >= mind.thinkAt) {
      mind.thinkAt = now + 0.38 + this.rng() * 0.3;
      this.planSheep(world, unit, mind, now, pack);
    }

    this.work(world, unit, mind, now);
    Bots.follow(world, unit, mind, now, dt);
  }

  private static approach(world: World, unit: Unit, x: number, y: number, half: number) {
    const path = findPath(world, unit, x, y, 60);
    const near = path.findIndex((p) => Math.hypot(p.x - x, p.y - y) < BUILD_REACH + half - 0.5);
    const way = path.slice(0, near + 1);

    return way.every((p) => world.fits(unit, p.x, p.y)) ? way : [];
  }

  private work(world: World, unit: Unit, mind: Mind, now: number) {
    const [job] = mind.build;

    if (job) {
      const { cost, size } = PIECES[job.kind];
      const why = world.refusal(unit, job.kind, job, now);

      if (why === "" && now >= unit.buildAt) {
        world.build(unit, job.kind, job, now);
        mind.bought += isWall(job.kind) ? 0 : 1;
        unit.buildAt = now + 0.23 + this.rng() * 0.2;
        mind.build.shift();
      } else if (why === "blocked" || why === "too many" || why === "one only") {
        const wall = isWall(job.kind);
        mind.shunned.set(`${job.x},${job.y}`, now + (wall ? 3 : SHUN_FOR));
        mind.bought += wall ? 0 : 1;
        mind.build.shift();
      } else if (why === "too far" && mind.path.length === 0) {
        mind.path = Bots.approach(world, unit, job.x + size / 2, job.y + size / 2, size / 2);

        if (mind.path.length === 0) {
          mind.shunned.set(`${job.x},${job.y}`, now + SHUN_FOR);
          mind.bought += isWall(job.kind) ? 0 : 1;
          mind.build.shift();
        }
      } else if (why === "acorns" && unit.gold < cost - 3) {
        mind.build = [];
      }
    }
  }

  private static dares(world: World, unit: Unit, now: number, pack: Unit[], bold: boolean) {
    const guard = !world.shut && pack.some((w) => Math.hypot(w.x - MID, w.y - MID) < 10);
    const trip = Math.hypot(unit.x - MID, unit.y - MID) / SHEEP_SPEED;
    const clear = world.shut && trip * 1.3 < world.shutUntil - now;

    return !guard && (bold || clear || world.endAt - now < 50);
  }

  private planSheep(world: World, unit: Unit, mind: Mind, now: number, pack: Unit[]) {
    const puffs = [...world.units.values()].filter((u) => u.puff);
    const bold = mind.brave || puffs.length > 3;

    if (puffs.length > 0 && now > world.huntAt && Bots.dares(world, unit, now, pack, bold)) {
      const friend = nearest(unit, puffs);

      if (friend) {
        mind.build = [];
        mind.path = findPath(world, unit, friend.unit.x, friend.unit.y, 60);

        return;
      }
    }

    if (this.rng() < 0.02) {
      mind.brave = !mind.brave;
    }

    if (Bots.strayed(unit, mind)) {
      mind.path = findPath(world, unit, mind.home.x, mind.home.y, 60);

      return;
    }

    const walls = Bots.wallsNear(world, unit);

    const saved = unit.gold > 35 && walls > 5 && this.rng() < 0.7;

    if (mind.build.length === 0 && !saved && unit.gold > (walls < 11 ? 4 : 30)) {
      this.planFort(world, unit, mind, now);
    }

    if (mind.build.length === 0) {
      this.wish(world, unit, mind, now);
    }

    if (mind.path.length === 0 && this.rng() < 0.3) {
      mind.path = findPath(
        world,
        unit,
        mind.home.x + (this.rng() - 0.5) * 7,
        mind.home.y + (this.rng() - 0.5) * 7,
        60,
      );
    }
  }

  private static strayed(unit: Unit, mind: Mind) {
    const far = Math.hypot(mind.home.x - unit.x, mind.home.y - unit.y);

    return inPen(unit.x, unit.y, 3) || far > (mind.build.length > 0 ? 17 : 8);
  }

  private static wallsNear(world: World, unit: Unit) {
    return world.piecesNear(unit.x, unit.y, 9).filter((p) => p.owner === unit.id && isWall(p.kind))
      .length;
  }

  private static sealed(world: World, unit: Unit, pack: Unit[]) {
    return pack
      .filter((w) => Math.hypot(w.x - unit.x, w.y - unit.y) < 9)
      .every((w) =>
        findPath(world, w, unit.x, unit.y, 40)
          .slice(0, -1)
          .some(({ x, y }) => !world.fits(w, x, y)),
      );
  }

  private static nook(world: World, unit: Unit, mind: Mind, wolf: Unit) {
    let best = {
      score: Math.min(6, Math.hypot(unit.x - wolf.x, unit.y - wolf.y)) + 0.6,
      x: 0,
      y: 0,
    };

    for (let j = -4; j <= 4; j += 1) {
      for (let i = -4; i <= 4; i += 1) {
        const [x, y] = [Math.floor(unit.x) + i + 0.5, Math.floor(unit.y) + j + 0.5];
        const far = Math.min(6, Math.hypot(x - wolf.x, y - wolf.y));
        const score = far - Math.hypot(i, j) * 0.12;

        if (score > best.score && Bots.within(mind.yard, x, y) && world.fits(unit, x, y)) {
          best = { score, x, y };
        }
      }
    }

    return best.x === 0 ? null : best;
  }

  private hold(
    world: World,
    unit: Unit,
    mind: Mind,
    now: number,
    dt: number,
    { unit: wolf }: { d: number; unit: Unit },
  ) {
    const shut = world.barrier(unit.x, unit.y, wolf.x, wolf.y)?.piece;

    if (!mind.warded && (!shut || Bots.wallsNear(world, unit) < 8)) {
      return false;
    }

    if (now >= mind.thinkAt) {
      mind.thinkAt = now + 0.35 + this.rng() * 0.25;
      this.tend(world, unit, mind, now, wolf, shut ?? null);
      const nook = shut?.kind === "keep" ? null : Bots.nook(world, unit, mind, wolf);

      if (nook) {
        mind.build = [];
        mind.path = findPath(world, unit, nook.x, nook.y, 60);
      }
    }

    this.work(world, unit, mind, now);
    Bots.follow(world, unit, mind, now, dt);

    return true;
  }

  private tend(world: World, unit: Unit, mind: Mind, now: number, wolf: Unit, shut: Piece | null) {
    if (!shut) {
      this.wish(world, unit, mind, now);

      return;
    }

    if (shut.hp < fullHp(shut) * 0.5 && Math.hypot(wolf.x - shut.x, wolf.y - shut.y) < 4) {
      world.brace(unit, now);
    }

    const [cheap] = buildsOf(unit.breed);
    const stack = World.stacks(cheap, shut);

    if (stack && unit.gold > stack.cost + 12 && this.rng() < 0.5) {
      world.build(unit, cheap, { x: 0, y: 0 }, now, shut);
    } else {
      this.wish(world, unit, mind, now);
    }
  }

  private static bestWall(world: World, unit: Unit, forTop: boolean, reach = BUILD_REACH) {
    let best: Piece | null = null;
    let most = -Infinity;

    for (const p of world.pieces.values()) {
      const far = Math.hypot(p.x + 1 - unit.x, p.y + 1 - unit.y);
      const open = forTop ? !isRaised(p) : p.tier < 3;

      if (p.owner === unit.id && isWall(p.kind) && open && far < reach) {
        const kin = [
          [2, 0],
          [-1, 0],
          [0, 2],
          [0, -1],
        ].filter(([i = 0, j = 0]) => (world.pieceAt(p.x + i, p.y + j)?.tier ?? 0) > p.tier).length;

        const score = kin * 3 + (forTop ? p.tier * 3 : -p.tier * 2) - far;

        if (score > most) {
          best = p;
          most = score;
        }
      }
    }

    return best;
  }

  private static wallFor(world: World, unit: Unit, mind: Mind, forTop: boolean) {
    const wall = Bots.bestWall(world, unit, forTop);

    if (!wall && mind.path.length === 0) {
      const far = Bots.bestWall(world, unit, forTop, 16);
      mind.path = far ? Bots.approach(world, unit, far.x + 1, far.y + 1, 0) : [];
    }

    return wall;
  }

  private wish(world: World, unit: Unit, mind: Mind, now: number) {
    const want = WISHES[mind.bought % WISHES.length] ?? "raise";
    const [cheap, medium, costly, ultimate] = buildsOf(unit.breed);

    if (want === "raise") {
      const wall = Bots.wallFor(world, unit, mind, false);
      const stack = wall && World.stacks(cheap, wall);

      if (!stack) {
        mind.bought += mind.path.length === 0 || this.rng() < 0.2 ? 1 : 0;
      } else if (
        unit.gold > stack.cost + SPARE &&
        world.build(unit, cheap, { x: 0, y: 0 }, now, wall)
      ) {
        mind.bought += 1;
        mind.thinkAt = now + 0.25;
      }

      return;
    }

    const kind = { costly, medium, ultimate }[want];

    if (unit.gold < PIECES[kind].cost + SPARE) {
      return;
    }

    const own = [...world.pieces.values()].filter((p) => p.owner === unit.id);
    const full = own.filter((p) => workOf(p) === kind).length;

    if ((kind === "clover" && full >= MAX_CLOVERS) || (kind === ultimate && full > 0)) {
      mind.bought += 1;

      return;
    }

    const wall = PIECES[kind].role === "topper" ? Bots.bestWall(world, unit, true) : null;

    if (wall) {
      world.build(unit, kind, { x: 0, y: 0 }, now, wall);
      mind.bought += 1;

      return;
    }

    const spot = this.site(world, unit, mind, now, kind, full > 0);

    if (spot) {
      mind.build.push({ kind, ...spot });
    } else {
      mind.bought += 1;
    }
  }

  private site(world: World, unit: Unit, mind: Mind, now: number, kind: PieceKind, again: boolean) {
    const a = this.rng() * Math.PI * 2;
    const off = kind === "burrow" && again ? 13 : 0;
    const half = PIECES[kind].size / 2;
    const wide = half > 1 ? 11 : 7;
    const mx = mind.home.x + Math.cos(a) * off;
    const my = mind.home.y + Math.sin(a) * off;
    let best: { x: number; y: number } | null = null;
    let least = wide + 2;

    for (let y = Math.floor(my) - wide; y < my + wide; y += 1) {
      for (let x = Math.floor(mx) - wide; x < mx + wide; x += 1) {
        const d = Math.hypot(x + half - mx, y + half - my);

        const shunned = now < (mind.shunned.get(`${x},${y}`) ?? 0);

        if (d < least && d > half + 0.6 && !shunned && Bots.open(world, unit, x, y, kind)) {
          best = { x, y };
          least = d;
        }
      }
    }

    return best;
  }

  private layOut(world: World, unit: Unit, mind: Mind) {
    const plan = planYard(this.rng);
    let most = 5;

    for (let j = -5; j <= 5; j += 1) {
      for (let i = -5; i <= 5; i += 1) {
        const x = Math.round(mind.home.x - YARD.wide / 2) + i;
        const y = Math.round(mind.home.y - YARD.deep / 2) + j;

        const open = plan.walls.filter(([sx, sy]) => Bots.open(world, unit, x + sx, y + sy)).length;

        if (open - Math.hypot(i, j) * 0.1 > most) {
          most = open - Math.hypot(i, j) * 0.1;
          mind.yard = { ...plan, x, y };
        }
      }
    }

    if (mind.yard) {
      mind.home = { x: mind.yard.x + HEARTH.x, y: mind.yard.y + HEARTH.y };
    } else {
      const a = this.rng() * Math.PI * 2;
      mind.home = { x: MID + Math.cos(a) * 20, y: MID + Math.sin(a) * 20 };
    }
  }

  private static within(yard: Mind["yard"], x: number, y: number) {
    return (
      yard !== null && x > yard.x && x < yard.x + YARD.wide && y > yard.y && y < yard.y + YARD.deep
    );
  }

  private static open(
    world: World,
    unit: Unit,
    x: number,
    y: number,
    kind: PieceKind = buildsOf(unit.breed)[0],
  ) {
    const why = world.refusal({ ...unit, gold: 99 }, kind, { x, y }, world.huntAt);

    return why === "" || why === "too far";
  }

  private planFort(world: World, unit: Unit, mind: Mind, now: number) {
    if (!mind.yard) {
      this.layOut(world, unit, mind);
    }

    const { yard } = mind;

    if (!yard) {
      return;
    }

    const todo = yard.walls.flatMap(([sx, sy]) => {
      const [x, y] = [yard.x + sx, yard.y + sy];

      return Bots.open(world, unit, x, y) && now > (mind.shunned.get(`${x},${y}`) ?? 0)
        ? { d: Math.hypot(x + 1 - unit.x, y + 1 - unit.y), x, y }
        : [];
    });

    const from = todo.findIndex((s) => s.d === Math.min(...todo.map(({ d }) => d)));

    for (const { x, y } of [...todo.slice(from), ...todo.slice(0, from)].slice(0, 5)) {
      mind.build.push({ kind: buildsOf(unit.breed)[0], x, y });
    }
  }

  private static haven(world: World, mind: Mind, x: number, y: number, wolf: Unit) {
    let cover = 0;

    for (const p of world.pieces.values()) {
      cover += Math.hypot(p.x + 1 - x, p.y + 1 - y) < 4 ? 1 : 0;
    }

    const far = Math.hypot(x - wolf.x, y - wolf.y);
    const apart = Math.abs(world.heightAt(x, y) - world.heightAt(wolf.x, wolf.y)) > 0.6 ? 2.5 : 0;

    return far + apart + Math.min(6, cover) * 0.8 + (Bots.within(mind.yard, x, y) ? 4 : 0);
  }

  private static head(
    world: World,
    unit: Unit,
    mind: Mind,
    now: number,
    dt: number,
    to: { x: number; y: number },
  ) {
    if (now >= mind.thinkAt || mind.path.length === 0) {
      mind.thinkAt = now + 0.3;
      mind.path = findPath(world, unit, to.x, to.y, 60);
    }

    Bots.follow(world, unit, mind, now, dt);
  }

  private static stronghold(world: World, unit: Unit) {
    const near = [...world.units.values()].filter(
      (u) => u.team === "wolf" && Math.hypot(u.x - unit.x, u.y - unit.y) < 11,
    );

    const alone = near.length < 2;

    return [...world.pieces.values()].find(
      (p) =>
        alone &&
        p.kind === "keep" &&
        p.hp > PIECES.keep.hp * 0.5 &&
        Math.hypot(p.x + 2 - unit.x, p.y + 2 - unit.y) < 9,
    );
  }

  private static bolthole(world: World, unit: Unit) {
    const dug = [...world.pieces.values()].filter((p) => p.kind === "burrow");

    return dug.find(
      (p) =>
        !unit.tunnelled &&
        Math.hypot(p.x + 1 - unit.x, p.y + 1 - unit.y) < 4 &&
        dug.some((q) => q.owner === p.owner && q.id !== p.id) &&
        Bots.straight(world, unit, { x: p.x + 1, y: p.y + 1 }),
    );
  }

  private bolt(world: World, unit: Unit, mind: Mind, away: number, wolf: Unit) {
    let best = { score: -Infinity, x: unit.x, y: unit.y };
    const bound = mind.path.at(-1);

    for (let i = bound ? -1 : 0; i < 14; i += 1) {
      const a = away + (this.rng() - 0.5) * 3.4;
      const r = BUILD_REACH + this.rng() * 7;
      const kept = i < 0 ? bound : null;
      const x = kept?.x ?? unit.x + Math.cos(a) * r;
      const y = kept?.y ?? unit.y + Math.sin(a) * r;

      if (!inside(Math.floor(x), Math.floor(y)) || !world.fits(unit, x, y)) {
        continue;
      }

      const score = Bots.haven(world, mind, x, y, wolf) + (kept ? 3 : 0);

      if (score > best.score) {
        best = { score, x, y };
      }
    }

    mind.path = findPath(world, unit, best.x, best.y, 60);
  }

  private flee(
    world: World,
    unit: Unit,
    mind: Mind,
    now: number,
    dt: number,
    threat: { d: number; unit: Unit },
  ) {
    const away = Math.atan2(unit.y - threat.unit.y, unit.x - threat.unit.x);
    mind.build = [];

    if (threat.d < 3.4) {
      unit.face = away;
      Bots.leap(world, unit, mind, now);

      if (unit.hop) {
        return;
      }
    }

    const keep = Bots.stronghold(world, unit);

    if (keep && threat.d > 2) {
      Bots.head(world, unit, mind, now, dt, { x: keep.x + 2, y: keep.y + 2 });

      return;
    }

    const hole = Bots.bolthole(world, unit);

    if (hole && threat.d < 7) {
      mind.path = [{ x: hole.x + 1, y: hole.y + 1 }];
      Bots.follow(world, unit, mind, now, dt);

      return;
    }

    if (threat.d < 6 && unit.gold >= 1 && now >= unit.buildAt) {
      const [wall] = buildsOf(unit.breed);
      const spot = World.corner(wall, unit.x - Math.cos(away) * 1.9, unit.y - Math.sin(away) * 1.9);

      world.build(unit, wall, spot, now);
      unit.buildAt = now + 0.34 + this.rng() * 0.3;
    }

    if (threat.d < 5) {
      world.brace(unit, now);
    }

    if (now >= mind.thinkAt || mind.path.length === 0) {
      mind.thinkAt = now + 0.27;
      this.bolt(world, unit, mind, away, threat.unit);
    }

    Bots.follow(world, unit, mind, now, dt);
  }
}
