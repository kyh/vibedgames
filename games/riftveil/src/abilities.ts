import { altitude, cover, obstruction } from "./arena.ts";
import { emit, heal, strike, untouchable } from "./combat.ts";
import { noEffects } from "./elements.ts";
import { spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { at } from "./state.ts";
import type { Aura, Fighter, Game, Point, Zone } from "./state.ts";

const len = Math.hypot;

/** Half the width of a fighter: a blow that reaches this far past its edge still lands. */
const girth = 0.45;

/** Jumping higher than this clears what runs along the floor. */
const clearance = 0.85;

/** Seconds a zone lasts. A lane cut short by cover takes less, at the same speed. */
const zoneTime = new Map([
  ["bladefall", 1.35],
  ["riftbreak", 0.3],
  ["cinderwave", 0.6],
  ["meteor", 1.2],
  ["quake", 0.55],
  ["glacier", 0.55],
  ["blizzard", 3],
  ["zero", 0.9],
  ["sunlance", 0.35],
  ["daybreak", 3],
  ["zenith", 1],
  ["cyclone", 2],
  ["dragon", 0.28],
  ["ravens", 1.6],
  ["singularity", 1.4],
]);

/** Damage and force of what lands on everyone in its area at once. */
const blows = new Map<string, readonly [damage: number, force: number]>([
  ["crescent", [16, 22]],
  ["riftbreak", [25, 27]],
  ["cinderwave", [17, 26]],
  ["meteor", [29, 34]],
  ["shell", [12, 26]],
  ["quake", [26, 32]],
  ["glacier", [15, 16]],
  ["bloom", [11, 24]],
  ["zero", [20, 4]],
  ["sunlance", [21, 15]],
  ["corona", [18, 27]],
  ["zenith", [25, 28]],
  ["thunderclap", [13, 32]],
  ["cyclone", [7, 28]],
  ["dragon", [23, 26]],
  ["reap", [18, 14]],
  ["singularity", [22, 29]],
]);

const blowOf = (kind: string) => blows.get(kind) ?? ([0, 0] as const);

const auraTime: Record<Exclude<Aura, "">, number> = { jade: 3, mirror: 1.1, shell: 1.6, shroud: 1.3 };

const isAura = (kind: string): kind is keyof typeof auraTime => Object.hasOwn(auraTime, kind);

/** Seconds the caster lingers in the finish of a spell. */
const followThrough = new Map([
  ["quake", 0.4],
  ["riftbreak", 0.3],
  ["singularity", 0.25],
  ["sunlance", 0.34],
  ["dragon", 0.2],
]);

export const holdFor = (kind: string) => followThrough.get(kind) ?? 0.16;

/** What one rank adds to a spell. The rest gain 2 damage a blow. */
const gains = new Map([
  ["salvo", 1],
  ["spark", 1],
  ["lance", 3],
  ["riftbreak", 4],
  ["meteor", 4],
  ["quake", 4],
  ["zenith", 4],
  ["singularity", 3],
  ["bladefall", 1],
  ["blizzard", 1],
  ["ravens", 1],
  ["daybreak", 1],
  ["mirror", 0.25],
  ["shroud", 0.2],
  ["shell", 4],
  ["jade", 5],
]);

export const gainFor = (kind: string) => gains.get(kind) ?? 2;

const benefits = new Map<string, (gain: number) => string>([
  ["salvo", (n) => `+${n} damage per bolt`],
  ["bladefall", (n) => `+${n} damage per sword`],
  ["ravens", (n) => `+${n} damage per raven`],
  ["blizzard", (n) => `+${n} damage per bite`],
  ["daybreak", (n) => `+${n} health and damage per pulse`],
  ["jade", (n) => `+${n} health restored`],
  ["mirror", (n) => `+${n}s guard`],
  ["shroud", (n) => `+${n}s as smoke`],
  ["shell", (n) => `+${n} burst damage`],
]);

export const benefitFor = (kind: string) =>
  (benefits.get(kind) ?? ((n: number) => `+${n} damage`))(gainFor(kind));

/** How far the front of a lane has run, in metres. A beam is there at once. */
export const reach = ({ kind, length, life, duration }: Zone) =>
  kind === "sunlance" ? length : length * Math.min(1, 1 - life / duration);

const bladeTimes = Array.from({ length: 6 }, (_, k) => 0.4 + 0.16 * k);
const ravenTimes = Array.from({ length: 5 }, (_, k) => 0.5 + 0.22 * k);
const halfSeconds = Array.from({ length: 6 }, (_, k) => 0.5 * (k + 1) - 0.01);

/** Where blade `k` of a Bladefall lands. The last and largest takes the middle. */
export const bladeSpot = ({ id, x, z, radius }: Pick<Zone, "id" | "radius" | "x" | "z">, k: number) => {
  const angle = id * 1.7 + k * 2.4;
  const out = k === 5 ? 0 : radius * (0.42 + 0.13 * (k % 3));

  return { x: x + Math.sin(angle) * out, z: z + Math.cos(angle) * out };
};

/** How far a lane runs before something solid stops it. Crystals give way. */
export const laneLength = (from: Point, fx: number, fz: number, range: number, width: number) => {
  let length = range;

  for (const c of cover) {
    if (c.crystal) {
      continue;
    }

    const along = (c.x - from.x) * fx + (c.z - from.z) * fz;
    const across = Math.abs((c.x - from.x) * fz - (c.z - from.z) * fx);
    const wall = c.radius + width;

    if (along > 0 && across < wall) {
      length = Math.min(length, Math.max(0.5, along - Math.sqrt(wall ** 2 - across ** 2)));
    }
  }

  return length;
};

/** Splinters every crystal a great blow reaches. */
const smash = (s: Game, i: number, inside: (c: (typeof cover)[number]) => boolean, from: Point) => {
  for (const [k, c] of cover.entries()) {
    if (c.crystal && at(s.coverHp, k) > 0 && inside(c)) {
      s.coverHp[k] = 0;
      emit(s, "shatter", c, i, { pushX: c.x - from.x, pushZ: c.z - from.z });
    }
  }
};

const near = (p: Point, radius: number) => (c: Point & { radius: number }) =>
  len(c.x - p.x, c.z - p.z) < radius + c.radius * 0.5;

interface Area extends Point {
  /** Seat that strikes. */
  i: number;
  kind: string;
  bonus: number;
  radius: number;
}

/** Strikes everyone standing in a circle away from its middle, or from the caster. */
const blast = (
  s: Game,
  { i, kind, bonus, radius, x, z }: Area,
  [damage, force]: readonly [number, number] = blowOf(kind),
  ceiling = clearance,
) => {
  let taken = 0;

  for (const [j, a] of s.p.entries()) {
    const dx = a.x - x;
    const dz = a.z - z;
    const d = len(dx, dz);

    if (j === i || altitude(a) >= ceiling || d >= radius + girth) {
      continue;
    }

    taken += strike(s, j, {
      owner: i,
      spell: kind,
      damage: damage + bonus,
      force,
      x: d > 0.05 ? dx : -a.fx,
      z: d > 0.05 ? dz : -a.fz,
    });
  }

  return taken;
};

const burst = (s: Game, area: Area) => {
  emit(s, "strike", area, area.i, { spell: area.kind, radius: area.radius });
  const taken = blast(s, area);
  smash(s, area.i, near(area, area.radius), area);

  return taken;
};

/** Everyone in a wedge in front of the caster with nothing solid between them. */
const sweep = (s: Game, i: number, spell: Spell, bonus: number) => {
  const a = at(s.p, i);
  const [damage, force] = blowOf(spell.kind);
  const width = Math.cos(spell.arc);

  for (const [j, b] of s.p.entries()) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = len(dx, dz);
    const facing = d < 1.4 || (dx * a.fx + dz * a.fz) / d > width;

    if (
      j !== i &&
      facing &&
      d < spell.range + girth &&
      altitude(b) < 1.4 &&
      obstruction(a, b, s.coverHp) < 0
    ) {
      strike(s, j, {
        owner: i,
        spell: spell.kind,
        damage: damage + bonus,
        force,
        x: dx + a.fx,
        z: dz + a.fz,
      });
    }
  }
};

