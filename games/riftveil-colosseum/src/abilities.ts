import { altitude, cover, obstruction } from "./arena.ts";
import { boltFor, breakOff, emit, heal, strike, untouchable } from "./combat.ts";
import { noEffects } from "./elements.ts";
import { spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { at } from "./state.ts";
import type { Aura, Fighter, Game, Point, Zone } from "./state.ts";

const len = Math.hypot;

const girth = 0.45;
const clearance = 0.85;

const ceilings = new Map([
  ["crescent", 1.4],
  ["thunderclap", 1.4],
  ["sunlance", 1.5],
  ["dragon", 1.5],
  ["cyclone", 1.5],
]);

/** A fighter higher off the floor than this is over the blow. */
export const ceilingOf = (kind: string) => ceilings.get(kind) ?? clearance;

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

type Force = readonly [damage: number, force: number];

const blows = new Map<string, Force>([
  ["crescent", [19, 22]],
  ["riftbreak", [32, 27]],
  ["cinderwave", [22, 26]],
  ["meteor", [35, 34]],
  ["shell", [22, 26]],
  ["quake", [28, 32]],
  ["glacier", [28, 16]],
  ["bloom", [14, 24]],
  ["zero", [34, 4]],
  ["sunlance", [21, 15]],
  ["corona", [19, 27]],
  ["zenith", [35, 28]],
  ["thunderclap", [13, 32]],
  ["cyclone", [20, 28]],
  ["dragon", [21, 26]],
  ["reap", [17, 14]],
  ["singularity", [22, 29]],
]);

const blade: Force = [13, 5];
const lastBlade: Force = [16, 24];
const bite: Force = [4, 0];
const ray: Force = [4, 0];
const swirl: Force = [9, 0];
const peck: Force = [4, 6];
const lastPeck: Force = [5, 12];
const warmth = 3;
const balm = 11;

const blowOf = (kind: string) => blows.get(kind) ?? ([0, 0] as const);

const auraTime: Record<Exclude<Aura, "">, number> = {
  jade: 3,
  mirror: 1.1,
  shell: 1.6,
  shroud: 1.3,
};

const isAura = (kind: string): kind is keyof typeof auraTime => Object.hasOwn(auraTime, kind);

const followThrough = new Map([
  ["quake", 0.4],
  ["riftbreak", 0.3],
  ["singularity", 0.25],
  ["sunlance", 0.34],
  ["dragon", 0.2],
]);

/** Seconds the caster lingers in the finish of a spell. */
export const holdFor = (kind: string) => followThrough.get(kind) ?? 0.16;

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

/** What one rank adds to a spell. */
export const gainFor = (kind: string) => gains.get(kind) ?? 2;

const benefits = new Map<string, readonly (readonly [base: number, unit: string])[]>([
  ["salvo", [[boltFor("salvo").damage, "damage per bolt"]]],
  ["bladefall", [[blade[0], "damage per sword"]]],
  ["ravens", [[peck[0], "damage per raven"]]],
  ["blizzard", [[bite[0], "damage per bite"]]],
  [
    "daybreak",
    [
      [ray[0], "damage"],
      [warmth, "health per pulse"],
    ],
  ],
  ["cyclone", [[blowOf("cyclone")[0], "damage at the end"]]],
  ["jade", [[balm, "health restored"]]],
  ["mirror", [[auraTime.mirror, "s guard"]]],
  ["shroud", [[auraTime.shroud, "s as smoke"]]],
  ["shell", [[blowOf("shell")[0], "burst damage"]]],
]);

const exact = (value: number) => String(Number(value.toFixed(2)));

/** What the next rank changes, from its value at `rank` to the new one: "17 → 19 damage". */
export const benefitFor = (kind: string, rank: number) => {
  const gain = gainFor(kind);
  const damage = blows.get(kind)?.[0] ?? boltFor(kind).damage;

  return (benefits.get(kind) ?? [[damage, "damage"] as const])
    .map(([base, unit]) => {
      const now = base + gain * (rank - 1);

      return `${exact(now)} → ${exact(now + gain)} ${unit}`;
    })
    .join(", ");
};

/** How far the front of a lane has run, in metres. A beam is there at once. */
export const reach = ({ kind, length, life, duration }: Zone) =>
  kind === "sunlance" ? length : length * Math.min(1, 1 - life / duration);

const bladeTimes = Array.from({ length: 6 }, (_, k) => 0.4 + 0.16 * k);
const ravenTimes = Array.from({ length: 5 }, (_, k) => 0.5 + 0.22 * k);
const pulseTimes = Array.from({ length: 6 }, (_, k) => 0.5 * (k + 1) - 0.01);
const swirlTimes = [0.3, 0.7, 1.1, 1.5];

const beatTimes = new Map<string, readonly number[]>([
  ["bladefall", bladeTimes],
  ["ravens", ravenTimes],
  ["blizzard", pulseTimes],
  ["daybreak", pulseTimes],
]);

/** Where blade `k` of a Bladefall lands. The last and largest takes the middle. */
export const bladeSpot = (
  { id, x, z, radius }: Pick<Zone, "id" | "radius" | "x" | "z">,
  k: number,
) => {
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
  i: number;
  kind: string;
  bonus: number;
  radius: number;
}

const blast = (
  s: Game,
  { i, kind, bonus, radius, x, z }: Area,
  [damage, force] = blowOf(kind),
  sheltered = false,
) => {
  let taken = 0;

  for (const [j, a] of s.p.entries()) {
    const dx = a.x - x;
    const dz = a.z - z;
    const d = len(dx, dz);

    if (
      j === i ||
      altitude(a) >= clearance ||
      d >= radius + girth ||
      (sheltered && obstruction({ x, z }, a, s.coverHp) >= 0)
    ) {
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

const burst = (s: Game, area: Area, sheltered = false) => {
  emit(s, "strike", area, area.i, { spell: area.kind, radius: area.radius });
  blast(s, area, blowOf(area.kind), sheltered);
  smash(s, area.i, near(area, area.radius), area);
};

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
      altitude(b) < ceilingOf(spell.kind) &&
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
  const lane = spell.area === "lane";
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
    hits: [],
  };

  s.zones.push(zone);
};

/** A leap, a lunge or a cloak: what a release does to the caster's own body. */
export const launch = (a: Fighter, spell: Spell, bonus: number) => {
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

    if (spell.kind === "jade") {
      Object.assign(a, noEffects);
    } else if (spell.kind !== "shell") {
      a.auraT += bonus;
    }
  }
};

/** A spell takes hold. `launch` has already moved or cloaked the caster. */
export const release = (s: Game, i: number, slot: number, bonus: number) => {
  const a = at(s.p, i);
  const spell: Spell = at(spellsFor(a.kit), slot);
  const { kind, radius } = spell;
  emit(s, "release", a, i, { spell: kind, tx: a.castX, tz: a.castZ });

  if (spell.area === "cone") {
    sweep(s, i, spell, bonus);
  } else if (zoneTime.has(kind)) {
    open(s, i, spell, bonus);
  } else if (isAura(kind)) {
    if (kind === "jade") {
      heal(s, i, balm + bonus, kind);
    }
  } else {
    const taken = blast(s, { i, kind, bonus, radius, x: a.x, z: a.z }, blowOf(kind), true);
    smash(s, i, near(a, radius), a);

    if (kind === "reap") {
      heal(s, i, taken * 0.35, kind);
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
  const { kit, x, z } = at(s.p, i);
  const shell = spellsFor(kit).find(({ kind }) => kind === "shell");

  if (aura === "shell" && shell) {
    burst(s, { i, kind: aura, bonus, radius: shell.radius, x, z }, true);
  }
};

const ageOf = (q: Zone) => q.duration - q.life;

const beats = (times: readonly number[], q: Zone, before: number) =>
  times.flatMap((time, k) => (time > before && time <= ageOf(q) ? [k] : []));

const runLane = (s: Game, q: Zone) => {
  const [damage, force] = blowOf(q.kind);
  const front = reach(q);

  const inside = (p: Point, margin: number) => {
    const along = (p.x - q.x) * q.fx + (p.z - q.z) * q.fz;
    const across = Math.abs((p.x - q.x) * q.fz - (p.z - q.z) * q.fx);

    return along > -margin && along < front + margin && across < q.radius + margin;
  };

  const ceiling = ceilingOf(q.kind);

  for (const [j, a] of s.p.entries()) {
    if (j === q.i || q.hits.includes(j) || altitude(a) >= ceiling || !inside(a, girth)) {
      continue;
    }

    q.hits.push(j);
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

const funnelPull = 44;
const eyePull = 26;

const runCyclone = (s: Game, q: Zone, dt: number, before: number) => {
  const front = reach(q);
  const eye = { x: q.x + q.fx * front, z: q.z + q.fz * front };
  const bites = beats(swirlTimes, q, before).length > 0;
  const over = q.life <= 0;

  for (const [j, a] of s.p.entries()) {
    const dx = eye.x - a.x;
    const dz = eye.z - a.z;
    const d = len(dx, dz);

    if (j === q.i || d > q.radius + girth || altitude(a) >= ceilingOf(q.kind) || untouchable(a)) {
      continue;
    }

    a.vx += (q.fx * funnelPull + dx * eyePull) * dt;
    a.vz += (q.fz * funnelPull + dz * eyePull) * dt;

    if (bites || over) {
      const [damage, force] = over ? blowOf(q.kind) : swirl;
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

const ravenPrey = (s: Game, q: Zone, k: number) => {
  const prey = s.p.flatMap((a, j) =>
    j !== q.i && a.h > 0 && a.aura !== "shroud" && len(a.x - q.x, a.z - q.z) < q.radius + 0.8
      ? [j]
      : [],
  );

  return prey[k % Math.max(1, prey.length)] ?? -1;
};

const runField = (s: Game, q: Zone, dt: number, before: number) => {
  if (q.kind === "bladefall") {
    for (const k of beats(bladeTimes, q, before)) {
      const last = k === 5;
      const spot = bladeSpot(q, k);
      const radius = last ? 2.1 : 1.6;
      emit(s, "strike", spot, q.i, { spell: q.kind, radius });
      blast(s, { ...spot, i: q.i, kind: q.kind, bonus: q.bonus, radius }, last ? lastBlade : blade);
    }
  } else if (q.kind === "blizzard") {
    if (beats(pulseTimes, q, before).length > 0) {
      emit(s, "strike", q, q.i, { spell: q.kind, radius: q.radius });
      blast(s, q, bite);
    }
  } else if (q.kind === "daybreak") {
    if (beats(pulseTimes, q, before).length > 0) {
      const a = at(s.p, q.i);
      emit(s, "strike", q, q.i, { spell: q.kind, radius: q.radius });
      blast(s, q, ray);

      if (len(a.x - q.x, a.z - q.z) < q.radius + girth) {
        heal(s, q.i, warmth + q.bonus, q.kind);
      }
    }
  } else if (q.kind === "ravens") {
    for (const k of beats(ravenTimes, q, before)) {
      const prey = ravenPrey(s, q, k);

      if (prey >= 0) {
        const a = at(s.p, prey);
        const angle = k * 2.3 + q.id;
        const [damage, force] = k === 4 ? lastPeck : peck;
        strike(s, prey, {
          owner: q.i,
          spell: q.kind,
          damage: damage + q.bonus,
          force,
          x: k === 4 ? a.x - q.x : Math.sin(angle),
          z: k === 4 ? a.z - q.z : Math.cos(angle),
        });
      }
    }
  } else if (q.kind === "singularity") {
    drag(s, q, dt);
  }
};

const drag = (s: Game, q: Zone, dt: number) => {
  const pull = 42 * Math.min(1, ageOf(q) * 3);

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
      breakOff(s, j, q.i);
    }
  }
};

export const runZones = (s: Game, dt: number) => {
  s.zones = s.zones.filter((q) => {
    const before = ageOf(q);
    q.life -= dt;

    if (running.has(q.kind)) {
      runLane(s, q);
    } else if (q.kind === "cyclone") {
      runCyclone(s, q, dt, before);
    } else {
      runField(s, q, dt, before);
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

/** Seconds from the release of a spell until it lands `distance` metres away. */
export const landsIn = ({ area, kind, range }: Spell, distance: number) => {
  const whole = zoneTime.get(kind) ?? 0;

  if (area === "lane") {
    return kind === "sunlance" ? 0 : (whole * distance) / range;
  }

  return landing.has(kind) ? whole : (beatTimes.get(kind)?.[0] ?? 0);
};

/** Seconds until a zone next strikes someone who stays where they are, or undefined when it won't. */
export const strikesIn = (q: Zone, a: Point) => {
  const dx = a.x - q.x;
  const dz = a.z - q.z;
  let time: number | undefined;

  if (q.length > 0) {
    const along = dx * q.fx + dz * q.fz;
    const across = Math.abs(dx * q.fz - dz * q.fx);
    const ahead = along - reach(q);

    if (ahead > 0 && along < q.length + girth && across < q.radius + girth) {
      time = (ahead / q.length) * q.duration;
    }
  } else if (len(dx, dz) < q.radius + girth) {
    const next = beatTimes.get(q.kind)?.find((beat) => beat > ageOf(q));
    time = next === undefined ? undefined : next - ageOf(q);

    if (landing.has(q.kind)) {
      time = q.life;
    }
  }

  return time;
};
