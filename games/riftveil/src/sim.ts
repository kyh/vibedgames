import { benefitFor, endAura, gainFor, holdFor, launch, release, runZones } from "./abilities.ts";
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
import { byBot, closest, hunt } from "./bots.ts";
import { boltFor, emit, interrupt, strike, untouchable } from "./combat.ts";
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

const post = (i: number, n: number) => {
  const angle = (2 * Math.PI * i) / n;
  const radius = n === 2 ? 7.5 : 12.5;

  return { x: radius * Math.sin(angle), z: radius * Math.cos(angle) };
};

const start = (roster: Pick<Fighter, "kit" | "up">[]) => {
  const n = roster.length;

  const round: Round = {
    phase: "ready",
    time: 2.5,
    r: arenaRadius,
    coverHp: cover.map((c) => (c.crystal ? 3 : 1)),
    shots: [],
    zones: [],
    p: roster.map(({ kit, up }, i) => {
      const { x, z } = post(i, n);
      const partner = i % 2 === 0 ? i + 1 : i - 1;
      const foe = partner < n ? partner : -1;
      const ahead = foe < 0 ? { x: 0, z: 0 } : post(foe, n);
      const gap = len(ahead.x - x, ahead.z - z) || 1;

      return {
        x,
        z,
        target: -1,
        foe,
        bot: false,
        h: 100,
        vx: 0,
        vz: 0,
        dx: 0,
        dz: 0,
        fx: (ahead.x - x) / gap,
        fz: (ahead.z - z) / gap,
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
        jumpWish: 0,
        dashWish: 0,
        fireWish: 0,
        fireHeld: false,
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

  return round;
};

/** A new match. Seats without a kit play the heroes in turn. */
export const fresh = (n = 8, kits: readonly number[] = []) => {
  const game: Game = {
    t: 0,
    round: 1,
    score: Array.from({ length: n }, () => 0),
    id: 0,
    events: [],
    ...start(Array.from({ length: n }, (_, i) => ({ kit: kits[i] ?? i % 6, up: [] }))),
  };

  return game;
};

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
  const [, { kind }] = spellsFor(a.kit);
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

const slack = 0.05;

/** Whether the point a player aims at is within a spell's reach. */
export const inReach = (spell: Spell, a: Point, aim: Point) =>
  spell.area === "self" || len(aim.x - a.x, aim.z - a.z) <= spell.range + slack;

const leniency = 1.2;

const settleAim = (spell: Spell, a: Point, aim: Point) => {
  const distance = len(aim.x - a.x, aim.z - a.z);

  if (spell.area === "self") {
    return { x: a.x, z: a.z };
  }

  if (!(distance <= spell.range + leniency)) {
    return null;
  }

  const k = Math.min(1, spell.range / (distance || 1));

  return { x: a.x + (aim.x - a.x) * k, z: a.z + (aim.z - a.z) * k };
};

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
    "jumpWish",
    "dashWish",
    "fireWish",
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
  dodged: "" | "dodge" | "escape";
  jumped: boolean;
  begun: number;
  released: number;
  ended: Aura;
}

const evade = (a: Fighter, u: Input, tapped: boolean) => {
  const [, spell] = spellsFor(a.kit);

  if (tapped && a.recovery > 0 && at(a.cd, 1) > 0 && a.escapeCd === 0) {
    a.escapeCd = 7;
    a.dashWish = 0;

    return "escape";
  }

  const wanted = a.dashWish > 0 || (u.keys?.[1] === true && !teleports(spell));

  if (wanted && at(a.cd, 1) === 0) {
    a.cd[1] = spell.cooldown;
    a.dashWish = 0;

    return "dodge";
  }

  return "";
};

const landingTime = 0.05;

const jump = (a: Fighter) => {
  if (a.air > 0 ? a.doubleJumped : a.jumpCd > 0) {
    return false;
  }

  a.doubleJumped = a.air > 0;
  a.airStart = jumpHeight(a.air);
  a.air = jumpTime;
  a.jumpCd = jumpTime + landingTime;
  a.jumpWish = 0;

  return true;
};

const begin = (a: Fighter, u: Input) => {
  const spells = spellsFor(a.kit);

  const aimFor = (slot: number) => settleAim(at(spells, slot), a, u.aim ?? a);
  const free = (slot: number) => a.cd[slot] === 0;

  const spellSlot = spellSlots.find(
    (slot) => u.keys?.[slot] === true && free(slot) && aimFor(slot) !== null,
  );

  const fires = free(0) && (u.keys?.[0] === true || a.fireWish > 0);
  const slot = spellSlot ?? (fires ? 0 : -1);

  if (slot < 0) {
    return slot;
  }

  const spell: Spell = at(spells, slot);
  const aim = aimFor(slot);
  a.cd[slot] = spell.cooldown;

  if (spellSlot === undefined) {
    a.fireWish = 0;
  } else if (aim) {
    a.castX = aim.x;
    a.castZ = aim.z;
    a.castSlot = slot;
    a.cast = spell.windup;
    face(a, a.castX, a.castZ);
  }

  if (a.aura === "shroud") {
    a.auraT = 0;
  }

  return slot;
};

const windUp = (a: Fighter, dt: number) => {
  const slot = a.castSlot;
  const spell: Spell = at(spellsFor(a.kit), slot);
  a.cast = effectTime(a.cast, dt);

  if (spell.area !== "self" && len(a.castX - a.x, a.castZ - a.z) > 1) {
    face(a, a.castX, a.castZ);
  }

  if (a.cast > 0) {
    return -1;
  }

  a.castSlot = -1;
  launch(a, spell, bonusFor(a, slot));
  a.hold = holdFor(spell.kind) + a.leap;

  return slot;
};

const fade = (a: Fighter, dt: number) => {
  if (!spellsFor(a.kit).some(({ kind }) => kind === a.aura)) {
    a.aura = "";
    a.auraT = 0;
  }

  const { aura } = a;
  a.auraT = effectTime(a.auraT, dt);

  if (aura === "" || a.auraT > 0) {
    return "";
  }

  a.aura = "";
  a.auraT = 0;

  return aura;
};

const still = { x: 0, z: 0 };

const patience = 0.2;

const listen = (a: Fighter, u: Input) => {
  const fire = u.keys?.[0] === true;
  const dash = u.keys?.[1] === true;
  const jumps = u.jump === true;
  const tapped = dash && (!a.dashHeld || u.dashTap === true);

  if (fire && !a.fireHeld) {
    a.fireWish = patience;
  }

  if (tapped) {
    a.dashWish = patience;
  }

  if (jumps && !a.jumpHeld) {
    a.jumpWish = patience;
  }

  a.fireHeld = fire;
  a.dashHeld = dash;
  a.jumpHeld = jumps;

  return tapped;
};

const act = (a: Fighter, u: Input, dt: number, health: readonly number[]) => {
  const move = moveIntent(u);
  wind(a, dt);
  const tapped = listen(a, u);

  const result: Act = {
    move,
    dodged: "",
    jumped: false,
    begun: -1,
    released: -1,
    ended: fade(a, dt),
  };

  if (a.root > 0) {
    return { ...result, move: still };
  }

  if (a.dash > 0 || a.leap > 0) {
    return result;
  }

  result.dodged = evade(a, u, tapped);

  if (result.dodged !== "") {
    dodge(a, move, health);
  } else if (a.reel > 0) {
    result.move = still;
  } else if (a.castSlot >= 0) {
    result.released = windUp(a, dt);
  } else if (a.hold === 0) {
    result.jumped = a.jumpWish > 0 && jump(a);
    result.begun = begin(a, u);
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

/** One fighter's own step, without the blows: a guest runs it ahead of the host. */
export const predictMotion = (a: Fighter, input: Input, dt: number, health: readonly number[]) => {
  turn(a, input.aim);
  const { move } = act(a, input, dt, health);
  advanceBurn(a, dt);
  moveBody(a, move, dt, health);
};

const fire = (s: Game, i: number, bonus: number) => {
  const a = at(s.p, i);
  const [{ kind }] = spellsFor(a.kit);
  const { speed } = boltFor(kind);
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

const announce = (s: Game, i: number, from: Point, { dodged, jumped, begun }: Act) => {
  const a = at(s.p, i);
  const spells = spellsFor(a.kit);

  if (jumped) {
    emit(s, a.doubleJumped ? "doubleJump" : "jump", a, i);
  }

  if (dodged === "escape") {
    emit(s, "escape", from, i);
  }

  if (dodged !== "") {
    const [, spell] = spells;

    if (teleports(spell)) {
      emit(s, "blink", from, i, { spell: spell.kind });
      emit(s, "blinkIn", a, i, { spell: spell.kind });
    } else {
      emit(s, "dash", a, i, { spell: spell.kind });
    }
  }

  if (isSpellSlot(begun)) {
    emit(s, "cast", a, i, { spell: at(spells, begun).kind, tx: a.castX, tz: a.castZ });
  } else if (begun === 0) {
    fire(s, i, bonusFor(a, 0));
  }
};

const perform = (s: Game, i: number, { released, ended }: Act) => {
  const a = at(s.p, i);

  if (released >= 0) {
    release(s, i, released, bonusFor(a, released));
  }

  if (ended !== "") {
    endAura(s, i, ended, bonusFor(a, 4));
  }
};

const smoulder = (s: Game, i: number, dt: number) => {
  const a = at(s.p, i);
  const owner = a.burnOwner;
  const damage = Math.min(a.h, advanceBurn(a, dt));

  if (damage > 0 && !untouchable(a)) {
    a.h -= damage;
    emit(s, "burn", a, i, { damage, owner });
  }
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
      const dx = b.x - a.x || 0.001;
      const dz = b.z - a.z;
      const l = len(dx, dz);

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

const passes = (a: Fighter) => untouchable(a) || altitude(a) >= 1.12;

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

    const { damage, force } = boltFor(q.kind);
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

const fell = (s: Game, i: number) => {
  const a = at(s.p, i);
  const last = s.events.findLast((e) => e.i === i && (e.k === "hit" || e.k === "burn"));
  const lava = len(a.x, a.z) > s.r && (!last || s.t - last.t > 0.05);

  Object.assign(a, noEffects, { castSlot: -1, aura: "", auraT: 0, root: 0, leap: 0, dash: 0 });

  if (lava || !last) {
    const pushed = last !== undefined && s.t - last.t < 4;
    emit(s, "ko", a, i, { spell: "lava", owner: pushed ? last.owner : undefined });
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
  hunt(s);

  const acts = s.p.map((a, i) => {
    if (a.h <= 0) {
      return null;
    }

    const from = { x: a.x, z: a.z };
    const done = act(a, inputs[i] ?? {}, dt, s.coverHp);
    announce(s, i, from, done);

    return done;
  });

  for (const [i, done] of acts.entries()) {
    if (done) {
      perform(s, i, done);
    }
  }

  for (const [i, a] of s.p.entries()) {
    const done = acts[i];

    if (done && a.h > 0) {
      smoulder(s, i, dt);
      movePlayer(s, a, done.move, dt);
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

const settle = (s: Game, dt: number) => {
  for (const a of s.p) {
    if (a.h > 0) {
      interrupt(a);
      predictMotion(a, {}, dt, s.coverHp);
    }
  }

  s.shots = s.shots.filter((q) => {
    const end = { x: q.x + q.vx * dt, z: q.z + q.vz * dt };
    const blocked = obstruction(q, end, s.coverHp, 0.14) >= 0;
    Object.assign(q, end, { life: q.life - dt });

    return !blocked && q.life > 0;
  });

  s.zones = s.zones.filter((q) => {
    q.life -= dt;

    return q.life > 0;
  });
};

/** Moves the match on by one tick. Once a round is won, what is still in the air comes to rest. */
export const step = (s: Game, inputs: Input[], dt = 1 / 60) => {
  if (s.phase !== "fight" && s.phase !== "ready") {
    settle(s, dt);
  }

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
    fighter.bot = byBot(inputs[i]);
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