const open = (s: Game, i: number, spell: Spell, bonus: number) => {
  const a = at(s.p, i);
  const whole = zoneTime.get(spell.kind) ?? 1;
  const lane = spell.shape === "lane";
  const length = lane ? laneLength(a, a.fx, a.fz, spell.range, spell.radius * 0.6) : 0;
  const duration = lane && spell.kind !== "sunlance" ? (whole * length) / spell.range : whole;
  s.id += 1;

  const zone: Zone = {
    id: s.id,
    i,
    kind: spell.kind,
    x: lane ? a.x : a.castX,
    z: lane ? a.z : a.castZ,
    fx: a.fx,
    fz: a.fz,
    life: duration,
    duration,
    radius: spell.radius,
    length,
    bonus,
    hits: 0,
  };

  s.zones.push(zone);

  return zone;
};

/** A leap to the mark, or a lunge down the lane. Nothing touches the fighter on the way. */
export const launch = (a: Fighter, spell: Spell) => {
  if (spell.kind === "quake") {
    a.leap = zoneTime.get("quake") ?? 0;
    a.dx = (a.castX - a.x) / a.leap;
    a.dz = (a.castZ - a.z) / a.leap;
    a.hop = a.leap;
    a.hopTime = a.leap;
    a.hopApex = 3.1;
  } else if (spell.kind === "dragon") {
    const length = laneLength(a, a.fx, a.fz, spell.range, spell.radius * 0.6);
    a.leap = ((zoneTime.get("dragon") ?? 0) * length) / spell.range;
    a.dx = (a.fx * length) / a.leap;
    a.dz = (a.fz * length) / a.leap;
  } else if (isAura(spell.kind)) {
    a.aura = spell.kind;
    a.auraT = auraTime[spell.kind];
  }
};

