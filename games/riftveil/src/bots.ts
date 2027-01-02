import { landsIn, strikesIn } from "./abilities.ts";
import { altitude, cover, obstruction } from "./arena.ts";
import { boltFor } from "./combat.ts";
import { spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { at } from "./state.ts";
import type { Fighter, Game, Input } from "./state.ts";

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

const leapOverAttack = (s: Game, a: Fighter, i: number) => {
  if (a.air > 0 ? a.doubleJumped || a.air > 0.32 : a.jumpCd > 0) {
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
      if (spell.shape === "self") {
        return distance < spell.radius && !screened;
      }

      const open = spell.shape === "cone" ? !screened : !blocked;

      return distance < spell.range - 0.3 && (spell.shape === "point" || open);
    }
  }
};

const comfort = (a: Fighter, spell: Spell | undefined) => {
  if (a.h < 35) {
    return 12;
  }

  if (spell?.shape === "cone") {
    return spell.range - 1.5;
  }

  return spell?.shape === "self" && spell.radius > 0 ? spell.radius - 1.2 : 7;
};

const foresight = 0.5;

const consider = (s: Game, i: number) => {
  const beat = (s.t + i * 0.43) / 1.15;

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

const mark = (a: Fighter, b: Fighter, distance: number, spell: Spell | undefined) => {
  if (spell?.kind === "daybreak" && a.h <= 78) {
    const near = 0.5 / distance;

    return { x: a.x + (b.x - a.x) * near, z: a.z + (b.z - a.z) * near };
  }

  const time = spell
    ? spell.windup + landsIn(spell, distance)
    : distance / boltFor(spellsFor(a.kit)[0].kind).speed;

  const lead = Math.min(foresight, time);
  const x = b.x + lead * b.dx - a.x;
  const z = b.z + lead * b.dz - a.z;
  const range = spell && spell.shape !== "self" ? spell.range - 0.1 : Infinity;
  const limit = Math.min(1, range / (len(x, z) || 1));

  return { x: a.x + x * limit, z: a.z + z * limit };
};

const fend = (s: Game, i: number, target: number) => {
  const a = at(s.p, i);
  const b = at(s.p, target);
  const sense = look(s, i, target);
  const { distance, threats, blocked } = sense;
  const attack = s.phase === "fight" && s.time < 74 - (i % 4) * 0.3 && b.aura !== "shroud";
  const { slot, ripe } = consider(s, i);
  const thought: Spell | undefined = at(a.cd, slot) === 0 ? spellsFor(a.kit)[slot] : undefined;

  const casts =
    attack &&
    ripe &&
    thought !== undefined &&
    a.castSlot < 0 &&
    altitude(a) < 0.1 &&
    wants(thought, a, sense);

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
      attack && !blocked && distance < 22 && Math.sin(s.t * 2.6 + i * 5) > 0.2,
      edge || (threats > 0 && Math.sin(s.t * 5 + i) > 0.4),
      ...[2, 3, 4, 5].map((k) => casts && k === slot),
    ],
    aim: mark(a, b, distance, casts ? thought : undefined),
  };

  return input;
};

/** What a bot presses. It sees only what a player could see. */
export const ai = (s: Game, i = 1) => {
  const target = closest(s, i);
  const input = target < 0 || at(s.p, i).h <= 0 ? {} : fend(s, i, target);

  return { ...input, pick: (s.round + i) % 5 };
};
