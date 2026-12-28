import type { PlayerNetState, Vec } from "../shared/constants.ts";
import { newPilot } from "../state/pilot.ts";
import type { Pilot } from "../state/pilot.ts";
import type { TargetRef } from "../sys/beam.ts";
import { isVeiled } from "../sys/perks.ts";
import type { OreField } from "./ore-fields.ts";
import { RivalHull } from "./rival-hull.ts";
import { natureOf } from "./rival-id.ts";
import type { Nature } from "./rival-id.ts";

/** What a rival is up to. */
export type Goal =
  | { kind: "dig"; field: OreField; node: Vec | null }
  | { kind: "grab"; at: Vec; until: number }
  | { kind: "shop"; at: Vec }
  | { kind: "flee"; to: Vec }
  | { kind: "fight"; foe: TargetRef; until: number }
  | { kind: "stalk"; id: string; until: number }
  | { kind: "roam"; to: Vec };

/** What a rival holds against a ship. */
export interface Grudge {
  harm: number;
  until: number;
}

/** What a rival has in its head: all of it can be thought up again. */
export interface Mind {
  goal: Goal;
  thinkAt: number;
  /** The way to where it is going, and where that is. */
  way: Vec[];
  wayTo: Vec | null;
  wayAt: number;
  /** It has not moved since then, and from there. */
  stuckAt: number;
  stuckFrom: Vec;
  /** Its foe came into view: it takes a moment to answer. */
  reactAt: number;
  metAt: number;
  /** On its way past a foe, not at it. */
  passUntil: number;
  passAngle: number;
  /** How its foe moved last frame, and how its course is bending. */
  seen: { ref: TargetRef; vx: number; vy: number } | null;
  bendX: number;
  bendY: number;
  burstUntil: number;
  /** It digs in bouts, looking about between them. */
  shiftUntil: number;
  workFrom: number;
  /** Slow drift of its aim, so it misses as people do. */
  wobble: number;
  wobbleTo: number;
  wobbleAt: number;
  /** Whether it fancies its chances against a ship, until it thinks again. */
  opinions: Map<string, { keen: boolean; until: number }>;
  /** Who shot it, how much that hurt, and until when it minds. */
  grudges: Map<string, Grudge>;
  /** People it brought down, and until when it leaves them be. */
  spared: Map<string, number>;
  /** It has been in the shop since, and buys then. */
  dockedAt: number;
  buyAt: number;
}

/** A ship the host flies: the same hull, hold and skills a player's has, and a mind. */
export interface Rival {
  readonly id: string;
  readonly nature: Nature;
  readonly pilot: Pilot;
  readonly hull: RivalHull;
  readonly mind: Mind;
  score: number;
  shootIn: number;
  /** The trigger has been down this long (HAILSTORM). */
  heldMs: number;
  /** Fire held back for this long (OVERCHARGE). */
  savedMs: number;
  craterAt: number;
  quakeAt: number;
  knockedAt: number;
  contactAt: number;
  smelted: number;
  windup: number;
}

export const newMind = (now: number) =>
  ({
    bendX: 0,
    bendY: 0,
    burstUntil: 0,
    buyAt: 0,
    dockedAt: 0,
    metAt: 0,
    goal: { kind: "roam", to: { x: 0, y: 0 } },
    grudges: new Map(),
    opinions: new Map(),
    passAngle: 0,
    passUntil: 0,
    reactAt: 0,
    seen: null,
    shiftUntil: 0,
    spared: new Map(),
    stuckAt: now,
    stuckFrom: { x: 0, y: 0 },
    thinkAt: 0,
    way: [],
    wayAt: 0,
    wayTo: null,
    wobble: 0,
    workFrom: 0,
    wobbleAt: 0,
    wobbleTo: 0,
  }) satisfies Mind;

export const newRival = (id: string, now: number) => {
  const pilot = newPilot();

  return {
    contactAt: 0,
    craterAt: 0,
    heldMs: 0,
    hull: new RivalHull(pilot),
    id,
    knockedAt: 0,
    mind: newMind(now),
    nature: natureOf(id),
    pilot,
    quakeAt: 0,
    savedMs: 0,
    score: 0,
    shootIn: 0,
    smelted: 0,
    windup: 0,
  } satisfies Rival;
};

/** A rival as every other client's ships look on the wire. */
export const rivalState = (r: Rival, round: number, t: number, now: number) => {
  const { hull, pilot } = r;

  return {
    alive: pilot.alive,
    angle: pilot.shipAngle,
    hold: pilot.hold,
    invuln: now < pilot.invulnUntil,
    magnet: false,
    nitro: pilot.boosts.has("nitro"),
    noise: pilot.noise.level,
    overHp: 0,
    present: true,
    round,
    roundScore: Math.round(r.score),
    shieldHp: Math.max(0, Math.round(hull.hp)),
    shieldMod: hull.netMod(now),
    skills: pilot.skills,
    streak: 0,
    t,
    tesla: false,
    twin: pilot.skills.has("drone"),
    veiled: isVeiled(pilot, now),
    vx: pilot.shipVX,
    vy: pilot.shipVY,
    weaponName: pilot.weapon.name,
    windup: r.windup,
    x: pilot.shipX,
    y: pilot.shipY,
  } satisfies PlayerNetState;
};