/** A spell takes hold. `launch` has already moved or cloaked the caster. */
export const release = (s: Game, i: number, slot: number, bonus: number) => {
  const a = at(s.p, i);
  const spell: Spell = at(spellsFor(a.kit), slot);
  const { kind, radius } = spell;
  emit(s, "release", a, i, { spell: kind, tx: a.castX, tz: a.castZ });

  if (spell.shape === "cone") {
    sweep(s, i, spell, bonus);
  } else if (zoneTime.has(kind)) {
    open(s, i, spell, bonus);
  } else if (isAura(kind)) {
    if (kind === "mirror" || kind === "shroud") {
      a.auraT += bonus;
    } else if (kind === "jade") {
      Object.assign(a, noEffects);
      heal(s, i, 16 + bonus, kind);
    }
  } else {
    const taken = blast(s, { i, kind, bonus, radius, x: a.x, z: a.z });
    smash(s, i, near(a, radius), a);

    if (kind === "reap") {
      heal(s, i, taken * 0.5, kind);
    } else if (kind === "bloom") {
      s.shots = s.shots.filter((q) => {
        const caught = q.i !== i && len(q.x - a.x, q.z - a.z) < radius;

        if (caught) {
          emit(s, "block", q, i, { boltId: q.id });
        }

        return !caught;
      });
    }
  }
};

/** An aura has run out. */
export const endAura = (s: Game, i: number, aura: Aura, bonus: number) => {
  if (aura === "shell") {
    const a = at(s.p, i);
    burst(s, { i, kind: "shell", bonus, radius: 3.8, x: a.x, z: a.z });
  }
};

/** Numbers of the beats that fall between `age` and the step before it. */
const beats = (times: readonly number[], age: number, dt: number) =>
  times.flatMap((time, k) => (time <= age && time > age - dt ? [k] : []));

const runLane = (s: Game, q: Zone) => {
  const [damage, force] = blowOf(q.kind);
  const front = reach(q);

  const inside = (p: Point, margin: number) => {
    const along = (p.x - q.x) * q.fx + (p.z - q.z) * q.fz;
    const across = Math.abs((p.x - q.x) * q.fz - (p.z - q.z) * q.fx);

    return along > -margin && along < front + margin && across < q.radius + margin;
  };

  const ceiling = q.kind === "sunlance" || q.kind === "dragon" ? 1.5 : clearance;

  for (const [j, a] of s.p.entries()) {
    const bit = 1 << j;

    if (j === q.i || (q.hits & bit) !== 0 || altitude(a) >= ceiling || !inside(a, girth)) {
      continue;
    }

    q.hits |= bit;
    const side = (a.x - q.x) * q.fz - (a.z - q.z) * q.fx;
    strike(s, j, {
      owner: q.i,
      spell: q.kind,
      damage: damage + q.bonus,
      force,
      x: q.fx + Math.sign(side) * q.fz * 0.35,
      z: q.fz - Math.sign(side) * q.fx * 0.35,
    });
  }

  smash(s, q.i, (c) => inside(c, c.radius * 0.5), q);
};

const runCyclone = (s: Game, q: Zone, dt: number) => {
  const front = reach(q);
  const eye = { x: q.x + q.fx * front, z: q.z + q.fz * front };
  const age = q.duration - q.life;
  const bites = beats([0.3, 0.7, 1.1, 1.5], age, dt).length > 0;
  const over = q.life <= 0;

  for (const [j, a] of s.p.entries()) {
    const dx = eye.x - a.x;
    const dz = eye.z - a.z;
    const d = len(dx, dz);

    if (j === q.i || d > q.radius + girth || altitude(a) >= 1.5 || untouchable(a)) {
      continue;
    }

    // Keeps pace with the funnel: velocity decays by about 4.8 a second.
    a.vx += (q.fx * 44 + dx * 26) * dt;
    a.vz += (q.fz * 44 + dz * 26) * dt;

    if (bites || over) {
      const [damage, force] = over ? blowOf("cyclone") : ([4, 0] as const);
      strike(s, j, {
        owner: q.i,
        spell: q.kind,
        damage: damage + (over ? q.bonus : 0),
        force,
        x: q.fx,
        z: q.fz,
      });
    }
  }

  smash(s, q.i, near(eye, q.radius * 0.6), q);
};

