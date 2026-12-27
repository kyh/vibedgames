import { SHIELD_MAX } from "./constants.ts";
import { HOLD_KIND_MAX, ORE_CORE, ORE_IRON, ORE_LUMEN } from "./ore.ts";
import type { Hold } from "./ore.ts";
import { ORE_SCOOP_R } from "./terrain.ts";

/** The four ways to build a ship, in the order the shop lists them. */
export const PATHS = ["gunner", "miner", "tank", "raider"] as const;

export type Path = (typeof PATHS)[number];

interface SkillSpec {
  name: string;
  /** What it does in a few words, on the tree itself. */
  brief: string;
  /** What it does, as the shop says it. */
  does: string;
}

/** Every skill. The order is the wire's (packSkills): add new ones at the end. */
export const SKILLS = {
  twin: {
    brief: "Two shots at once",
    does: "Fire two shots at once. Every GUNNER skill also makes the guns you pick up hit harder.",
    name: "TWIN GUNS",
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
  seek: {
    brief: "3 guns, shots home",
    does: "Steer every shot into your target, and add a third gun.",
    name: "LOCK-ON",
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
  shrapnel: {
    brief: "3 guns, kills burst",
    does: "Burst what you destroy into more shots, and those can chain. Adds a third gun.",
    name: "SHRAPNEL",
  },
  tractor: {
    brief: "Pulls ore, digs 2x",
    does: "Pull ore in from afar, and dig twice as fast.",
    name: "TRACTOR",
  },
  bore: { brief: "Drills through rock", does: "Drill your shots on through rock.", name: "BORER" },
  refine: {
    brief: "Iron turns to lumen",
    does: "Turn every third piece of iron you dig into lumen, without leaving the safe middle.",
    name: "REFINERY",
  },
  lode: {
    brief: "Huge cuts, 2x ore",
    does: "Carve huge cuts, and get two pieces for every one.",
    name: "MOTHERLODE",
  },
  drone: {
    brief: "Fights beside you",
    does: "Launch a drone that fires and digs beside you.",
    name: "DRONE",
  },
  mend: {
    brief: "Ore mends shield",
    does: "Mend your shield with every piece of ore you scoop.",
    name: "PATCHWORK",
  },
  crater: {
    brief: "Lobs big charges",
    does: "Lob a charge every 3 seconds you fire. It craters rock and ships alike.",
    name: "DEMOLITION",
  },
  plating: {
    brief: "Shield 140",
    does: "Soak up more: shield 140, back up sooner.",
    name: "HEAVY SHIELD",
  },
  ram: {
    brief: "Ramming hurts them",
    does: "Ram anything at speed. They take the damage, you take a scratch.",
    name: "RAM",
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
  front: {
    brief: "Halves hits ahead",
    does: "Block half of whatever hits you from ahead.",
    name: "FRONT PLATE",
  },
  drain: {
    brief: "Kills fill shield",
    does: "Drain every kill: 18 shield back, 40 from a pilot.",
    name: "LEECH",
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
  frenzy: {
    brief: "Kills speed you up",
    does: "Go wild on a kill: fire and fly faster for 5 seconds.",
    name: "FRENZY",
  },
} satisfies Record<string, SkillSpec>;

export type Skill = keyof typeof SKILLS;

/** Skills a ship owns this round. */
export type Skills = ReadonlySet<Skill>;

export const isSkill = (key: string): key is Skill => key in SKILLS;

export const SKILL_IDS = Object.keys(SKILLS).filter(isSkill);

interface Branch {
  name: string;
  /** How it plays, in a few words. */
  pitch: string;
  /** From the fork to the end of the branch. */
  skills: readonly [Skill, Skill, Skill];
}

interface Tree {
  name: string;
  tint: number;
  /** Who it is for, in one line. */
  about: string;
  trunk: Skill;
  branches: readonly [Branch, Branch];
}

/** One tree per path: a first skill open to every ship, then a fork. */
export const TREES = {
  gunner: {
    about: "Win fights with your own gun",
    branches: [
      { name: "MARKSMAN", pitch: "Few shots, all big", skills: ["pierce", "charge", "seek"] },
      { name: "STORM", pitch: "Shots everywhere", skills: ["tail", "bounce", "shrapnel"] },
    ],
    name: "GUNNER",
    tint: 0xff_d0_8a,
    trunk: "twin",
  },
  miner: {
    about: "Strip the rock, get rich",
    branches: [
      { name: "EXCAVATOR", pitch: "Dig deep, get rich", skills: ["bore", "refine", "lode"] },
      { name: "DEMOLISHER", pitch: "Dig while you fight", skills: ["drone", "mend", "crater"] },
    ],
    name: "MINER",
    tint: 0x7f_e3_ff,
    trunk: "tractor",
  },
  tank: {
    about: "Outlast everyone",
    branches: [
      { name: "JUGGERNAUT", pitch: "Crash into them", skills: ["ram", "breach", "quake"] },
      { name: "FORTRESS", pitch: "Let them hit you", skills: ["front", "drain", "reflect"] },
    ],
    name: "TANK",
    tint: 0x8f_b4_ff,
    trunk: "plating",
  },
  raider: {
    about: "Live off their digging",
    branches: [
      { name: "GHOST", pitch: "Get home unseen", skills: ["stash", "cloak", "slip"] },
      { name: "PIRATE", pitch: "Rob the rich", skills: ["hunt", "steal", "frenzy"] },
    ],
    name: "RAIDER",
    tint: 0xd8_a6_ff,
    trunk: "burner",
  },
} satisfies Record<Path, Tree>;

/** Steps from the trunk to the end of a branch. */
export const TIER_MAX = 4;

const COMMIT_TIER = 2;

/** Where a skill sits. */
export interface Place {
  path: Path;
  /** 1 (the trunk) to TIER_MAX (the end of a branch). */
  tier: number;
  /** The skill before it; null for a trunk. */
  needs: Skill | null;
  /** The end of the tree's other branch: a ship gets one of the two. */
  rival: Skill | null;
}

const placeTree = (path: Path) => {
  const { branches, trunk } = TREES[path];
  const out: [Skill, Place][] = [[trunk, { needs: null, path, rival: null, tier: 1 }]];

  for (const [side, branch] of branches.entries()) {
    let needs: Skill = trunk;

    for (const [i, skill] of branch.skills.entries()) {
      const tier = i + COMMIT_TIER;
      const other = branches[1 - side]?.skills.at(-1) ?? null;
      out.push([skill, { needs, path, rival: tier === TIER_MAX ? other : null, tier }]);
      needs = skill;
    }
  }

  return out;
};

const PLACES: ReadonlyMap<Skill, Place> = new Map(PATHS.flatMap((path) => placeTree(path)));

export const placeOf = (skill: Skill) => {
  const place = PLACES.get(skill);

  if (!place) {
    throw new Error("skill is on no tree", { cause: skill });
  }

  return place;
};

type Cost = readonly (readonly [kind: number, count: number])[];

const COSTS: readonly Cost[] = [
  [[ORE_IRON, 30]],
  [[ORE_IRON, 45]],
  [
    [ORE_IRON, 45],
    [ORE_LUMEN, 30],
  ],
  [
    [ORE_LUMEN, 60],
    [ORE_CORE, 30],
  ],
];

const FREE: Cost = [];

export const costOf = (skill: Skill) => COSTS[placeOf(skill).tier - 1] ?? FREE;

/** The first skill any ship can buy costs this much iron. */
export const FIRST_COST = COSTS[0]?.[0]?.[1] ?? 0;

/** The path this ship has gone down past a fork, or null. */
export const committedTo = (skills: Skills) => {
  for (const skill of skills) {
    const { path, tier } = placeOf(skill);

    if (tier >= COMMIT_TIER) {
      return path;
    }
  }

  return null;
};

/** Buying this one would pick the ship's path for the round. */
export const picksPath = (skills: Skills, skill: Skill) =>
  placeOf(skill).tier >= COMMIT_TIER && committedTo(skills) === null;

/** How far down a path the ship is, 0 to TIER_MAX. */
export const pathDepth = (skills: Skills, path: Path) => {
  let depth = 0;

  for (const skill of skills) {
    const place = placeOf(skill);

    if (place.path === path) {
      depth = Math.max(depth, place.tier);
    }
  }

  return depth;
};

/** A path as the HUD writes it: the branch it went furthest down, once it has. */
export const buildName = (skills: Skills, path: Path) => {
  const tree = TREES[path];
  const depth = pathDepth(skills, path);

  if (depth < COMMIT_TIER) {
    return tree.name;
  }

  const branch = tree.branches.find((b) =>
    skills.has(b.skills[depth - COMMIT_TIER] ?? b.skills[0]),
  );

  return branch?.name ?? tree.name;
};

/** The first `depth` skills down one side of a tree. */
export const downTree = (path: Path, depth: number, side: 0 | 1 = 0) => {
  const { branches, trunk } = TREES[path];

  return new Set<Skill>([trunk, ...branches[side].skills].slice(0, depth));
};

export const canPay = (hold: Hold, cost: Cost) =>
  cost.every(([kind, count]) => (hold.get(kind) ?? 0) >= count);

export type Offer = "owned" | "ready" | "short" | "needs" | "otherPath" | "otherEnd";

/** Whether a skill can be bought right now, and if not, why. */
export const offer: (skills: Skills, hold: Hold, skill: Skill) => Offer = (skills, hold, skill) => {
  if (skills.has(skill)) {
    return "owned";
  }

  const { needs, path, rival, tier } = placeOf(skill);
  const picked = committedTo(skills);

  if (tier >= COMMIT_TIER && picked !== null && picked !== path) {
    return "otherPath";
  }

  if (rival !== null && skills.has(rival)) {
    return "otherEnd";
  }

  if (needs !== null && !skills.has(needs)) {
    return "needs";
  }

  return canPay(hold, costOf(skill)) ? "ready" : "short";
};

/** Buying this one shuts something else for the round. */
export const commits = (skills: Skills, skill: Skill) =>
  picksPath(skills, skill) || placeOf(skill).rival !== null;

/** What buying this one shuts for the round. */
export const shutBy = (skills: Skills, hold: Hold, skill: Skill) => {
  const after = new Set<Skill>([...skills, skill]);

  const shut = (owned: Skills, id: Skill) =>
    ["otherEnd", "otherPath"].includes(offer(owned, hold, id));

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
const DIG_LODE: Dig = { power: 1.9, width: 1.8 };

/** Widest any ship's dig multiplies a weapon's cut. */
export const DIG_WIDTH_MAX = DIG_LODE.width;

export const digOf = (skills: Skills) => {
  if (skills.has("lode")) {
    return DIG_LODE;
  }

  return skills.has("tractor") ? DIG_TRACTOR : DIG_BARE;
};

/** How far a shot that rock would stop drills on instead, px. */
export const digBore = (skills: Skills) => (skills.has("bore") ? 90 : 0);

export const scoopReach = (skills: Skills) => (skills.has("tractor") ? 175 : ORE_SCOOP_R);

/** Pieces banked for each piece of ore dug. */
export const oreYield = (skills: Skills) => (skills.has("lode") ? 2 : 1);
