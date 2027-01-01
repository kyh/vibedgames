import {
  arenaRadius,
  cover,
  moveWithCover,
  resolveCover,
  obstruction,
  jumpHeight,
  jumpTime,
} from "./arena.ts";
import { markDuration, spellsFor } from "./heroes.ts";
import { advanceBurn, inflict, noEffects, recharge, effectTime } from "./elements.ts";
import type { Effects } from "./elements.ts";

type Spell = ReturnType<typeof spellsFor>[number];

type Cast = Spell & { bonus: number };

interface Point {
  x: number;
  z: number;
}

interface Projectile extends Point {
  id: number;
  i: number;
  life: number;
  bonus?: number;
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
  boltId?: number;
  spell?: string;
  pull?: boolean;
  pushX?: number;
  pushZ?: number;
  damage?: number;
  owner?: number;
  radius?: number;
  id: number;
  k: string;
  i: number;
  t: number;
}

export interface Fighter extends Point, Effects {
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
  air: number;
  airStart: number;
  doubleJumped: boolean;
  jumpHeld: boolean;
  jumpCd: number;
  escapeCd: number;
  recovery: number;
  dashHeld: boolean;
  up: number[];
  pick: number;
}

export interface Input {
  x?: number;
  z?: number;
  aim?: { x: number; z: number };
  pick?: number;
  jump?: boolean;
  dashTap?: boolean;
  keys?: boolean[];
}

interface Round {
  phase: "ready" | "draw" | "pick" | "fight" | "end";
  time: number;
  r: number;
  coverHp: number[];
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
const signatureSlots = [2, 3, 4] as const;
export const inputSlots = [0, 1, ...signatureSlots] as const;
export const upgradeSlots = [0, ...signatureSlots] as const;
const castPriority = [1, ...signatureSlots, 0] as const;
const pickDuration = 12;

const gains = new Map([
  ["salvo", 1],
  ["spark", 1],
  ["lance", 3],
  ["nova", 3],
  ["blast", 4],
  ["storm", 4],
  ["meteor", 5],
  ["vortex", 3],
  ["mend", 5],
  ["recoil", 25],
  ["ward", 0.2],
]);

const gainFor = (spell: Spell) => gains.get(spell.kind) ?? 2;

const benefitFor = (spell: Spell) => {
  const gain = gainFor(spell);

  switch (spell.kind) {
    case "mend": {
      return `+${gain} health restored`;
    }

    case "ward": {
      return `+${gain}s protection`;
    }

    case "recoil": {
      return `+${gain}% recharge speed`;
    }

    case "salvo": {
      return `+${gain} damage per bolt`;
    }

    default: {
      return `+${gain} damage`;
    }
  }
};

const upgrades = (a: Fighter, slot: number) =>
  a.up.filter((pick) => upgradeSlots[pick] === slot).length;

export const upgradesFor = (a: Fighter) =>
  upgradeSlots.map((slot) => {
    const spell = at(spellsFor(a.kit), slot);

    return { spell, slot, rank: 1 + upgrades(a, slot), benefit: benefitFor(spell) };
  });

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
  const radius = n === 2 ? 6 : 10.5;

  return {
    phase: "ready",
    time: 2.5,
    r: arenaRadius,
    coverHp: cover.map((c) => (c.crystal ? 3 : 1)),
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
        cd: inputSlots.map(() => 0),
        dash: 0,
        ward: 0,
        ...noEffects,
        air: 0,
        airStart: 0,
        doubleJumped: false,
        jumpHeld: false,
        jumpCd: 0,
        escapeCd: 0,
        recovery: 0,
        dashHeld: false,
        kit,
        up,
        pick: -1,
      };
    }),
  };
};

const len = Math.hypot;

const event = (
  s: Game,
  k: string,
  p: Point,
  i: number,
  radius?: number,
  details?: Pick<CombatEvent, "spell" | "damage" | "owner" | "pushX" | "pushZ" | "pull" | "boltId">,
) => {
  s.id += 1;
  s.events.push({ id: s.id, k, radius, x: p.x, z: p.z, i, t: s.t, ...details });

  if (s.events.length > 24) {
    s.events.shift();
  }
};