const runField = (s: Game, q: Zone, dt: number) => {
  const age = q.duration - q.life;

  if (q.kind === "bladefall") {
    for (const k of beats(bladeTimes, age, dt)) {
      const last = k === 5;
      const spot = bladeSpot(q, k);
      const radius = last ? 2.1 : 1.6;
      emit(s, "strike", spot, q.i, { spell: q.kind, radius });
      blast(s, { ...spot, i: q.i, kind: q.kind, bonus: q.bonus, radius }, last ? [10, 24] : [7, 5]);
    }
  } else if (q.kind === "blizzard") {
    if (beats(halfSeconds, age, dt).length > 0) {
      emit(s, "strike", q, q.i, { spell: q.kind, radius: q.radius });
      blast(s, q, [3, 0]);
    }
  } else if (q.kind === "daybreak") {
    if (beats(halfSeconds, age, dt).length > 0) {
      const a = at(s.p, q.i);
      emit(s, "strike", q, q.i, { spell: q.kind, radius: q.radius });
      blast(s, q, [3, 0]);

      if (len(a.x - q.x, a.z - q.z) < q.radius + girth) {
        heal(s, q.i, 4 + q.bonus, q.kind);
      }
    }
  } else if (q.kind === "ravens") {
    for (const k of beats(ravenTimes, age, dt)) {
      const prey = ravenPrey(s, q, k);

      if (prey >= 0) {
        const a = at(s.p, prey);
        const angle = k * 2.3 + q.id;
        strike(s, prey, {
          owner: q.i,
          spell: q.kind,
          damage: 5 + q.bonus,
          force: k === 4 ? 16 : 6,
          x: k === 4 ? a.x - q.x : Math.sin(angle),
          z: k === 4 ? a.z - q.z : Math.cos(angle),
        });
      }
    }
  } else if (q.kind === "singularity") {
    drag(s, q, dt);
  }
};

/** Seat that raven `k` dives at, or -1. The birds share out everyone in the circle. */
export const ravenPrey = (s: Pick<Game, "p">, q: Zone, k: number) => {
  const prey = s.p.flatMap((a, j) =>
    j !== q.i && a.h > 0 && a.aura !== "shroud" && len(a.x - q.x, a.z - q.z) < q.radius + 0.8
      ? [j]
      : [],
  );

  return prey[k % Math.max(1, prey.length)] ?? -1;
};

const drag = (s: Game, q: Zone, dt: number) => {
  const pull = 42 * Math.min(1, (q.duration - q.life) * 3);

  for (const [j, a] of s.p.entries()) {
    const dx = q.x - a.x;
    const dz = q.z - a.z;
    const d = len(dx, dz);

    if (j !== q.i && d < q.radius + 1.5 && d > 0.4 && !untouchable(a)) {
      a.vx += (dx / d) * pull * dt;
      a.vz += (dz / d) * pull * dt;
    }
  }
};

const landing = new Set(["meteor", "quake", "zero", "zenith", "singularity"]);
const running = new Set(["riftbreak", "cinderwave", "glacier", "sunlance", "dragon"]);

const freeze = (s: Game, q: Zone) => {
  for (const [j, a] of s.p.entries()) {
    const caught = j !== q.i && !untouchable(a) && altitude(a) < clearance;

    if (caught && len(a.x - q.x, a.z - q.z) < q.radius + girth && a.aura !== "shell") {
      a.root = 1;
      a.castSlot = -1;
      a.cast = 0;
    }
  }
};

export const runZones = (s: Game, dt: number) => {
  s.zones = s.zones.filter((q) => {
    q.life -= dt;

    if (running.has(q.kind)) {
      runLane(s, q);
    } else if (q.kind === "cyclone") {
      runCyclone(s, q, dt);
    } else {
      runField(s, q, dt);
    }

    if (q.life <= 0 && landing.has(q.kind)) {
      if (q.kind === "zero") {
        freeze(s, q);
      }

      burst(s, q);
    }

    return q.life > 0;
  });
};

/** Seconds until a zone strikes someone who stays where they are, or undefined when it won't. */
export const strikesIn = (q: Zone, a: Point) => {
  const dx = a.x - q.x;
  const dz = a.z - q.z;

  if (q.length > 0) {
    const along = dx * q.fx + dz * q.fz;
    const across = Math.abs(dx * q.fz - dz * q.fx);
    const ahead = along - reach(q);

    return ahead > 0 && along < q.length + girth && across < q.radius + girth
      ? (ahead / q.length) * q.duration
      : undefined;
  }

  if (len(dx, dz) >= q.radius + girth) {
    return undefined;
  }

  return landing.has(q.kind) ? q.life : 0;
};
