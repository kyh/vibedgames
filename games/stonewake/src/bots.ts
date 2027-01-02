import { landsIn, laneLength, strikesIn } from "./abilities.ts";
import { altitude, cover, fallTime, obstruction } from "./arena.ts";
import { boltFor } from "./combat.ts";
import { spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { at } from "./state.ts";
import type { Fighter, Game, Input, Point } from "./state.ts";

const len = Math.hypot;

/** Seat of the nearest foe still standing, or -1. Nobody chases smoke while there is anyone else. */
export const closest = (s: Game, i: number) => {
  const a = at(s.p, i);
  let best = -1;
  let min = Infinity;

  for (const [j, b] of s.p.entries()) {
    if (j === i || b.h <= 0) {
      continue;
    }

    const smoke = b.aura === "shroud" ? 100 : 0;
    const d = len(a.x - b.x, a.z - b.z) + smoke;

    if (d < min) {
      best = j;
      min = d;
    }
  }

  return best;
};

const standing = (s: Game, j: number) => (s.p[j]?.h ?? 0) > 0;

const grudge = (s: Game, i: number) => {
  const hit = s.events.findLast((e) => e.k === "hit" && e.i === i && e.owner !== i);

  return hit && s.t - hit.t < 2.5 ? hit.owner : undefined;
};

const poise = (s: Game, { bot }: Fighter) => (bot ? 1 : ([0, 0.5][s.round - 1] ?? 1));

const choose = (s: Game, i: number) => {
  const a = at(s.p, i);
  const enemy = grudge(s, i);
  let best = -1;
  let least = Infinity;

  for (const [j, b] of s.p.entries()) {
    const hunters = s.p.filter((c, k) => k !== i && c.bot && c.h > 0 && c.foe === j).length;

    if (j === i || b.h <= 0 || hunters >= (b.bot || s.round > 1 ? 2 : 1)) {
      continue;
    }

    const smoke = b.aura === "shroud" && j !== a.foe ? 100 : 0;
    const bias = (j === enemy ? 8 : 0) + (j === a.foe ? 3 : 0);
    const mercy = 4 * (1 - poise(s, b));
    const cost = len(a.x - b.x, a.z - b.z) + smoke + mercy - bias;

    if (cost < least) {
      best = j;
      least = cost;
    }
  }

  a.foe = best;
};

/**
 * Hands out the foes, so that no more than two bots go after the same fighter, and only one after a
 * person in the first round. Each keeps its foe for a while, then turns on whoever hurt it or is
 * nearest.
 */
export const hunt = (s: Game) => {
  for (const [i, a] of s.p.entries()) {
    const beat = Math.floor((s.t + i * 0.23) / 1.8);
    const due = beat !== Math.floor((s.t + i * 0.23 - 1 / 60) / 1.8);

    if (a.bot && a.h > 0 && (due || !standing(s, a.foe))) {
      choose(s, i);
    }
  }
};

const leapOverAttack = (s: Game, a: Fighter, i: number) => {
  if (a.air > 0 ? a.doubleJumped || a.air > fallTime : a.jumpCd > 0) {
    return false;
  }

  const danger = s.zones.some((q) => {
    const time = q.i === i || (q.id + i) % 3 === 0 ? undefined : strikesIn(q, a);

    return time !== undefined && time < 0.26 && time > 0.16;
  });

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

interface Sense {
  distance: number;
  threats: number;
  blocked: boolean;
  screened: boolean;
}

const wants = (spell: Spell, a: Fighter, { distance, threats, blocked, screened }: Sense) => {
  switch (spell.kind) {
    case "mirror": {
      return threats > 0;
    }

    case "shell": {
      return threats > 0 || distance < 4;
    }

    case "jade": {
      return a.h <= 78;
    }

    case "shroud": {
      return threats > (a.h < 50 ? 0 : 1);
    }

    case "daybreak": {
      return a.h <= 78 || distance < 6;
    }

    case "bloom": {
      return threats > 0 || (distance < spell.radius && !screened);
    }

    default: {
      if (spell.area === "self") {
        return distance < spell.radius && !screened;
      }

      const open = spell.area === "cone" ? !screened : !blocked;

      return distance < spell.range - 0.3 && (spell.area === "point" || open);
    }
  }
};

const comfort = (a: Fighter, spell: Spell | undefined) => {
  if (a.h < 35) {
    return 12;
  }

  if (spell?.area === "cone") {
    return spell.range - 1.5;
  }

  return spell?.area === "self" && spell.radius > 0 ? spell.radius - 1.2 : 7;
};

const foresight = 0.5;

const consider = (s: Game, i: number, skill: number) => {
  const beat = (s.t + i * 0.43) / (3.4 - 2.25 * skill);

  return { slot: 2 + ((Math.floor(beat) + i * 3) % 4), ripe: beat % 1 > 0.5 };
};

const look = (s: Game, i: number, target: number) => {
  const a = at(s.p, i);
  const b = at(s.p, target);
  const barrier = obstruction(a, b, s.coverHp, 0.4);

  const sense: Sense = {
    distance: len(b.x - a.x, b.z - a.z) || 1,
    threats:
      s.shots.filter((q) => q.i !== i && len(q.x - a.x, q.z - a.z) < 3.4).length +
      s.zones.filter((q) => q.i !== i && (strikesIn(q, a) ?? 1) < 0.5).length,
    blocked: barrier >= 0 && !at(cover, barrier).crystal,
    screened: barrier >= 0,
  };

  return sense;
};

const waver = (s: Game, i: number, skill: number) => {
  const wide = 2.4 * (1 - skill);

  return { x: wide * Math.sin(s.t * 2.3 + i * 2.1), z: wide * Math.cos(s.t * 1.7 + i * 3.7) };
};

const mark = (
  a: Fighter,
  b: Fighter,
  distance: number,
  spell: Spell | undefined,
  { x: wx, z: wz }: Point,
) => {
  if (spell?.kind === "daybreak" && a.h <= 78) {
    const near = 0.5 / distance;

    return { x: a.x + (b.x - a.x) * near, z: a.z + (b.z - a.z) * near };
  }

  const time = spell
    ? spell.windup + landsIn(spell, distance)
    : distance / boltFor(spellsFor(a.kit)[0].kind).speed;

  const lead = Math.min(foresight, time);
  const x = b.x + lead * b.dx - a.x + wx;
  const z = b.z + lead * b.dz - a.z + wz;
  const range = spell && spell.area !== "self" ? spell.range - 0.1 : Infinity;
  const limit = Math.min(1, range / (len(x, z) || 1));

  return { x: a.x + x * limit, z: a.z + z * limit };
};

const opens = (spell: Spell, a: Fighter, aim: Point) => {
  if (a.castSlot >= 0 || altitude(a) >= 0.1) {
    return false;
  }

  const dx = aim.x - a.x;
  const dz = aim.z - a.z;
  const far = len(dx, dz) || 1;

  return (
    spell.area !== "lane" || laneLength(a, dx / far, dz / far, spell.range, spell.radius * 0.6) >= 3
  );
};

const fend = (s: Game, i: number, target: number) => {
  const a = at(s.p, i);
  const b = at(s.p, target);
  const skill = poise(s, b);
  const sense = look(s, i, target);
  const { distance, threats, blocked } = sense;

  const attack =
    s.phase === "fight" && s.time < 70 + 4 * skill - Math.floor(i / 2) * 0.3 && b.aura !== "shroud";

  const { slot, ripe } = consider(s, i, skill);
  const thought: Spell | undefined = at(a.cd, slot) === 0 ? spellsFor(a.kit)[slot] : undefined;

  const sway = waver(s, i, skill);

  const casts =
    attack &&
    ripe &&
    thought !== undefined &&
    wants(thought, a, sense) &&
    opens(thought, a, mark(a, b, distance, thought, sway));

  const edge = len(a.x, a.z) > s.r - 2;
  const x = (b.x - a.x) / distance;
  const z = (b.z - a.z) / distance;
  const side = Math.sin(s.t * 1.9 + i * 2) > 0.25 ? 1 : -1;
  const pursuit = distance > comfort(a, thought) ? 1 : -0.45;
  const advance = blocked ? 0.35 : pursuit;

  const input: Input = {
    jump: leapOverAttack(s, a, i),
    x: edge ? -a.x : x * advance + z * side,
    z: edge ? -a.z : z * advance - x * side,
    keys: [
      attack && !blocked && distance < 22 && Math.sin(s.t * 2.6 + i * 5) > 0.8 - 0.6 * skill,
      edge || (threats > 0 && Math.sin(s.t * 5 + i) > 0.4),
      ...[2, 3, 4, 5].map((k) => casts && k === slot),
    ],
    aim: mark(a, b, distance, casts ? thought : undefined, sway),
  };

  return input;
};

const played = new WeakSet<Input>();

/** Whether a bot made this input. Anything else comes from a person, whom bots go easier on. */
export const byBot = (input: Input | undefined) => input !== undefined && played.has(input);

/** What a bot presses. It sees only what a player could see. */
export const ai = (s: Game, i = 1) => {
  const { foe } = at(s.p, i);
  const target = standing(s, foe) && foe !== i ? foe : closest(s, i);
  const input = target < 0 || at(s.p, i).h <= 0 ? {} : fend(s, i, target);
  const result: Input = { ...input, pick: (s.round + i) % 5 };
  played.add(result);

  return result;
};
