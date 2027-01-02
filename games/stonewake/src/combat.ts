import { inflict } from "./elements.ts";
import { spellsFor } from "./heroes.ts";
import { at } from "./state.ts";
import type { CombatEvent, Fighter, Game, Point } from "./state.ts";

export const emit = (
  s: Game,
  k: string,
  p: Point,
  i: number,
  details?: Omit<CombatEvent, "id" | "i" | "k" | "t" | "x" | "z">,
) => {
  s.id += 1;
  s.events.push({ id: s.id, k, x: p.x, z: p.z, i, t: s.t, ...details });

  if (s.events.length > 48) {
    s.events.shift();
  }
};

const flare = { damage: 15, force: 11, speed: 22 };

const bolts = new Map([
  ["flare", flare],
  ["salvo", { damage: 6, force: 6, speed: 22 }],
  ["shard", { damage: 14, force: 17, speed: 30 }],
  ["spark", { damage: 8, force: 7, speed: 24 }],
  ["gale", { damage: 15, force: 23, speed: 21 }],
  ["lance", { damage: 16, force: 11, speed: 34 }],
]);

/** What an attack does when it lands, and its speed in metres a second. */
export const boltFor = (kind: string) => bolts.get(kind) ?? flare;

const heavyForce = 26;
const reelTime = 0.9;
const tossTime = 0.5;

/** Breaks off a spell before its release. It is ready again sooner than if it had been cast. */
export const interrupt = (a: Fighter) => {
  if (a.castSlot >= 0) {
    a.cd[a.castSlot] = Math.min(at(a.cd, a.castSlot), 1.5);
    a.castSlot = -1;
    a.cast = 0;
  }
};

/** A foe breaks off a spell, and everyone hears of it. */
export const breakOff = (s: Game, i: number, owner: number) => {
  const a = at(s.p, i);

  if (a.castSlot >= 0) {
    emit(s, "fizzle", a, i, { spell: at(spellsFor(a.kit), a.castSlot).kind, owner });
    interrupt(a);
  }
};

/** Nothing strikes a fighter who is out, dodging, leaping or made of smoke. */
export const untouchable = (a: Fighter) =>
  a.h <= 0 || a.dash > 0 || a.ward > 0 || a.leap > 0 || a.aura === "shroud";

export interface Blow {
  /** Seat that struck. */
  owner: number;
  spell: string;
  damage: number;
  force: number;
  /** Direction of the push, of any length. */
  x: number;
  z: number;
  boltId?: number;
}

const toss = (a: Fighter, power: number) => {
  a.reel = reelTime;
  a.recovery = reelTime;
  a.hop = tossTime;
  a.hopTime = tossTime;
  a.hopApex = Math.min(1.9, 0.5 + power / 42);
  a.hold = 0;
  a.dx = 0;
  a.dz = 0;
};

/** Returns the health taken. */
export const strike = (s: Game, i: number, { owner, spell, damage, force, x, z, boltId }: Blow) => {
  const a = at(s.p, i);

  if (untouchable(a)) {
    return 0;
  }

  const shelled = a.aura === "shell";
  const l = Math.hypot(x, z) || 1;
  const power = force * (1 + (100 - a.h) * 0.012) * (shelled ? 0.25 : 1);
  const taken = Math.min(a.h, damage * (shelled ? 0.15 : 1));
  const heavy = force >= heavyForce && !shelled && a.reel === 0;
  const pushX = (x / l) * power;
  const pushZ = (z / l) * power;
  a.recovery = Math.max(a.recovery, 0.5);
  a.vx += pushX;
  a.vz += pushZ;
  a.h -= taken;

  if (heavy) {
    breakOff(s, i, owner);
    toss(a, power);
  }

  if (!shelled) {
    inflict(a, spell, owner);
  }

  emit(s, "hit", a, i, { spell, damage: taken, owner, pushX, pushZ, heavy, boltId });

  return taken;
};

export const heal = (s: Game, i: number, amount: number, spell: string) => {
  const a = at(s.p, i);
  const gained = Math.min(100 - a.h, amount);

  if (a.h > 0 && gained > 0) {
    a.h += gained;
    emit(s, "heal", a, i, { damage: gained, spell });
  }
};
