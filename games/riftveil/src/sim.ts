import { spellsFor } from "./heroes.ts";

type Spell = ReturnType<typeof spellsFor>[number];

interface Point {
  x: number;
  z: number;
}

interface Projectile extends Point {
  id: number;
  i: number;
  life: number;
}

interface Mark extends Projectile {
  radius: number;
  duration: number;
  pull: boolean;
}

interface Shot extends Projectile {
  kind?: string;
  vx: number;
  vz: number;
}

interface CombatEvent extends Point {
  radius?: number;
  id: number;
  k: string;
  i: number;
  t: number;
}

export interface Fighter extends Point {
  kit: number;
  target: number;
  h: number;
  vx: number;
  vz: number;
  dx: number;
  dz: number;
  fx: number;
  fz: number;
  cd: number[];
  dash: number;
  ward: number;
  up: number[];
  pick: number;
}

export interface Input {
  x?: number;
  z?: number;
  aim?: { x: number; z: number };
  pick?: number;
  keys?: boolean[];
}

interface Round {
  phase: "ready" | "draw" | "pick" | "fight" | "end";
  time: number;
  r: number;
  shots: Shot[];
  marks: Mark[];
  p: Fighter[];
}

export interface Game extends Round {
  t: number;
  round: number;
  score: number[];
  id: number;
  events: CombatEvent[];
  win?: number;
}

export const at = <T>(items: readonly T[], index: number) => {
  const value = items[index];

  if (value === undefined) {
    throw new RangeError(`Missing item at ${index}`);
  }

  return value;
};

const flareRadius = spellsFor(2)[0].radius;
export const skills = ["flare", "dash", "nova", "storm"];
export const perks = ["Overcharge", "Slipstream", "Ironhide"];

export const fresh: (n?: number, kits?: readonly number[]) => Game = (n = 8, kits = []) => ({
  t: 0,
  round: 1,
  score: Array.from({ length: n }, () => 0),
  id: 0,
  events: [],
  ...start(Array.from({ length: n }, (_, i) => ({ kit: kits[i] ?? 2, up: [] }))),
});

const start: (roster: Pick<Fighter, "kit" | "up">[]) => Round = (roster) => {
  const n = roster.length;
  const radius = n === 2 ? 6 : 9;

  return {
    phase: "ready",
    time: 2.5,
    r: 12,
    shots: [],
    marks: [],
    p: roster.map(({ kit, up }, i) => {
      const angle = (2 * Math.PI * i) / n;
      const d = Math.cos(angle);
      const f = Math.sin(angle);

      return {
        x: f * radius,
        z: d * radius,
        target: -1,
        h: 100,
        vx: 0,
        vz: 0,
        dx: 0,
        dz: 0,
        fx: -f,
        fz: -d,
        cd: [0, 0, 0, 0],
        dash: 0,
        ward: 0,
        kit,
        up,
        pick: -1,
      };
    }),
  };
};

const len = Math.hypot;

const event = (s: Game, k: string, p: Point, i: number, radius?: number) => {
  s.id += 1;
  s.events.push({ id: s.id, k, radius, x: p.x, z: p.z, i, t: s.t });

  if (s.events.length > 24) {
    s.events.shift();
  }
};

const hit = (s: Game, i: number, x: number, z: number, d: number, force: number, owner: number) => {
  const a = at(s.p, i);
  const b = at(s.p, owner);

  if (a.dash > 0 || a.ward > 0) {
    return;
  }

  const l = len(x, z) || 1;

  const power =
    force *
    (((1 + (100 - a.h) * 0.012) * (1 + 0.14 * b.up.filter((v) => v === 0).length)) /
      (1 + 0.21 * a.up.filter((v) => v === 2).length));

  a.vx += (x / l) * power;
  a.vz += (z / l) * power;
  a.h = Math.max(0, a.h - d);
  event(s, "hit", a, i);
};

const closest = (s: Game, i: number) => {
  const a = at(s.p, i);
  let best = -1;
  let min = Infinity;

  for (const [j, b] of s.p.entries()) {
    if (j === i || !b.h) {
      continue;
    }

    const d = len(a.x - b.x, a.z - b.z);

    if (d < min) {
      best = j;
      min = d;
    }
  }

  return best;
};

const isGroundSpell = (kind: string) => kind === "storm" || kind === "meteor" || kind === "vortex";

const shouldCast = (
  spell: Spell,
  a: Fighter,
  distance: number,
  danger: boolean,
  edge: boolean,
  ranged: boolean,
) => {
  if (isGroundSpell(spell.kind)) {
    return ranged;
  }

  if (spell.kind === "mend") {
    return a.h <= 78;
  }

  if (spell.kind === "recoil") {
    return !edge && (danger || distance < 3);
  }

  if (spell.kind === "ward") {
    return danger || distance < 3;
  }

  return distance < spell.radius - 0.5 || danger;
};

