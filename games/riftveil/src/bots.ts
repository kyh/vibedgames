import { strikesIn } from "./abilities.ts";
import { altitude, cover, obstruction } from "./arena.ts";
import { spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { at } from "./state.ts";
import type { Fighter, Game, Input } from "./state.ts";

const len = Math.hypot;

export const closest = (s: Game, i: number) => {
  const a = at(s.p, i);
  let best = -1;
  let min = Infinity;

  for (const [j, b] of s.p.entries()) {
    if (j === i || b.h <= 0) {
      continue;
    }

    // Nobody chases smoke while there is anyone else to fight.
    const d = len(a.x - b.x, a.z - b.z) + (b.aura === "shroud" ? 100 : 0);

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
  danger: boolean;
  blocked: boolean;
}

const wants = (spell: Spell, a: Fighter, { distance, danger, blocked }: Sense) => {
  switch (spell.kind) {
    case "mirror": {
      return danger;
    }

    case "shell": {
      return danger || distance < 4;
    }

    case "jade": {
      return a.h <= 78;
    }

    case "shroud": {
      return a.h < 55 && (danger || distance < 5);
    }

    case "daybreak": {
      return a.h <= 78 || distance < 6;
    }

    default: {
      if (spell.shape === "self") {
        return distance < spell.radius - 0.4 || (danger && spell.kind === "bloom");
      }

      return distance < spell.range - 0.6 && (spell.shape === "point" || !blocked);
    }
  }
};

/** Seconds from the key press until the spell lands `distance` metres away. */
const travel = (spell: Spell, distance: number) => {
  const late = new Map([
    ["meteor", 0.7],
    ["zenith", 0.55],
    ["zero", 0.5],
    ["bladefall", 0.5],
    ["quake", 0.4],
    ["ravens", 0.4],
  ]).get(spell.kind);

  return spell.windup + (late ?? (spell.shape === "lane" ? distance / 24 : 0));
};

/** Each bot thinks of one spell at a time and takes them in turn, so a fight has a rhythm. */
const consider = (s: Game, i: number) => {
  const beat = (s.t + i * 0.43) / 1.15;

  return beat % 1 < 0.5 ? 2 + ((Math.floor(beat) + i * 3) % 4) : -1;
};

export const ai = (s: Game, i = 1): Input => {
  const target = closest(s, i);
  const pick = (s.round + i) % 5;
  const a = at(s.p, i);

  if (target < 0 || a.h <= 0) {
    return { pick };
  }

  const b = at(s.p, target);
  const x = b.x - a.x;
  const z = b.z - a.z;
  const l = len(x, z) || 1;
  const edge = len(a.x, a.z) > s.r - 2;
  const barrier = obstruction(a, b, s.coverHp, 0.4);
  const side = Math.sin(s.t * 1.9 + i * 2) > 0.25 ? 1 : -1;
  const attack = s.phase === "fight" && s.time < 74 - (i % 4) * 0.3 && b.aura !== "shroud";
  const danger = s.shots.some((q) => q.i !== i && len(q.x - a.x, q.z - a.z) < 3.4);
  const caught = s.zones.some((q) => q.i !== i && (strikesIn(q, a) ?? 1) < 0.5);
  const blocked = barrier >= 0 && !at(cover, barrier).crystal;
  const pursuit = l > 7 ? 1 : -0.45;
  const advance = blocked ? 0.35 : pursuit;

  const slot = attack ? consider(s, i) : -1;
  const spell: Spell | undefined = spellsFor(a.kit)[slot];

  const casts =
    spell !== undefined &&
    a.castSlot < 0 &&
    at(a.cd, slot) === 0 &&
    altitude(a) < 0.1 &&
    wants(spell, a, { distance: l, danger, blocked });

  const lead = casts ? travel(spell, l) : Math.min(0.28, l / 34);
  let aim = { x: b.x + lead * b.dx * 0.8, z: b.z + lead * b.dz * 0.8 };

  if (casts && spell.kind === "daybreak" && a.h <= 78) {
    aim = { x: a.x + (x / l) * 0.5, z: a.z + (z / l) * 0.5 };
  } else if (casts && spell.shape !== "self") {
    const far = len(aim.x - a.x, aim.z - a.z);
    const limit = Math.min(1, (spell.range - 0.1) / far);
    aim = { x: a.x + (aim.x - a.x) * limit, z: a.z + (aim.z - a.z) * limit };
  }

  return {
    jump: leapOverAttack(s, a, i),
    x: edge ? -a.x : (x / l) * advance + (z / l) * side,
    z: edge ? -a.z : (z / l) * advance - (x / l) * side,
    keys: [
      attack && !blocked && l < 22 && Math.sin(s.t * 2.6 + i * 5) > 0.36,
      edge || ((danger || caught) && Math.sin(s.t * 5 + i) > 0.4),
      ...[2, 3, 4, 5].map((k) => casts && k === slot),
    ],
    aim,
    pick,
  };
};