const hit = (
  s: Game,
  i: number,
  x: number,
  z: number,
  d: number,
  force: number,
  owner: number,
  kind: string,
  boltId?: number,
) => {
  const a = at(s.p, i);

  if (a.h <= 0 || a.dash > 0 || a.ward > 0) {
    return;
  }

  const l = len(x, z) || 1;

  const power = force * (1 + (100 - a.h) * 0.012);
  const damage = Math.min(a.h, d);

  a.recovery = 0.5;
  const pushX = (x / l) * power;
  const pushZ = (z / l) * power;
  a.vx += pushX;
  a.vz += pushZ;
  a.h -= damage;
  inflict(a, kind, owner);
  const pull = kind === "vortex" ? true : undefined;
  event(s, "hit", a, i, undefined, { spell: kind, damage, owner, pushX, pushZ, pull, boltId });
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

const leapOverAttack = (s: Game, a: Fighter, i: number) => {
  if (a.air > 0 ? a.doubleJumped || a.air > 0.32 : a.jumpCd > 0) {
    return false;
  }

  const danger = s.marks.some(
    (q) =>
      q.i !== i &&
      q.life < 0.26 &&
      q.life > 0.18 &&
      (q.id + i) % 3 !== 0 &&
      len(q.x - a.x, q.z - a.z) < q.radius,
  );

  if (danger) {
    return true;
  }

  if (at(a.cd, 1) === 0) {
    return false;
  }

  return s.shots.some((q) => {
    if (q.i === i || q.life > 1.65 - (0.105 + 0.012 * (q.id % 4))) {
      return false;
    }

    const dx = a.x - q.x;
    const dz = a.z - q.z;

    const time = (dx * q.vx + dz * q.vz) / (q.vx * q.vx + q.vz * q.vz);

    return (
      time > 0.18 &&
      time < 0.32 &&
      len(dx - time * q.vx, dz - time * q.vz) < 1.5 &&
      obstruction(q, a, s.coverHp, 0.14) < 0
    );
  });
};

export const ai = (s: Game, i = 1) => {
  const target = closest(s, i);
  const pick = (s.round + i) % upgradeSlots.length;

  if (target < 0 || !at(s.p, i).h) {
    return { pick };
  }

  const a = at(s.p, i);
  const b = at(s.p, target);
  const x = b.x - a.x;
  const z = b.z - a.z;
  const l = len(x, z) || 1;
  const edge = len(a.x, a.z) > s.r - 2;
  const barrier = obstruction(a, b, s.coverHp, 0.4);
  const side = Math.sin(s.t * 1.9 + i * 2) > 0.25 ? 1 : -1;
  const attack = s.time < 59 - (i % 4) * 0.3;
  const ranged = s.time < 57 && Math.cos(s.t * 1.1 + i * 1.7) > 0.87;
  const spells = spellsFor(a.kit);

  const rangedReady = signatureSlots.some(
    (slot) => isGroundSpell(at(spells, slot).kind) && at(a.cd, slot) <= 1 / 60,
  );

  const lead = ranged && rangedReady ? 0.24 : Math.min(0.28, l / 34);
  const near = s.shots.some((q) => q.i !== i && len(q.x - a.x, q.z - a.z) < 3);

  const blocked = barrier >= 0 && !at(cover, barrier).crystal;
  const pursuit = l > 6 ? 1 : -0.45;
  const advance = blocked ? 0.25 : pursuit;

  return {
    jump: leapOverAttack(s, a, i),
    x: edge ? -a.x : (x / l) * advance + (z / l) * side,
    z: edge ? -a.z : (z / l) * advance - (x / l) * side,
    keys: [
      attack && !blocked && Math.sin(s.t * 2.6 + i * 5) > 0.42,
      edge || (near && Math.sin(s.t * 5) > 0.5),
      ...signatureSlots.map((slot) => attack && shouldCast(spells[slot], a, l, near, edge, ranged)),
    ],
    aim: { x: b.x + lead * b.dx, z: b.z + lead * b.dz },
    pick,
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

      if (n !== undefined && upgradeSlots[n] !== undefined) {
        a.pick = n;
      }
    }

    if (s.time < 0 || (s.time < pickDuration - 1.5 && s.p.every((a) => a.pick >= 0))) {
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

  s.r = Math.max(0.01, arenaRadius - Math.max(0, 45 - s.time) * 0.36);
  const alive = s.p.map((a) => a.h > 0);
  const { moves, casts } = prepare(s, alive, inputs, dt);
  const shields = cast(s, alive, casts, inputs);
  reflect(s, shields);
  movePlayers(s, alive, moves, dt);
  separate(s, alive);

  for (const a of s.p) {
    resolveCover(a, s.coverHp);
  }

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

export const dodgeDuration = (kind: string) => mobilityTime.get(kind);

const blink = (a: Fighter, move: Point, health: readonly number[]) => {
  const distance = len(move.x, move.z);
  const dx = distance ? move.x / distance : a.fx;
  const dz = distance ? move.z / distance : a.fz;
  a.recovery = 0;
  a.dx = 0;
  a.dz = 0;
  a.vx = 0;
  a.vz = 0;
  a.ward = Math.max(a.ward, 0.1);

  for (let range = 50; range > 0; range -= 1) {
    const end = { x: a.x + (dx * range) / 10, z: a.z + (dz * range) / 10 };

    if (obstruction(end, end, health, 0.45) < 0) {
      a.x = end.x;
      a.z = end.z;
      break;
    }
  }
};

const dodge = (a: Fighter, spell: Spell, move: Point, health: readonly number[]) => {
  if (spell.kind === "blink") {
    blink(a, move, health);

    return true;
  }

  const duration = dodgeDuration(spell.kind);

  if (duration !== undefined) {
    const backward = spell.kind === "recoil";
    const magnitude = len(move.x, move.z);
    const useMove = !backward && magnitude > 0;
    const sign = backward ? -1 : 1;
    a.recovery = 0;
    a.dash = duration;
    a.vx = 0;
    a.vz = 0;
    a.dx = useMove ? move.x / magnitude : a.fx * sign;
    a.dz = useMove ? move.z / magnitude : a.fz * sign;

    return true;
  }

  return false;
};

const ward = (a: Fighter, spell: Cast) => {
  a.ward = 0.8 + spell.bonus;
  Object.assign(a, noEffects);
};

const defend = (s: Game, i: number, spell: Cast, move: Point) => {
  const a = at(s.p, i);
  const teleport = spell.kind === "blink";

  if (teleport) {
    event(s, "blink", a, i, undefined, { spell: spell.kind });
  }

  if (dodge(a, spell, move, s.coverHp)) {
    event(s, teleport ? "blinkIn" : "dash", a, i, undefined, { spell: spell.kind });

    return true;
  }

  if (spell.kind === "ward") {
    ward(a, spell);
    event(s, "dash", a, i, undefined, { spell: spell.kind });

    return true;
  }

  if (spell.kind === "mend") {
    a.h = Math.min(100, a.h + 22 + spell.bonus);
    event(s, "nova", a, i, 1.4, { spell: spell.kind });

    return true;
  }

  return false;
};

const moveIntent = (u: Input) => {
  const x = u.x !== undefined && Number.isFinite(u.x) ? u.x : 0;
  const z = u.z !== undefined && Number.isFinite(u.z) ? u.z : 0;
  const magnitude = len(x, z);

  if (magnitude < 1e-8) {
    return { x: 0, z: 0 };
  }

  const l = Math.max(1, magnitude);

  return { x: x / l, z: z / l };
};

const prepareBody = (a: Fighter, u: Input, dt: number) => {
  const move = moveIntent(u);
  const spells = spellsFor(a.kit);
  a.cd = recharge(a.cd, spells, a.shock, dt);
  a.shock = effectTime(a.shock, dt);
  a.dash = Math.max(0, a.dash - dt);
  a.ward = Math.max(0, a.ward - dt);

  a.air = Math.max(0, a.air - dt);

  if (a.air === 0) {
    a.airStart = 0;
    a.doubleJumped = false;
  }

  const lift = u.jump === true && !a.jumpHeld;
  a.jumpHeld = u.jump === true;
  a.jumpCd = Math.max(0, a.jumpCd - dt);
  a.escapeCd = Math.max(0, a.escapeCd - dt);
  a.recovery = Math.max(0, a.recovery - dt);
  const pressed = u.keys?.[1] === true && (!a.dashHeld || u.dashTap === true);
  a.dashHeld = u.keys?.[1] === true;

  if (a.dash > 0) {
    return { move };
  }

  if (pressed && a.recovery > 0 && at(a.cd, 1) > 0 && a.escapeCd === 0) {
    a.escapeCd = 7;

    return { move, spell: { ...spells[1], bonus: 0 }, escape: true };
  }

  if (lift && (a.air > 0 ? !a.doubleJumped : a.jumpCd === 0)) {
    a.doubleJumped = a.air > 0;
    a.airStart = jumpHeight(a.air);
    a.air = jumpTime;
    a.jumpCd = 1.25;
  }

  const canBlink = pressed || spells[1].kind !== "blink";

  const slot = castPriority.find(
    (k) => a.cd[k] === 0 && u.keys?.[k] === true && (k !== 1 || canBlink),
  );

  if (slot === undefined) {
    return { move };
  }

  const spell = at(spells, slot);
  const bonus = gainFor(spell) * upgrades(a, slot);
  a.cd[slot] = spell.kind === "recoil" ? spell.cooldown / (1 + bonus / 100) : spell.cooldown;

  return { move, spell: { ...spell, bonus } };
};

const prepare = (s: Game, alive: boolean[], inputs: Input[], dt: number) => {
  const moves: Point[] = [];
  const casts = new Map<number, Cast>();

  for (let i = 0; i < s.p.length; i += 1) {
    if (alive[i] !== true) {
      continue;
    }

    const a = at(s.p, i);
    const u = inputs[i] ?? {};
    const previousAir = a.air;
    const { move, spell, escape } = prepareBody(a, u, dt);

    if (a.air > previousAir) {
      event(s, a.doubleJumped ? "doubleJump" : "jump", a, i);
    }

    if (escape === true) {
      event(s, "escape", a, i);
    }

    moves[i] = move;

    if (spell && !defend(s, i, spell, move)) {
      casts.set(i, spell);
    }

    const owner = a.burnOwner;
    const damage = Math.min(a.h, advanceBurn(a, dt));

    if (damage > 0 && a.ward === 0 && a.dash === 0) {
      a.h -= damage;
      event(s, "burn", a, i, undefined, { damage, owner });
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

const fire = (s: Game, i: number, { kind, bonus }: Cast) => {
  const a = at(s.p, i);
  const speed = speeds.get(kind) ?? 22;
  event(s, "flare", a, i, undefined, { spell: kind });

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
      bonus,
      vx: speed * (c * a.fx - d * a.fz),
      vz: speed * (d * a.fx + c * a.fz),
      life: 1.65,
    });
  }
};

const mark = (s: Game, i: number, spell: Cast, aim: Point | undefined) => {
  const a = at(s.p, i);
  const point = aim ?? { x: a.x + a.fx * 10, z: a.z + a.fz * 10 };
  const pull = spell.kind === "vortex";
  const life = markDuration(spell.kind);
  event(s, "storm", a, i, spell.radius, { spell: spell.kind });
  s.marks.push({
    id: s.id,
    i,
    x: point.x,
    z: point.z,
    radius: spell.radius,
    bonus: spell.bonus,
    duration: life,
    life,
    pull,
  });
};

const repel = (s: Game, i: number, spell: Cast, alive: boolean[]) => {
  const a = at(s.p, i);
  event(s, "nova", a, i, spell.radius, { spell: spell.kind });
  const [damage, force] = repelStats.get(spell.kind) ?? [14, 24];

  for (const [j, p] of s.p.entries()) {
    if (
      j !== i &&
      alive[j] === true &&
      jumpHeight(p.air, p.airStart) < 0.85 &&
      len(p.x - a.x, p.z - a.z) < spell.radius &&
      obstruction(a, p, s.coverHp) < 0
    ) {
      hit(s, j, p.x - a.x, p.z - a.z, damage + spell.bonus, force, i, spell.kind);
    }
  }
};

const repelStats = new Map<string, [number, number]>([
  ["blast", [23, 27]],
  ["frost", [9, 21]],
]);

const cast = (s: Game, alive: boolean[], casts: Map<number, Cast>, inputs: Input[]) => {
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
      fire(s, i, spell);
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

      if (j !== q.i && dist < spell.radius && dist < d && obstruction(q, p, s.coverHp) < 0) {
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

const moveBody = (a: Fighter, { x, z }: Point, dt: number, health: readonly number[]) => {
  if (!a.dash) {
    const speed = 5.6 * (a.chill > 0 ? 0.7 : 1);
    a.dx += (x * speed - a.dx) * 0.24;
    a.dz += (z * speed - a.dz) * 0.24;
  }

  a.chill = effectTime(a.chill, dt);
  const v = a.dash ? 27 : 1;
  moveWithCover(a, (a.dx * v + a.vx) * dt, (a.dz * v + a.vz) * dt, health);
  a.vx *= 0.923;
  a.vz *= 0.923;
};

export const predictMotion = (a: Fighter, input: Input, dt: number, health: readonly number[]) => {
  faceAim(a, input.aim);
  const { move, spell } = prepareBody(a, input, dt);

  if (spell?.kind === "ward") {
    ward(a, spell);
  } else if (spell) {
    dodge(a, spell, move, health);
  }

  advanceBurn(a, dt);
  moveBody(a, move, dt, health);
};

const movePlayers = (s: Game, alive: boolean[], moves: Point[], dt: number) => {
  for (let i = 0; i < s.p.length; i += 1) {
    if (alive[i] !== true) {
      continue;
    }

    const a = at(s.p, i);
    moveBody(a, at(moves, i), dt, s.coverHp);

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
        moveWithCover(a, -dx * f, -dz * f, s.coverHp);
        moveWithCover(b, dx * f, dz * f, s.coverHp);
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
  const owner = at(s.p, q.i);
  const heavy = q.duration > 1;
  const impact = heavy ? "meteor" : "storm";
  event(s, "strike", q, q.i, q.radius, { spell: q.pull ? "vortex" : impact });

  for (const [j, a] of s.p.entries()) {
    if (
      j === q.i ||
      alive[j] !== true ||
      jumpHeight(a.air, a.airStart) >= 0.85 ||
      len(a.x - q.x, a.z - q.z) >= q.radius
    ) {
      continue;
    }

    if (q.pull) {
      hit(s, j, q.x - a.x, q.z - a.z, 12 + (q.bonus ?? 0), 23, q.i, "vortex");
    } else {
      hit(
        s,
        j,
        a.x - owner.x,
        a.z - owner.z,
        (heavy ? 29 : 21) + (q.bonus ?? 0),
        heavy ? 34 : 28,
        q.i,
        impact,
      );
    }
  }
};

const fighterEntryFraction = (q: Shot, a: Point, dx: number, dz: number) => {
  const x = q.x - a.x;
  const z = q.z - a.z;
  const gap = x * x + z * z - flareRadius * flareRadius;

  if (gap < 0) {
    return 0;
  }

  const dot = x * dx + z * dz;
  const travel = dx * dx + dz * dz;
  const disc = dot * dot - travel * gap;

  if (dot >= 0 || disc <= 0) {
    return Infinity;
  }

  return (-dot - Math.sqrt(disc)) / travel;
};

const projectiles = (s: Game, alive: boolean[], dt: number) => {
  s.shots = s.shots.filter((q) => {
    const dx = q.vx * dt;
    const dz = q.vz * dt;
    let first = 1;
    let target = -1;

    for (const [j, a] of s.p.entries()) {
      if (j === q.i || alive[j] !== true || a.dash || jumpHeight(a.air, a.airStart) >= 1.12) {
        continue;
      }

      const t = fighterEntryFraction(q, a, dx, dz);

      if (t < first) {
        first = t;
        target = j;
      }
    }

    const end = { x: q.x + dx * first, z: q.z + dz * first };
    const block = obstruction(q, end, s.coverHp, 0.14);

    if (block >= 0) {
      const c = at(cover, block);

      if (c.crystal) {
        s.coverHp[block] = at(s.coverHp, block) - 1;
      }

      if (at(s.coverHp, block) > 0) {
        event(s, "block", q, q.i, undefined, { boltId: q.id });
      } else {
        event(s, "shatter", c, q.i, undefined, { boltId: q.id });
      }

      return false;
    }

    if (target >= 0) {
      const kind = q.kind ?? "flare";
      const [damage, force] = boltStats.get(kind) ?? [9, 11];
      hit(s, target, q.vx, q.vz, damage + (q.bonus ?? 0), force, q.i, kind, q.id);

      return false;
    }

    q.x = end.x;
    q.z = end.z;
    q.life -= dt;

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
      Object.assign(a, noEffects);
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

    s.time = winner < 0 ? 2.5 : pickDuration;
  }
};
