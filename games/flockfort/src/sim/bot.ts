import {
  BUILD_REACH,
  GRID,
  LEAP_TIME,
  PIECES,
  SHEEP_LEAP_CD,
  WOLF_LEAP_CD,
  HURL,
  IMPROVES,
} from "../shared/constants.ts";
import type { PieceKind, Ware } from "../shared/constants.ts";
import { MID, TILE, at, inPen, inside } from "./map.ts";
import { eyesOf, sees } from "./sight.ts";
import { HEARTH, YARD, planYard } from "./yards.ts";
import type { Yard } from "./yards.ts";
import { World, isPup } from "./world.ts";
import type { Piece, Unit } from "./world.ts";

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
  hop: { x0: number; y0: number; x1: number; y1: number; at: number } | null;
  brave: boolean;
  bought: number;
  still: number;
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const NIMBLE = 14;

const SAVINGS: Ware[] = [
  "fangs",
  "paws",
  "frenzy",
  "boulder",
  "fangs",
  "stone",
  "pup",
  "frenzy",
  "cloak",
  "gallop",
];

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

        if (piece && !(piece.kind === "hollow" && !big)) {
          price = Math.max(price, through + piece.hp / 12);
        }
      }
    }

    return price;
  };

  const snap = (v: number) => Math.min(GRID - 1, Math.max(0, big ? Math.round(v) : Math.floor(v)));
  const start = at(snap(unit.x), snap(unit.y));
  const goal = at(snap(tx), snap(ty));
  cost[start] = 0;
  buckets[0] = [start];
  let best = start;
  let near = Infinity;

  for (let c = 0; c < buckets.length && c < 900; c += 1) {
    for (const cell of buckets[c] ?? []) {
      if (Math.floor(cost[cell] ?? 0) !== c) {
        continue;
      }

      const x = cell % GRID;
      const y = Math.floor(cell / GRID);
      const d = Math.hypot(x - (goal % GRID), y - Math.floor(goal / GRID));

      if (d < near) {
        near = d;
        best = cell;
      }

      for (const [dx, dy] of STEPS) {
        if (!inside(x + dx, y + dy) || stepped(x, y, dx, dy)) {
          continue;
        }

        const next = at(x + dx, y + dy);
        const total = Math.floor(c + priceAt(x + dx, y + dy));

        if (total < (cost[next] ?? 0)) {
          cost[next] = total;
          from[next] = cell;
          (buckets[total] ??= []).push(next);
        }
      }
    }

    if (best === goal) {
      break;
    }
  }

  const path: { x: number; y: number }[] = [];
  const half = big ? 0 : 0.5;

  for (let cell = best; cell !== start && cell >= 0; cell = from[cell] ?? -1) {
    path.push({ x: (cell % GRID) + half, y: Math.floor(cell / GRID) + half });
  }

  return path.toReversed();
};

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
        hop: null,
        leapAt: 0,
        path: [],
        prey: null,
        restUntil: 0,
        still: 0,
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

      if (mind.hop) {
        Bots.glide(world, unit, mind, now);
      } else if (unit.puff) {
        const t = now * 0.5 + unit.skin;
        world.walk(unit, Math.cos(t) * 0.22, Math.sin(t * 1.3) * 0.22, dt, now);
      } else if (unit.team === "wolf") {
        this.wolf(world, unit, mind, now, dt);
      } else {
        this.sheep(world, unit, mind, now, dt);
      }

      if (mind.hop || unit.puff) {
        mind.vx = 0;
        mind.vy = 0;
      } else {
        Bots.spread(world, unit, dt);
        Bots.steady(world, unit, mind, { x, y }, dt);
      }

      world.unstick(unit);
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

  private static glide(world: World, unit: Unit, mind: Mind, now: number) {
    const { hop } = mind;

    if (!hop || unit.puff) {
      mind.hop = null;

      return;
    }

    const k = Math.min(1, (now - hop.at) / LEAP_TIME);
    unit.x = hop.x0 + (hop.x1 - hop.x0) * k;
    unit.y = hop.y0 + (hop.y1 - hop.y0) * k;
    unit.air = k;

    if (k >= 1) {
      unit.air = 0;
      mind.hop = null;
      mind.path = [];
      world.unstick(unit);
    }
  }

  private static leap(world: World, unit: Unit, mind: Mind, now: number) {
    const spot = now >= mind.leapAt ? world.leapSpot(unit) : null;

    if (!spot || Math.hypot(spot.x - unit.x, spot.y - unit.y) < 2) {
      return;
    }

    mind.leapAt = now + (unit.team === "wolf" ? WOLF_LEAP_CD : SHEEP_LEAP_CD) * 1.2;
    mind.hop = { at: now, x0: unit.x, x1: spot.x, y0: unit.y, y1: spot.y };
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
      const { x, y } = unit;
      const far = Math.hypot(next.x - x, next.y - y);
      world.walk(unit, (next.x - x) / far, (next.y - y) / far, dt, now);
      mind.still = Math.hypot(unit.x - x, unit.y - y) < dt ? mind.still + dt : 0;

      if (unit.team === "sheep" && mind.still > 0.5) {
        mind.still = 0;
        mind.path = [];
        mind.build = [];
      }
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

    if (target) {
      mind.prey = { at: now, x: target.unit.x, y: target.unit.y };
      const face = Math.atan2(target.unit.y - unit.y, target.unit.x - unit.x);

      if (world.biteTarget(unit, face).sheep) {
        unit.face = face;
        world.bite(unit, face, now);

        return;
      }

      if (target.d < 5 && target.d > 2.6 && this.rng() < dt * 0.6 && !isPup(unit)) {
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

  private planHunt(world: World, unit: Unit, mind: Mind, now: number, flock: Unit[]) {
    mind.thinkAt = now + 0.45 + this.rng() * 0.25;

    if (mind.prey && now - mind.prey.at > 5.5) {
      mind.prey = null;
      mind.goal = null;
    }

    if (!mind.prey && (!mind.goal || Math.hypot(mind.goal.x - unit.x, mind.goal.y - unit.y) < 3)) {
      const puffs = [...world.units.values()].some((u) => u.puff);
      const hint = flock[Math.floor(this.rng() * flock.length)];

      if (hint && this.rng() < 0.35) {
        const off = () => (this.rng() - 0.5) * 16;
        mind.goal = { x: hint.x + off(), y: hint.y + off() };
      } else if (puffs && this.rng() < 0.4) {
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

  private lookout(world: World) {
    const spot = () => ({ x: 5 + this.rng() * (GRID - 10), y: 5 + this.rng() * (GRID - 10) });
    const [a, b] = [spot(), spot()];

    return world.heightAt(b.x, b.y) > world.heightAt(a.x, a.y) ? b : a;
  }

  private shop(world: World, unit: Unit, mind: Mind, now: number) {
    if (isPup(unit)) {
      return;
    }

    if (!mind.prey && now >= unit.skillAt && this.rng() < 0.3) {
      world.skill(unit, now);
    }

    const ware = SAVINGS[mind.bought % SAVINGS.length] ?? "fangs";

    if (World.priceOf(unit, ware) === Infinity) {
      mind.bought += 1;
    } else if (unit.gold > World.priceOf(unit, ware) + 4) {
      mind.bought += 1;
      const near = mind.prey ?? { x: unit.x, y: unit.y };
      world.buy(unit, ware, near.x, near.y, now);
    } else if (mind.prey && unit.gold > 60) {
      world.buy(unit, "boulder", mind.prey.x, mind.prey.y, now);
    }
  }

  private sheep(world: World, unit: Unit, mind: Mind, now: number, dt: number) {
    const eyes = eyesOf(world, "sheep", now);

    const pack = [...world.units.values()].filter(
      (u) => u.team === "wolf" && sees(world, eyes, "sheep", u, now),
    );

    const threat = now < world.huntAt - 1 ? null : nearest(unit, pack);

    if (threat && threat.d < 9) {
      this.flee(world, unit, mind, now, dt, threat);

      return;
    }

    if (now >= mind.thinkAt) {
      mind.thinkAt = now + 0.38 + this.rng() * 0.3;
      this.planSheep(world, unit, mind, now, pack);
    }

    const [job] = mind.build;

    if (job) {
      const { cost, size } = PIECES[job.kind];
      const why = world.refusal(unit, job.kind, job.x, job.y, now);

      if (why === "" && now >= unit.buildAt) {
        world.build(unit, job.kind, job.x, job.y, now);
        unit.buildAt = now + 0.23 + this.rng() * 0.2;
        mind.build.shift();
      } else if (why === "blocked" || why === "too many") {
        mind.build.shift();
      } else if (why === "too far" && mind.path.length === 0) {
        mind.path = findPath(world, unit, job.x + size + 0.5, job.y + size / 2, 60);

        if (mind.path.length === 0) {
          mind.build.shift();
        }
      } else if (why === "acorns" && unit.gold < cost - 3) {
        mind.build = [];
      }
    }

    Bots.follow(world, unit, mind, now, dt);
  }

  private planSheep(world: World, unit: Unit, mind: Mind, now: number, pack: Unit[]) {
    const puffs = [...world.units.values()].filter((u) => u.puff);
    const guard = pack.some((w) => Math.hypot(w.x - MID, w.y - MID) < 10);
    const late = world.endAt - now < 50;

    if (
      puffs.length > 0 &&
      !guard &&
      now > world.huntAt &&
      (mind.brave || late || puffs.length > 3)
    ) {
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

    if (inPen(unit.x, unit.y, 3) || Math.hypot(mind.home.x - unit.x, mind.home.y - unit.y) > 8) {
      mind.path = findPath(world, unit, mind.home.x, mind.home.y, 60);

      return;
    }

    if (mind.build.length === 0 && unit.gold > 4) {
      this.planFort(world, unit, mind);
    }

    if (unit.gold > 14 && this.rng() < 0.6) {
      world.improve(unit, Bots.nextUp(world, unit));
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

  private static nextUp(world: World, unit: Unit) {
    let best: Piece | null = null;
    let most = -Infinity;

    for (const p of world.pieces.values()) {
      const next = IMPROVES[p.kind];
      const far = Math.hypot(p.x + 1 - unit.x, p.y + 1 - unit.y);

      if (p.owner === unit.id && next && far < BUILD_REACH) {
        const kin = [
          [2, 0],
          [-1, 0],
          [0, 2],
          [0, -1],
        ].filter(([i = 0, j = 0]) => {
          const id = world.tiles[at(p.x + i, p.y + j)] ?? 0;

          return world.pieces.get(id)?.kind === next;
        }).length;

        const score = kin * 3 + (p.kind === "bale" ? 2 : 0) - far;

        if (score > most) {
          best = p;
          most = score;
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

  private static open(world: World, unit: Unit, x: number, y: number) {
    return ["", "too far"].includes(world.refusal(unit, "bale", x, y, world.huntAt));
  }

  private planFort(world: World, unit: Unit, mind: Mind) {
    if (!mind.yard) {
      this.layOut(world, unit, mind);
    }

    const { yard } = mind;

    if (!yard) {
      return;
    }

    const [px, py] = [yard.x + yard.prize[0], yard.y + yard.prize[1]];

    if (unit.gold > 20 && Bots.open(world, unit, px, py)) {
      mind.build.push({ kind: this.rng() < 0.4 ? "clover" : "honey", x: px, y: py });
    }

    const todo = yard.walls.flatMap(([sx, sy]) => {
      const [x, y] = [yard.x + sx, yard.y + sy];

      return Bots.open(world, unit, x, y)
        ? { d: Math.hypot(x + 1 - unit.x, y + 1 - unit.y), x, y }
        : [];
    });

    const from = todo.findIndex((s) => s.d === Math.min(...todo.map(({ d }) => d)));

    for (const { x, y } of [...todo.slice(from), ...todo.slice(0, from)].slice(0, 5)) {
      mind.build.push({ kind: this.rng() < 0.08 ? "hollow" : "bale", x, y });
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

      if (mind.hop) {
        return;
      }
    }

    if (threat.d < 6 && unit.gold >= 1 && now >= unit.buildAt) {
      const spot = World.corner(
        "bale",
        unit.x - Math.cos(away) * 1.9,
        unit.y - Math.sin(away) * 1.9,
      );

      world.build(unit, "bale", spot.x, spot.y, now);
      unit.buildAt = now + 0.34 + this.rng() * 0.3;
    }

    if (threat.d < 5 && now >= unit.skillAt) {
      world.skill(unit, now);
    }

    if (now >= mind.thinkAt || mind.path.length === 0) {
      mind.thinkAt = now + 0.27;
      this.bolt(world, unit, mind, away, threat.unit);
    }

    Bots.follow(world, unit, mind, now, dt);
  }
}