export const ai = (s: Game, i = 1) => {
  const target = closest(s, i);

  if (target < 0 || !at(s.p, i).h) {
    return { pick: (s.round + i) % 3 };
  }

  const a = at(s.p, i);
  const b = at(s.p, target);
  const x = b.x - a.x;
  const z = b.z - a.z;
  const l = len(x, z) || 1;
  const edge = len(a.x, a.z) > s.r - 2;
  const side = Math.sin(s.t * 1.9 + i * 2) > 0.25 ? 1 : -1;
  const attack = s.time < 59 - (i % 4) * 0.3;
  const ranged = s.time < 57 && Math.cos(s.t * 1.1 + i * 1.7) > 0.87;
  const spells = spellsFor(a.kit);

  const rangedReady = [2, 3].some(
    (slot) => isGroundSpell(at(spells, slot).kind) && at(a.cd, slot) <= 1 / 60,
  );

  const lead = ranged && rangedReady ? 0.24 : Math.min(0.28, l / 34);
  const near = s.shots.some((q) => q.i !== i && len(q.x - a.x, q.z - a.z) < 3);

  return {
    x: edge ? -a.x : (x / l) * (l > 6 ? 1 : -0.45) + (z / l) * side,
    z: edge ? -a.z : (z / l) * (l > 6 ? 1 : -0.45) - (x / l) * side,
    keys: [
      attack && Math.sin(s.t * 2.6 + i * 5) > 0.42,
      edge || (near && Math.sin(s.t * 5) > 0.5),
      attack && shouldCast(spells[2], a, l, near, edge, ranged),
      attack && shouldCast(spells[3], a, l, near, edge, ranged),
    ],
    aim: { x: b.x + lead * b.dx, z: b.z + lead * b.dz },
    pick: (s.round + i) % 3,
  };
};

export const step = (s: Game, inputs: Input[], dt = 1 / 60) => {
  if (s.phase === "end") {
    return;
  }

  s.t += dt;
  s.time -= dt;

  if (s.phase === "draw") {
    if (s.time < 0) {
      Object.assign(s, start(s.p));
    }

    return;
  }

  if (s.phase === "pick") {
    for (const [i, a] of s.p.entries()) {
      const n = inputs[i]?.pick;

      if (n !== undefined && [0, 1, 2].includes(n)) {
        a.pick = n;
      }
    }

    if (s.time < 0 || (s.time < 6.5 && s.p.every((a) => a.pick >= 0))) {
      s.round += 1;
      Object.assign(s, start(s.p.map((a) => ({ kit: a.kit, up: [...a.up, Math.max(0, a.pick)] }))));
    }

    return;
  }

  for (const [i, fighter] of s.p.entries()) {
    faceAim(fighter, inputs[i]?.aim);
  }

  if (s.phase === "ready") {
    if (s.time <= 0) {
      s.phase = "fight";
      s.time = 60;
    }

    return;
  }

  s.r = Math.max(0.01, 12 - Math.max(0, 45 - s.time) * 0.31);
  const alive = s.p.map((a) => a.h > 0);
  const { moves, casts } = prepare(s, alive, inputs, dt);
  const shields = cast(s, alive, casts, inputs);
  reflect(s, shields);
  movePlayers(s, alive, moves, dt);
  separate(s, alive);
  projectiles(s, alive, dt);
  results(s, alive);
};

const faceAim = (a: Fighter, aim: Point | undefined) => {
  if (a.h <= 0 || !aim) {
    return;
  }

  const dx = aim.x - a.x;
  const dz = aim.z - a.z;
  const distance = len(dx, dz);

  if (Number.isFinite(distance) && distance > 0.0001) {
    a.fx = dx / distance;
    a.fz = dz / distance;
  }
};

const mobilityTime = new Map([
  ["dash", 0.17],
  ["rush", 0.23],
  ["glide", 0.13],
  ["recoil", 0.145],
]);

const dodge = (a: Fighter, spell: Spell, move: Point) => {
  const duration = mobilityTime.get(spell.kind);

  if (duration !== undefined) {
    const backward = spell.kind === "recoil";
    const useMove = !backward && (move.x !== 0 || move.z !== 0);
    const sign = backward ? -1 : 1;
    a.dash = duration;
    a.vx = 0;
    a.vz = 0;
    a.dx = useMove ? move.x : a.fx * sign;
    a.dz = useMove ? move.z : a.fz * sign;

    return true;
  }

  return false;
};

const defend = (s: Game, i: number, spell: Spell, move: Point) => {
  const a = at(s.p, i);

  if (dodge(a, spell, move)) {
    event(s, "dash", a, i);

    return true;
  }

  if (spell.kind === "ward") {
    a.ward = 0.8;
    event(s, "dash", a, i);

    return true;
  }

  if (spell.kind === "mend") {
    a.h = Math.min(100, a.h + 22);
    event(s, "nova", a, i, 1.4);

    return true;
  }

  return false;
};

