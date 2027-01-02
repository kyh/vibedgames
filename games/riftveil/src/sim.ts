import {
  benefitFor,
  endAura,
  gainFor,
  holdFor,
  launch,
  release,
  runZones,

} from "./abilities.ts";
import {
  altitude,
  arenaRadius,
  cover,
  jumpHeight,
  jumpTime,
  moveWithCover,
  obstruction,
  resolveCover,
} from "./arena.ts";
import { closest } from "./bots.ts";
import { emit, interrupt, strike } from "./combat.ts";
import { advanceBurn, effectTime, noEffects, recharge } from "./elements.ts";
import { boltRadius, isSpellSlot, spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { at } from "./state.ts";
import type { Aura, Fighter, Game, Input, Point, Round, Shot } from "./state.ts";

const spellSlots = [2, 3, 4, 5] as const;
export const inputSlots = [0, 1, ...spellSlots] as const;
export const upgradeSlots = [0, ...spellSlots] as const;
const pickDuration = 12;
export const roundTime = 75;
/** Seconds left when the floor starts to fall away. */
export const closingTime = 55;
const walkSpeed = 6.2;
const len = Math.hypot;

const ranks = (a: Fighter, slot: number) =>
  a.up.filter((pick) => upgradeSlots[pick] === slot).length;

const bonusFor = (a: Fighter, slot: number) =>
  ranks(a, slot) * gainFor(at(spellsFor(a.kit), slot).kind);

export const upgradesFor = (a: Fighter) =>
  upgradeSlots.map((slot) => {
    const spell = at(spellsFor(a.kit), slot);

    return { spell, slot, rank: 1 + ranks(a, slot), benefit: benefitFor(spell.kind) };
  });

const start = (roster: Pick<Fighter, "kit" | "up">[]): Round => {
  const n = roster.length;
  const radius = n === 2 ? 7.5 : 17;

  return {
    phase: "ready",
    time: 2.5,
    r: arenaRadius,
    coverHp: cover.map((c) => (c.crystal ? 3 : 1)),
    shots: [],
    zones: [],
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
        hop: 0,
        hopTime: 0,
        hopApex: 0,
        doubleJumped: false,
        jumpHeld: false,
        jumpCd: 0,
        escapeCd: 0,
        recovery: 0,
        dashHeld: false,
        castSlot: -1,
        cast: 0,
        castX: 0,
        castZ: 0,
        hold: 0,
        root: 0,
        reel: 0,
        leap: 0,
        aura: "",
        auraT: 0,
        kit,
        up,
        pick: -1,
      };
    }),
  };
};

/** A new match. Seats without a kit play the heroes in turn. */
export const fresh = (n = 8, kits: readonly number[] = []): Game => ({
  t: 0,
  round: 1,
  score: Array.from({ length: n }, () => 0),
  id: 0,
  events: [],
  ...start(Array.from({ length: n }, (_, i) => ({ kit: kits[i] ?? i % 6, up: [] }))),
});

const face = (a: Fighter, x: number, z: number) => {
  const dx = x - a.x;
  const dz = z - a.z;
  const distance = len(dx, dz);

  if (Number.isFinite(distance) && distance > 0.0001) {
    a.fx = dx / distance;
    a.fz = dz / distance;
  }
};

const turn = (a: Fighter, aim: Point | undefined) => {
  if (a.h > 0 && aim && a.castSlot < 0 && a.leap === 0 && a.reel === 0 && a.root === 0) {
    face(a, aim.x, aim.z);
  }
};

const dashTimes = new Map([
  ["dash", 0.17],
  ["charge", 0.23],
  ["glide", 0.13],
  ["gust", 0.19],
]);

export const teleports = (spell: Spell) => !dashTimes.has(spell.kind);

