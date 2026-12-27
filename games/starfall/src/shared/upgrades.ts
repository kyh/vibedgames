import { SHIELD_MAX } from "./constants.ts";
import { HOLD_KIND_MAX, ORE_CORE, ORE_IRON, ORE_LUMEN } from "./ore.ts";
import type { Hold } from "./ore.ts";
import { ORE_SCOOP_R } from "./terrain.ts";

/** The three ways to build a ship, in the order the shop lists them. */
export const PATHS = ["gunner", "miner", "raider"] as const;

export type Path = (typeof PATHS)[number];

interface SkillSpec {
  name: string;
  /** What it does in a few words, on the tree itself. */
  brief: string;
  /** What it does, as the shop says it. */
  does: string;
}

/** Every skill. The order is the wire's (packSkills). */
export const SKILLS = {
  twin: {
    brief: "Two shots at once",
    does: "Fire two shots at once. Every GUNNER skill also makes the guns you pick up hit harder.",
    name: "TWIN GUNS",
  },
  front: {
    brief: "Halves hits ahead",
    does: "Block half of whatever hits you from ahead.",
    name: "FRONT PLATE",
  },
  pierce: {
    brief: "Shots go through",
    does: "Punch your gun's shots through every target in line.",
    name: "PIERCER",
  },
  charge: {
    brief: "Wait, then hit 4x",
    does: "Hold your fire for 1 second and your gun's next volley hits up to 4x as hard, rock included.",
    name: "OVERCHARGE",
  },
  long: {
    brief: "Hits harder afar",
    does: "Hit far targets 1.6x as hard, with much faster shots.",
    name: "LONGSHOT",
  },
  seek: {
    brief: "Shots chase",
    does: "Every shot steers itself into your target.",
    name: "LOCK-ON",
  },
  warhead: {
    brief: "4x shots explode",
    does: "OVERCHARGE volleys explode where they land, and take 0.7 seconds, not 1.",
    name: "WARHEAD",
  },
  tail: {
    brief: "Fires backward too",
    does: "Fire backward with every shot too. Nobody chases you for free.",
    name: "TAIL GUNS",
  },
  bounce: {
    brief: "Shots bounce on",
    does: "Bounce your gun's shots off rock and into the next target.",
    name: "RICOCHET",
  },
  drone: {
    brief: "Fights beside you",
    does: "Launch a drone that fires and digs beside you.",
    name: "DRONE",
  },
  shrapnel: {
    brief: "3 guns, kills burst",
    does: "Burst what you destroy into more shots, and those can chain. Adds a third gun.",
    name: "SHRAPNEL",
  },
  hail: {
    brief: "Fires ever faster",
    does: "Keep firing and any gun speeds up, to 1.7x in 2 seconds.",
    name: "HAILSTORM",
  },
  tractor: {
    brief: "Pulls ore, digs 2x",
    does: "Pull ore in from afar, and dig twice as fast.",
    name: "TRACTOR",
  },
  mend: {
    brief: "Ore mends shield",
    does: "Mend your shield with every piece of ore you scoop.",
    name: "PATCHWORK",
  },
  bore: { brief: "Drills through rock", does: "Drill your shots on through rock.", name: "BORER" },
  refine: {
    brief: "Iron turns to lumen",
    does: "Turn every third piece of iron you dig into lumen, without leaving the safe middle.",
    name: "REFINERY",
  },
  wide: {
    brief: "Huge cuts",
    does: "Cut wider and deeper: about half as much rock again with every shot.",
    name: "WIDE BIT",
  },
  lode: {
    brief: "Digs up 2x ore",
    does: "Get two pieces for every piece of ore you dig.",
    name: "MOTHERLODE",
  },
  crater: {
    brief: "Lobs big charges",
    does: "Lob a charge every 3 seconds you fire. It craters rock and ships alike.",
    name: "DEMOLITION",
  },
  ram: {
    brief: "Ramming hurts them",
    does: "Ram anything at speed. They take the damage, you take a scratch.",
    name: "RAM",
  },
  plating: {
    brief: "Shield 140",
    does: "Soak up more: shield 140, back up sooner.",
    name: "HEAVY SHIELD",
  },
  breach: {
    brief: "Fly through rock",
    does: "Smash straight through rock as you fly.",
    name: "BREACH",
  },
  quake: {
    brief: "Shield 200, blasts",
    does: "Shield 200. Set off a blast with every ram.",
    name: "SHOCKWAVE",
  },
  reflect: {
    brief: "Throws shots back",
    does: "Shield 200. Throw shots back where they came from.",
    name: "REFLECTOR",
  },
  burner: {
    brief: "Fly 25% faster",
    does: "Outrun them all: fly 25% faster.",
    name: "AFTERBURNER",
  },
  stash: {
    brief: "Keep half on death",
    does: "Stash half your ore where death can't spill it.",
    name: "SMUGGLER",
  },
  cloak: {
    brief: "Vanish when quiet",
    does: "Vanish 2 seconds after your last shot or hit.",
    name: "CLOAK",
  },
  slip: {
    brief: "Dodge a big hit",
    does: "Slip through a heavy hit unharmed, every 8 seconds.",
    name: "PHASE",
  },
  ambush: {
    brief: "First shot hits 3x",
    does: "Open fire while cloaked, and your own gun's first shot hits 3x as hard.",
    name: "AMBUSH",
  },
  phantom: {
    brief: "Kills hide you",
    does: "Vanish again with every kill, ready to ambush the next one.",
    name: "PHANTOM",
  },
  gasp: {
    brief: "Hurt? Vanish, bolt",
    does: "Low on shield, vanish and bolt for 3 seconds. Firing shows you. Ready every 20 seconds.",
    name: "LAST GASP",
  },
  hunt: {
    brief: "Arrows to the rich",
    does: "Track loaded rivals, and core in the rock, with arrows.",
    name: "HUNTER",
  },
  steal: {
    brief: "Hits knock ore out",
    does: "Knock ore out of rivals you hit, and iron out of enemies you kill.",
    name: "PLUNDER",
  },
  drain: {
    brief: "Kills fill shield",
    does: "Drain every kill: 18 shield back, 40 from a pilot.",
    name: "LEECH",
  },
  frenzy: {
    brief: "Kills speed you up",
    does: "Go wild on a kill: fire and fly faster for 5 seconds.",
    name: "FRENZY",
  },
  sweep: {
    brief: "Kills pull ore in",
    does: "Pull in all the ore around you for 4 seconds after a kill.",
    name: "CLEAN SWEEP",
  },
} satisfies Record<string, SkillSpec>;