const prepareBody = (a: Fighter, u: Input, dt: number) => {
  const x = u.x !== undefined && Number.isFinite(u.x) ? u.x : 0;
  const z = u.z !== undefined && Number.isFinite(u.z) ? u.z : 0;
  const l = Math.max(1, len(x, z));
  const move = { x: x / l, z: z / l };
  a.cd = a.cd.map((c) => Math.max(0, c - dt));
  a.dash = Math.max(0, a.dash - dt);
  a.ward = Math.max(0, a.ward - dt);

  if (a.dash > 0) {
    return { move };
  }

  const slot = [1, 2, 3, 0].find((k) => a.cd[k] === 0 && u.keys?.[k] === true);

  if (slot === undefined) {
    return { move };
  }

  const spell = at(spellsFor(a.kit), slot);
  const boost = slot === 1 ? 0.28 * a.up.filter((v) => v === 1).length : 0;
  a.cd[slot] = spell.cooldown / (1 + boost);

  return { move, spell };
};

const prepare = (s: Game, alive: boolean[], inputs: Input[], dt: number) => {
  const moves: Point[] = [];
  const casts = new Map<number, Spell>();

  for (let i = 0; i < s.p.length; i += 1) {
    if (alive[i] !== true) {
      continue;
    }

    const a = at(s.p, i);
    const u = inputs[i] ?? {};
    const { move, spell } = prepareBody(a, u, dt);
    moves[i] = move;

    if (!spell) {
      continue;
    }

    if (!defend(s, i, spell, move)) {
      casts.set(i, spell);
    }
  }

  return { moves, casts };
};

const speeds = new Map([
  ["shard", 30],
  ["spark", 24],
  ["gale", 18],
  ["lance", 34],
]);

const fire = (s: Game, i: number, kind: string) => {
  const a = at(s.p, i);
  const speed = speeds.get(kind) ?? 22;
  event(s, "flare", a, i);

  for (const angle of kind === "salvo" ? [0, -0.22, 0.22] : [0]) {
    if (angle !== 0) {
      s.id += 1;
    }

    const c = Math.cos(angle);
    const d = Math.sin(angle);
    s.shots.push({
      id: s.id,
      i,
      x: a.x,
      z: a.z,
      kind,
      vx: speed * (c * a.fx - d * a.fz),
      vz: speed * (d * a.fx + c * a.fz),
      life: 1.65,
    });
  }
};

const mark = (s: Game, i: number, spell: Spell, aim: Point | undefined) => {
  const a = at(s.p, i);
  const point = aim ?? { x: a.x + a.fx * 10, z: a.z + a.fz * 10 };
  const pull = spell.kind === "vortex";
  const duration = pull ? 0.65 : 0.84;
  const life = spell.kind === "meteor" ? 1.2 : duration;
  event(s, "storm", a, i, spell.radius);
  s.marks.push({
    id: s.id,
    i,
    x: point.x,
    z: point.z,
    radius: spell.radius,
    duration: life,
    life,
    pull,
  });
};

const repel = (s: Game, i: number, spell: Spell, alive: boolean[]) => {
  const a = at(s.p, i);
  event(s, "nova", a, i, spell.radius);
  const [damage, force] = repelStats.get(spell.kind) ?? [14, 24];

  for (const [j, p] of s.p.entries()) {
    if (j !== i && alive[j] === true && len(p.x - a.x, p.z - a.z) < spell.radius) {
      hit(s, j, p.x - a.x, p.z - a.z, damage, force, i);
    }
  }
};

const repelStats = new Map<string, [number, number]>([
  ["blast", [23, 27]],
  ["frost", [9, 21]],
]);

const cast = (s: Game, alive: boolean[], casts: Map<number, Spell>, inputs: Input[]) => {
  const shields = new Map<number, Spell>();

  for (const [i, spell] of casts) {
    if (isGroundSpell(spell.kind)) {
      mark(s, i, spell, inputs[i]?.aim);
    } else if (spell.kind === "nova" || spell.kind === "blast" || spell.kind === "frost") {
      repel(s, i, spell, alive);

      if (spell.kind !== "blast") {
        shields.set(i, spell);
      }
    } else {
      fire(s, i, spell.kind);
    }
  }

  return shields;
};