const teleport = (a: Fighter, move: Point, health: readonly number[]) => {
  const distance = len(move.x, move.z);
  const dx = distance ? move.x / distance : a.fx;
  const dz = distance ? move.z / distance : a.fz;
  a.dx = 0;
  a.dz = 0;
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

const dodge = (a: Fighter, move: Point, health: readonly number[]) => {
  const { kind } = spellsFor(a.kit)[1];
  const duration = dashTimes.get(kind);
  interrupt(a);
  a.recovery = 0;
  a.reel = 0;
  a.hop = 0;
  a.hold = 0;
  a.vx = 0;
  a.vz = 0;

  if (duration === undefined) {
    teleport(a, move, health);

    return;
  }

  const magnitude = len(move.x, move.z);
  a.dash = duration;
  a.dx = magnitude > 0 ? move.x / magnitude : a.fx;
  a.dz = magnitude > 0 ? move.z / magnitude : a.fz;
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

/** Leeway for an aim that was rounded on its way to the host. */
const slack = 0.05;

/** Whether the point a player aims at is within a spell's reach. */
export const inReach = (spell: Spell, a: Point, aim: Point) =>
  spell.shape === "self" || len(aim.x - a.x, aim.z - a.z) <= spell.range + slack;

const wind = (a: Fighter, dt: number) => {
  const wasLeaping = a.leap > 0;
  a.cd = recharge(a.cd, spellsFor(a.kit), a.shock, dt);
  a.shock = effectTime(a.shock, dt);
  a.air = Math.max(0, a.air - dt);

  for (const key of [
    "dash",
    "ward",
    "hop",
    "hold",
    "root",
    "reel",
    "leap",
    "jumpCd",
    "escapeCd",
    "recovery",
  ] as const) {
    a[key] = effectTime(a[key], dt);
  }

  if (a.air === 0) {
    a.airStart = 0;
    a.doubleJumped = false;
  }

  if (wasLeaping && a.leap === 0) {
    a.dx = 0;
    a.dz = 0;
  }
};

interface Act {
  move: Point;
  /** The dodge was made, perhaps out of a blow. */
  dodged?: "dodge" | "escape";
  jumped?: boolean;
  /** Slot whose wind-up begins. */
  begun?: number;
  /** Slot that takes hold now. */
  released?: number;
  ended?: Aura;
}

const evade = (a: Fighter, u: Input, tapped: boolean) => {
  if (tapped && a.recovery > 0 && at(a.cd, 1) > 0 && a.escapeCd === 0) {
    a.escapeCd = 7;

    return "escape";
  }

  // A teleport held down would flicker. The other dodges repeat.
  if (u.keys?.[1] === true && at(a.cd, 1) === 0 && (tapped || !teleports(spellsFor(a.kit)[1]))) {
    a.cd[1] = spellsFor(a.kit)[1].cooldown;

    return "dodge";
  }

  return undefined;
};

const begin = (a: Fighter, u: Input) => {
  const spells = spellsFor(a.kit);

  const slot = [...spellSlots, 0].find((k) => {
    const spell = at(spells, k);

    return (
      u.keys?.[k] === true && a.cd[k] === 0 && (k === 0 || inReach(spell, a, u.aim ?? a))
    );
  });

  if (slot === undefined) {
    return undefined;
  }

  const spell: Spell = at(spells, slot);
  a.cd[slot] = spell.cooldown;

  if (slot > 0) {
    const aim = spell.shape === "self" ? undefined : u.aim;
    a.castX = aim?.x ?? a.x;
    a.castZ = aim?.z ?? a.z;
    a.castSlot = slot;
    a.cast = spell.windup;
  }

  if (a.aura === "shroud") {
    a.auraT = 0;
  }

  return slot;
};

/** One fighter's own step, which a guest also runs ahead of the host. */
const act = (a: Fighter, u: Input, dt: number, health: readonly number[]): Act => {
  const move = moveIntent(u);
  wind(a, dt);
  const result: Act = { move };
  const lift = u.jump === true && !a.jumpHeld;
  a.jumpHeld = u.jump === true;
  const tapped = u.keys?.[1] === true && (!a.dashHeld || u.dashTap === true);
  a.dashHeld = u.keys?.[1] === true;

  if (a.aura !== "") {
    a.auraT = effectTime(a.auraT, dt);

    if (a.auraT <= 0) {
      result.ended = a.aura;
      a.aura = "";
      a.auraT = 0;
    }
  }

  if (a.root > 0) {
    return { ...result, move: { x: 0, z: 0 } };
  }

  if (a.dash > 0 || a.leap > 0) {
    return result;
  }

  result.dodged = evade(a, u, tapped);

  if (result.dodged) {
    dodge(a, move, health);

    return result;
  }

  if (a.reel > 0) {
    return { ...result, move: { x: 0, z: 0 } };
  }

  if (a.castSlot >= 0) {
    a.cast = effectTime(a.cast, dt);

    if (a.cast === 0) {
      const slot = a.castSlot;
      const spell: Spell = at(spellsFor(a.kit), slot);
      a.castSlot = -1;
      a.hold = holdFor(spell.kind);
      launch(a, spell);
      a.hold += a.leap;
      result.released = slot;
    }

    return result;
  }

  if (a.hold > 0) {
    return result;
  }

  if (lift && (a.air > 0 ? !a.doubleJumped : a.jumpCd === 0)) {
    a.doubleJumped = a.air > 0;
    a.airStart = jumpHeight(a.air);
    a.air = jumpTime;
    a.jumpCd = 1.25;
    result.jumped = true;
  }

  result.begun = begin(a, u);

  if (result.begun !== undefined && isSpellSlot(result.begun)) {
    face(a, a.castX, a.castZ);
  }

  return result;
};

const pace = (a: Fighter) => {
  let speed = walkSpeed;

  if (a.castSlot >= 0) {
    speed *= 0.42;
  } else if (a.hold > 0) {
    speed *= 0.3;
  }

  if (a.chill > 0) {
    speed *= 0.7;
  }

  if (a.aura === "jade") {
    speed *= 1.4;
  } else if (a.aura === "shroud") {
    speed *= 1.5;
  }

  return speed;
};

const moveBody = (a: Fighter, { x, z }: Point, dt: number, health: readonly number[]) => {
  a.chill = effectTime(a.chill, dt);

  if (a.leap > 0) {
    a.x += a.dx * dt;
    a.z += a.dz * dt;

    return;
  }

  if (a.root > 0) {
    a.dx = 0;
    a.dz = 0;
  } else if (!a.dash) {
    const speed = pace(a);
    a.dx += (x * speed - a.dx) * 0.24;
    a.dz += (z * speed - a.dz) * 0.24;
  }

  const v = a.dash ? 27 : 1;
  moveWithCover(a, (a.dx * v + a.vx) * dt, (a.dz * v + a.vz) * dt, health);
  a.vx *= 0.923;
  a.vz *= 0.923;
};

export const predictMotion = (a: Fighter, input: Input, dt: number, health: readonly number[]) => {
  turn(a, input.aim);
  const { move } = act(a, input, dt, health);
  advanceBurn(a, dt);
  moveBody(a, move, dt, health);
};

const boltSpeeds = new Map([
  ["shard", 30],
  ["spark", 24],
  ["gale", 18],
  ["lance", 34],
]);

const boltBlows = new Map<string, readonly [number, number]>([
  ["spark", [6, 7]],
  ["gale", [10, 23]],
  ["lance", [14, 11]],
  ["salvo", [6, 6]],
  ["shard", [11, 17]],
]);

const fire = (s: Game, i: number, bonus: number) => {
  const a = at(s.p, i);
  const { kind } = spellsFor(a.kit)[0];
  const speed = boltSpeeds.get(kind) ?? 22;
  emit(s, "fire", a, i, { spell: kind, boltId: s.id + 1 });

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

const perform = (s: Game, i: number, u: Input, dt: number) => {
  const a = at(s.p, i);
  const from = { x: a.x, z: a.z };
  const { move, dodged, jumped, begun, released, ended } = act(a, u, dt, s.coverHp);
  const spells = spellsFor(a.kit);

  if (jumped) {
    emit(s, a.doubleJumped ? "doubleJump" : "jump", a, i);
  }

  if (dodged) {
    const [, spell] = spells;

    if (dodged === "escape") {
      emit(s, "escape", from, i);
    }

    if (teleports(spell)) {
      emit(s, "blink", from, i, { spell: spell.kind });
      emit(s, "blinkIn", a, i, { spell: spell.kind });
    } else {
      emit(s, "dash", a, i, { spell: spell.kind });
    }
  }

  if (begun === 0) {
    fire(s, i, bonusFor(a, 0));
  } else if (begun !== undefined) {
    const { kind } = at(spells, begun);
    emit(s, "cast", a, i, { spell: kind, tx: a.castX, tz: a.castZ });
  }

  if (released !== undefined) {
    release(s, i, released, bonusFor(a, released));
  }

  if (ended) {
    endAura(s, i, ended, bonusFor(a, 4));
  }

  const owner = a.burnOwner;
  const damage = Math.min(a.h, advanceBurn(a, dt));

  if (damage > 0 && a.ward === 0 && a.dash === 0) {
    a.h -= damage;
    emit(s, "burn", a, i, { damage, owner });
  }

  return move;
};

const movePlayer = (s: Game, a: Fighter, move: Point, dt: number) => {
  moveBody(a, move, dt, s.coverHp);

  if (len(a.x, a.z) > s.r && !a.dash && !a.ward && a.leap === 0) {
    a.h = Math.max(0, a.h - dt * (s.time <= 0 ? 55 : 14));
  }
};

const ghostly = (a: Fighter) =>
  a.h <= 0 || a.dash > 0 || a.leap > 0 || a.hop > 0 || a.aura === "shroud";

const separate = (s: Game) => {
  for (const [i, a] of s.p.entries()) {
    for (const b of s.p.slice(0, i)) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l = len(dx, dz) || 0.001;

      if (l < 1.6 && !ghostly(a) && !ghostly(b)) {
        const f = (1.6 - l) / 2 / l;
        moveWithCover(a, -dx * f, -dz * f, s.coverHp);
        moveWithCover(b, dx * f, dz * f, s.coverHp);
      }
    }
  }
};

const entryFraction = (q: Shot, a: Point, dx: number, dz: number, radius: number) => {
  const x = q.x - a.x;
  const z = q.z - a.z;
  const gap = x * x + z * z - radius * radius;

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

const mirrorRadius = 1.5;

const passes = (a: Fighter) =>
  a.h <= 0 || a.dash > 0 || a.leap > 0 || a.aura === "shroud" || altitude(a) >= 1.12;

const stopShot = (s: Game, q: Shot, block: number) => {
  const c = at(cover, block);

  if (c.crystal) {
    s.coverHp[block] = at(s.coverHp, block) - 1;
  }

  if (at(s.coverHp, block) > 0) {
    emit(s, "block", q, q.i, { boltId: q.id });
  } else {
    emit(s, "shatter", c, q.i, { boltId: q.id, pushX: q.vx, pushZ: q.vz });
  }
};

const fly = (s: Game, q: Shot, dt: number) => {
  const dx = q.vx * dt;
  const dz = q.vz * dt;
  let first = 1;
  let target = -1;

  for (const [j, a] of s.p.entries()) {
    if (j !== q.i && !passes(a)) {
      const t = entryFraction(q, a, dx, dz, a.aura === "mirror" ? mirrorRadius : boltRadius);

      if (t < first) {
        first = t;
        target = j;
      }
    }
  }

  const end = { x: q.x + dx * first, z: q.z + dz * first };
  const block = obstruction(q, end, s.coverHp, 0.14);

  if (block >= 0) {
    stopShot(s, q, block);

    return false;
  }

  q.x = end.x;
  q.z = end.z;
  q.life -= dt;

  if (target >= 0) {
    const a = at(s.p, target);

    if (a.aura === "mirror") {
      emit(s, "return", q, target, { boltId: q.id });
      q.i = target;
      q.vx = a.fx * 28;
      q.vz = a.fz * 28;
      q.life = 1.65;

      return true;
    }

    const [damage, force] = boltBlows.get(q.kind) ?? [10, 11];
    strike(s, target, {
      owner: q.i,
      spell: q.kind,
      damage: damage + q.bonus,
      force,
      x: q.vx,
      z: q.vz,
      boltId: q.id,
    });

    return false;
  }

  return q.life > 0;
};

/** What finished a fighter: the last blow or flame, or the lava beyond the edge. */
const fell = (s: Game, i: number) => {
  const a = at(s.p, i);
  const last = s.events.findLast((e) => e.i === i && (e.k === "hit" || e.k === "burn"));
  const lava = len(a.x, a.z) > s.r && (!last || s.t - last.t > 0.05);

  Object.assign(a, noEffects, { castSlot: -1, aura: "", auraT: 0, root: 0, leap: 0, dash: 0 });

  if (lava || !last) {
    emit(s, "ko", a, i, { spell: "lava", owner: last && s.t - last.t < 4 ? last.owner : undefined });
  } else {
    const { owner, pushX, pushZ, heavy } = last;
    emit(s, "ko", a, i, { spell: last.spell ?? "burn", owner, pushX, pushZ, heavy });
  }
};

const conclude = (s: Game, alive: boolean[]) => {
  let remaining = 0;
  let winner = -1;

  for (const [i, a] of s.p.entries()) {
    if (a.h > 0) {
      remaining += 1;
      winner = i;
    } else if (alive[i] === true) {
      fell(s, i);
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

const fight = (s: Game, inputs: Input[], dt: number) => {
  s.r = Math.max(0.01, arenaRadius - Math.max(0, closingTime - s.time) * 0.3);
  const alive = s.p.map((a) => a.h > 0);

  for (const [i, a] of s.p.entries()) {
    if (a.h > 0) {
      movePlayer(s, a, perform(s, i, inputs[i] ?? {}, dt), dt);
    }
  }

  separate(s);

  for (const a of s.p) {
    if (a.leap === 0) {
      resolveCover(a, s.coverHp);
    }
  }

  s.shots = s.shots.filter((q) => fly(s, q, dt));
  runZones(s, dt);
  conclude(s, alive);
};

const choose = (s: Game, inputs: Input[]) => {
  for (const [i, a] of s.p.entries()) {
    const n = inputs[i]?.pick;

    if (n !== undefined && upgradeSlots[n] !== undefined) {
      a.pick = n;
    }
  }

  if (s.time < 0 || (s.time < pickDuration - 2.6 && s.p.every((a) => a.pick >= 0))) {
    s.round += 1;
    Object.assign(s, start(s.p.map((a) => ({ kit: a.kit, up: [...a.up, Math.max(0, a.pick)] }))));
  }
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
    choose(s, inputs);

    return;
  }

  for (const [i, fighter] of s.p.entries()) {
    turn(fighter, inputs[i]?.aim);
  }

  if (s.phase === "ready") {
    if (s.time <= 0) {
      s.phase = "fight";
      s.time = roundTime;
    }

    return;
  }

  fight(s, inputs, dt);
};