export type Skill = keyof typeof SKILLS;

/** Skills a ship owns this round. */
export type Skills = ReadonlySet<Skill>;

export const isSkill = (key: string): key is Skill => key in SKILLS;

export const SKILL_IDS = Object.keys(SKILLS).filter(isSkill);

interface Limb {
  name: string;
  /** How it plays, in a few words. */
  pitch: string;
  /** From the fork to the crown. */
  skills: readonly [Skill, Skill, Skill];
  /** How it ends: a ship gets one of the two. */
  crown: readonly [Skill, Skill];
}

interface Tree {
  name: string;
  tint: number;
  /** Who it is for, in one line. */
  about: string;
  trunk: readonly [Skill, Skill];
  limbs: readonly [Limb, Limb];
}

/** One tree per path: a trunk, a fork into two limbs, and a last choice at the
 *  end of each. */
export const TREES = {
  gunner: {
    about: "Win fights with your own gun",
    limbs: [
      {
        crown: ["seek", "warhead"],
        name: "MARKSMAN",
        pitch: "Few shots, all big",
        skills: ["pierce", "charge", "long"],
      },
      {
        crown: ["shrapnel", "hail"],
        name: "STORM",
        pitch: "Shots everywhere",
        skills: ["tail", "bounce", "drone"],
      },
    ],
    name: "GUNNER",
    tint: 0xff_d0_8a,
    trunk: ["twin", "front"],
  },
  miner: {
    about: "Strip the rock, get rich",
    limbs: [
      {
        crown: ["lode", "crater"],
        name: "EXCAVATOR",
        pitch: "Dig deep, get rich",
        skills: ["bore", "refine", "wide"],
      },
      {
        crown: ["quake", "reflect"],
        name: "JUGGERNAUT",
        pitch: "Crash through it all",
        skills: ["ram", "plating", "breach"],
      },
    ],
    name: "MINER",
    tint: 0x7f_e3_ff,
    trunk: ["tractor", "mend"],
  },
  raider: {
    about: "Live off their digging",
    limbs: [
      {
        crown: ["phantom", "gasp"],
        name: "GHOST",
        pitch: "Strike unseen",
        skills: ["cloak", "slip", "ambush"],
      },
      {
        crown: ["frenzy", "sweep"],
        name: "PIRATE",
        pitch: "Rob the rich",
        skills: ["hunt", "steal", "drain"],
      },
    ],
    name: "RAIDER",
    tint: 0xd8_a6_ff,
    trunk: ["burner", "stash"],
  },
} satisfies Record<Path, Tree>;

/** What JUGGERNAUT adds to a miner's hull is drawn in, and its blasts. */
export const PLATE_TINT = 0x8f_b4_ff;

/** Ways through a tree: a limb, then one of its two ends. */
export const ROUTES = [0, 1, 2, 3] as const;

export type Route = (typeof ROUTES)[number];