const reflect = (s: Game, shields: Map<number, Spell>) => {
  if (shields.size === 0) {
    return;
  }

  s.shots = s.shots.filter((q) => {
    let i = -1;
    let d = Infinity;

    for (const [j, spell] of shields) {
      const p = at(s.p, j);
      const dist = len(q.x - p.x, q.z - p.z);

      if (j !== q.i && dist < spell.radius && dist < d) {
        i = j;
        d = dist;
      }
    }

    if (i < 0) {
      return true;
    }

    event(s, "return", q, i);

    if (shields.get(i)?.kind === "frost") {
      return false;
    }

    const a = at(s.p, i);
    q.i = i;
    q.vx = a.fx * 26;
    q.vz = a.fz * 26;

    return true;
  });
};

const moveBody = (a: Fighter, { x, z }: Point, dt: number) => {
  if (!a.dash) {
    a.dx += (x * 5.6 - a.dx) * 0.24;
    a.dz += (z * 5.6 - a.dz) * 0.24;
  }

  const v = a.dash ? 27 : 1;
  a.x += (a.dx * v + a.vx) * dt;
  a.z += (a.dz * v + a.vz) * dt;
  a.vx *= 0.923;
  a.vz *= 0.923;
};

export const predictMotion = (a: Fighter, input: Input, dt: number) => {
  faceAim(a, input.aim);
  const { move, spell } = prepareBody(a, input, dt);

  if (spell) {
    dodge(a, spell, move);
  }

  moveBody(a, move, dt);
};

const movePlayers = (s: Game, alive: boolean[], moves: Point[], dt: number) => {
  for (let i = 0; i < s.p.length; i += 1) {
    if (alive[i] !== true) {
      continue;
    }

    const a = at(s.p, i);
    moveBody(a, at(moves, i), dt);

    if (len(a.x, a.z) > s.r && !a.dash && !a.ward) {
      a.h = Math.max(0, a.h - dt * (s.time <= 0 ? 55 : 14));
    }
  }
};

const separate = (s: Game, alive: boolean[]) => {
  for (let i = 0; i < s.p.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      if (alive[i] !== true || alive[j] !== true) {
        continue;
      }

      const a = at(s.p, i);
      const b = at(s.p, j);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l = len(dx, dz) || 0.001;

      if (l < 1.6 && !a.dash && !b.dash) {
        const f = (1.6 - l) / 2 / l;
        a.x -= dx * f;
        a.z -= dz * f;
        b.x += dx * f;
        b.z += dz * f;
      }
    }
  }
};

const boltStats = new Map<string, [number, number]>([
  ["spark", [6, 7]],
  ["gale", [8, 23]],
  ["lance", [17, 11]],
  ["salvo", [5, 6]],
  ["shard", [11, 17]],
]);

const detonate = (s: Game, q: Mark, alive: boolean[]) => {
  event(s, "strike", q, q.i, q.radius);
  const owner = at(s.p, q.i);
  const heavy = q.duration > 1;

  for (const [j, a] of s.p.entries()) {
    if (j === q.i || alive[j] !== true || len(a.x - q.x, a.z - q.z) >= q.radius) {
      continue;
    }

    if (q.pull) {
      hit(s, j, q.x - a.x, q.z - a.z, 12, 23, q.i);
    } else {
      hit(s, j, a.x - owner.x, a.z - owner.z, heavy ? 29 : 21, heavy ? 34 : 28, q.i);
    }
  }
};

const projectiles = (s: Game, alive: boolean[], dt: number) => {
  s.shots = s.shots.filter((q) => {
    q.x += q.vx * dt;
    q.z += q.vz * dt;
    q.life -= dt;

    for (const [j, a] of s.p.entries()) {
      if (j === q.i || alive[j] !== true) {
        continue;
      }

      if (len(a.x - q.x, a.z - q.z) < flareRadius && !a.dash) {
        const [damage, force] = boltStats.get(q.kind ?? "flare") ?? [9, 11];
        hit(s, j, q.vx, q.vz, damage, force, q.i);

        return false;
      }
    }

    return q.life > 0;
  });
  s.marks = s.marks.filter((q) => {
    q.life -= dt;

    if (q.life > 0) {
      return true;
    }

    detonate(s, q, alive);

    return false;
  });
};

const results = (s: Game, alive: boolean[]) => {
  let remaining = 0;
  let winner = -1;

  for (const [i, a] of s.p.entries()) {
    if (a.h) {
      remaining += 1;
      winner = i;
    } else if (alive[i] === true) {
      event(s, "ko", a, i);
    }
  }

  for (const [i, a] of s.p.entries()) {
    if (a.h > 0) {
      a.target = -1;
    } else if (!(s.p[a.target]?.h ?? 0)) {
      a.target = closest(s, i);
    }
  }

  if (remaining <= 1) {
    s.win = winner;

    if (winner >= 0) {
      s.score[winner] = at(s.score, winner) + 1;
    }

    if (winner < 0) {
      s.phase = "draw";
    } else {
      s.phase = s.score.includes(3) ? "end" : "pick";
    }

    s.time = winner < 0 ? 2.5 : 8;
  }
};