/** Every skill on one way through a tree, root first. */
export const routeOf = (path: Path, route: Route) => {
  const { limbs, trunk } = TREES[path];
  const limb = limbs[route < 2 ? 0 : 1];

  return [...trunk, ...limb.skills, limb.crown[route % 2 === 0 ? 0 : 1]] as const;
};

/** Steps from the root to the end of a limb. */
export const TIER_MAX = 6;

const TRUNK = 2;

/** Where a skill sits. */
export interface Place {
  path: Path;
  /** 1 (the root) to TIER_MAX (the end of a limb). */
  tier: number;
  /** The way through the tree it is on; the first of them where several share it. */
  route: Route;
  /** Everything to buy before it, root first. */
  line: readonly Skill[];
}

const PLACES: ReadonlyMap<Skill, Place> = new Map(
  PATHS.flatMap((path) =>
    ROUTES.toReversed().flatMap((route) =>
      routeOf(path, route).map(
        (skill, i, all) => [skill, { line: all.slice(0, i), path, route, tier: i + 1 }] as const,
      ),
    ),
  ),
);

export const placeOf = (skill: Skill) => {
  const place = PLACES.get(skill);

  if (!place) {
    throw new Error("skill is on no tree", { cause: skill });
  }

  return place;
};

/** The skill to buy right before this one; null at a root. */
export const needsOf = (skill: Skill) => placeOf(skill).line.at(-1) ?? null;

/** The limb a skill is on; null on a trunk. */
export const limbOf = (skill: Skill) => {
  const { path, route, tier } = placeOf(skill);

  return tier > TRUNK ? TREES[path].limbs[route < 2 ? 0 : 1] : null;
};

type Cost = readonly (readonly [kind: number, count: number])[];

const COSTS: readonly Cost[] = [
  [[ORE_IRON, 25]],
  [[ORE_IRON, 35]],
  [
    [ORE_IRON, 40],
    [ORE_LUMEN, 10],
  ],
  [
    [ORE_IRON, 40],
    [ORE_LUMEN, 25],
  ],
  [
    [ORE_LUMEN, 45],
    [ORE_CORE, 10],
  ],
  [
    [ORE_LUMEN, 55],
    [ORE_CORE, 30],
  ],
];

const FREE: Cost = [];

export const costOf = (skill: Skill) => COSTS[placeOf(skill).tier - 1] ?? FREE;

/** The first skill any ship can buy costs this much iron. */
export const FIRST_COST = COSTS[0]?.[0]?.[1] ?? 0;

/** The tree this ship grows this round, or null before its first skill. */
export const treeOf = (skills: Skills) => {
  const [first] = skills;

  return first ? placeOf(first).path : null;
};

/** How far up its tree the ship is, 0 to TIER_MAX. */
export const depthOf = (skills: Skills) => {
  let depth = 0;

  for (const skill of skills) {
    depth = Math.max(depth, placeOf(skill).tier);
  }

  return depth;
};

/** The limb this ship took at the fork, or null. */
export const limbTaken = (skills: Skills) => {
  for (const skill of skills) {
    const limb = limbOf(skill);

    if (limb) {
      return limb;
    }
  }

  return null;
};

/** The first `depth` skills on one way through a tree. */
export const downTree = (path: Path, depth: number, route: Route = 0) =>
  new Set<Skill>(routeOf(path, route).slice(0, depth));

export const canPay = (hold: Hold, cost: Cost) =>
  cost.every(([kind, count]) => (hold.get(kind) ?? 0) >= count);

export type Offer = "owned" | "ready" | "short" | "needs" | "otherTree" | "otherLimb";

/** The skill this ship owns that shuts another one on the same tree: the first
 *  one it took on the other side of a fork. */
export const shutOutBy = (skills: Skills, skill: Skill) => {
  const { line } = placeOf(skill);

  const across = [...skills].filter(
    (own) => own !== skill && !line.includes(own) && !placeOf(own).line.includes(skill),
  );

  return across.toSorted((a, b) => placeOf(a).tier - placeOf(b).tier)[0] ?? null;
};

/** Whether a skill can be bought right now, and if not, why. */
export const offer: (skills: Skills, hold: Hold, skill: Skill) => Offer = (skills, hold, skill) => {
  if (skills.has(skill)) {
    return "owned";
  }

  const { line, path } = placeOf(skill);
  const tree = treeOf(skills);

  if (tree !== null && tree !== path) {
    return "otherTree";
  }

  if (shutOutBy(skills, skill)) {
    return "otherLimb";
  }

  if (line.some((need) => !skills.has(need))) {
    return "needs";
  }

  return canPay(hold, costOf(skill)) ? "ready" : "short";
};

/** What buying this one shuts for the round. */
export const shutBy = (skills: Skills, hold: Hold, skill: Skill) => {
  const after = new Set<Skill>([...skills, skill]);

  const shut = (owned: Skills, id: Skill) =>
    ["otherLimb", "otherTree"].includes(offer(owned, hold, id));

  return SKILL_IDS.filter((id) => shut(after, id) && !shut(skills, id));
};

/** The skills on offer this moment. */
export const buyable = (skills: Skills, hold: Hold) =>
  SKILL_IDS.filter((skill) => offer(skills, hold, skill) === "ready");

/** Pay for a skill and fit it. False when it is not on offer. */
export const buySkill = (skills: Set<Skill>, hold: Hold, skill: Skill) => {
  if (offer(skills, hold, skill) !== "ready") {
    return false;
  }

  for (const [kind, count] of costOf(skill)) {
    hold.set(kind, (hold.get(kind) ?? 0) - count);
  }

  skills.add(skill);

  return true;
};

const REFUND = 0.5;

/** What stripping the ship pays back, by kind. */
export const refundOf = (skills: Skills) => {
  const spent: Hold = new Map();

  for (const skill of skills) {
    for (const [kind, count] of costOf(skill)) {
      spent.set(kind, (spent.get(kind) ?? 0) + count);
    }
  }

  return new Map(Array.from(spent, ([kind, count]) => [kind, Math.floor(count * REFUND)]));
};

/** Sell every skill back for part of its price, to build again. */
export const stripSkills = (skills: Set<Skill>, hold: Hold) => {
  for (const [kind, count] of refundOf(skills)) {
    hold.set(kind, Math.min(HOLD_KIND_MAX, (hold.get(kind) ?? 0) + count));
  }

  skills.clear();
};

/** Take what a death drops out of the hold, by kind. */
export const spillHold = (skills: Skills, hold: Hold) => {
  const kept = skills.has("stash") ? 0.5 : 0;
  const out: Hold = new Map();

  for (const [kind, count] of hold) {
    const keep = Math.floor(count * kept);
    out.set(kind, count - keep);
    hold.set(kind, keep);
  }

  return out;
};

/** A ship's skills as one number, for the wire: one bit each. */
export const packSkills = (skills: Skills) =>
  SKILL_IDS.reduce((sum, skill, i) => sum + (skills.has(skill) ? 2 ** i : 0), 0);

const readSkills = (packed: number) =>
  new Set(SKILL_IDS.filter((_, i) => Math.floor(packed / 2 ** i) % 2 === 1));

const NO_SKILLS: Skills = new Set();

let lastRead: { packed: number; skills: Skills }[] = [];
const READ_KEPT = 64;

/** Back from the wire. Peers send the same number for minutes, so recent ones
 *  are kept. */
export const unpackSkills = (packed: number) => {
  if (packed <= 0) {
    return NO_SKILLS;
  }

  const known = lastRead.find((r) => r.packed === packed);

  if (known) {
    return known.skills;
  }

  const skills: Skills = readSkills(packed);
  lastRead = [{ packed, skills }, ...lastRead.slice(0, READ_KEPT - 1)];

  return skills;
};

export const HULL_LEVEL_MAX = 4;

/** How grown the hull looks, 1 to HULL_LEVEL_MAX: every other skill fills it out. */
export const hullLevel = (skills: Skills) =>
  Math.min(HULL_LEVEL_MAX, 1 + Math.ceil(skills.size / 2));

export const shieldMax = (skills: Skills) => {
  if (skills.has("quake") || skills.has("reflect")) {
    return SHIELD_MAX * 2;
  }

  return skills.has("plating") ? 140 : SHIELD_MAX;
};

/** Share of the wait before the shield recharges that is left. */
export const regenWait = (skills: Skills) => (skills.has("plating") ? 0.6 : 1);

export const shieldRegen = (skills: Skills) => (skills.has("plating") ? 1.4 : 1);

export const speedMult = (skills: Skills) => (skills.has("burner") ? 1.25 : 1);

interface Dig {
  width: number;
  power: number;
}

const DIG_BARE: Dig = { power: 1, width: 1 };
const DIG_TRACTOR: Dig = { power: 1.5, width: 1.4 };
const DIG_WIDE: Dig = { power: 1.9, width: 1.8 };

/** Widest any ship's dig multiplies a weapon's cut. */
export const DIG_WIDTH_MAX = DIG_WIDE.width;

export const digOf = (skills: Skills) => {
  if (skills.has("wide")) {
    return DIG_WIDE;
  }

  return skills.has("tractor") ? DIG_TRACTOR : DIG_BARE;
};

/** How far a shot that rock would stop drills on instead, px. */
export const digBore = (skills: Skills) => (skills.has("bore") ? 90 : 0);

export const scoopReach = (skills: Skills) => (skills.has("tractor") ? 175 : ORE_SCOOP_R);

/** Pieces banked for each piece of ore dug. */
export const oreYield = (skills: Skills) => (skills.has("lode") ? 2 : 1);
