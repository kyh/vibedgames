import type { PieceKind } from "./constants.ts";

export const SHEEP_BREEDS = ["mason", "gardener", "tinker", "trickster"] as const;
export const WOLF_BREEDS = ["brute", "stalker", "packmaster"] as const;

export type SheepBreed = (typeof SHEEP_BREEDS)[number];

export type WolfBreed = (typeof WOLF_BREEDS)[number];

export type Breed = SheepBreed | WolfBreed;

export interface SheepSpec {
  label: string;
  hint: string;
  /** Cheap, medium, expensive and ultimate. */
  builds: readonly [PieceKind, PieceKind, PieceKind, PieceKind];
  combo: string;
}

export const SHEEP: Record<SheepBreed, SheepSpec> = {
  gardener: {
    builds: ["hedge", "clover", "hive", "oak"],
    combo: "Plant clover on a hedge for more acorns",
    hint: "Grows a fort that pays and heals",
    label: "Gardener",
  },
  mason: {
    builds: ["stone", "spikes", "keep", "bell"],
    combo: "Set spikes on a stone wall to throw wolves back",
    hint: "Builds the toughest walls",
    label: "Mason",
  },
  tinker: {
    builds: ["crate", "lantern", "bellows", "coil"],
    combo: "Bellows slow a wolf, and the storm coil dazes a slow wolf twice as long",
    hint: "Fights back with machines",
    label: "Tinker",
  },
  trickster: {
    builds: ["hollow", "decoy", "burrow", "mistpot"],
    combo: "A decoy on a hollow bursts and dazes the pack",
    hint: "Hides, fools and slips away",
    label: "Trickster",
  },
};

export const ABILITIES = [
  "slam",
  "charge",
  "rally",
  "quake",
  "bola",
  "cloak",
  "scent",
  "nightfall",
  "pup",
  "howl",
  "fetch",
  "hunt",
] as const;

export type Ability = (typeof ABILITIES)[number];

export interface AbilitySpec {
  label: string;
  hint: string;
  /** Seconds between two uses, by rank. */
  rest: readonly number[];
}

export const ABILITY_SPECS: Record<Ability, AbilitySpec> = {
  bola: { hint: "slows and marks a sheep", label: "Bola", rest: [11, 9.5, 8] },
  charge: { hint: "runs straight through walls", label: "Charge", rest: [13, 11.5, 10] },
  cloak: {
    hint: "unseen until you bite, and that bite tears walls",
    label: "Cloak",
    rest: [18, 16, 14],
  },
  fetch: { hint: "sends your pups leaping where you aim", label: "Fetch", rest: [11, 9.5, 8] },
  howl: { hint: "shows every sheep and drives your pups wild", label: "Howl", rest: [24, 21, 18] },
  hunt: { hint: "a whole litter, and the pack runs faster", label: "Wild hunt", rest: [75, 62] },
  nightfall: {
    hint: "night falls: sheep see less, wolves run",
    label: "Nightfall",
    rest: [75, 62],
  },
  pup: { hint: "a pup hunts beside you", label: "Pup", rest: [13, 11.5, 10] },
  quake: { hint: "boulders rain where you aim and crack walls", label: "Quake", rest: [70, 58] },
  rally: { hint: "wolves near you bite faster", label: "Rally", rest: [22, 20, 18] },
  scent: { hint: "shows and marks sheep around you", label: "Scent", rest: [18, 16, 14] },
  slam: { hint: "cracks walls around you, slows sheep", label: "Slam", rest: [10, 9, 8] },
};

export interface WolfSpec {
  label: string;
  hint: string;
  /** Three abilities and the ultimate. */
  kit: readonly [Ability, Ability, Ability, Ability];
  combo: string;
  /** The order points go in when nobody spends them. */
  order: readonly number[];
}

export const WOLF: Record<WolfBreed, WolfSpec> = {
  brute: {
    combo: "Slam cracks walls. Charge goes through cracked walls far more easily",
    hint: "Breaks forts open",
    kit: ["slam", "charge", "rally", "quake"],
    label: "Brute",
    order: [0, 1, 2, 1, 3, 0, 1, 0, 3, 2, 2],
  },
  packmaster: {
    combo: "Howl drives your pups wild. Fetch throws them at the sheep it shows",
    hint: "Hunts with pups",
    kit: ["pup", "howl", "fetch", "hunt"],
    label: "Packmaster",
    order: [0, 2, 0, 1, 3, 0, 2, 2, 3, 1, 1],
  },
  stalker: {
    combo: "Mark a sheep with bola or scent. You pounce on it from further and tear its walls",
    hint: "Hunts from the dark",
    kit: ["bola", "cloak", "scent", "nightfall"],
    label: "Stalker",
    order: [0, 2, 0, 1, 3, 0, 1, 2, 3, 1, 2],
  },
};

export const TOP_LEVEL = 11;
export const LEVEL_XP = 60;
export const FURS = 6;
export const COATS = 8;

/** What someone plays, picked before the first round: one of each side, since sides swap. */
export interface Picks {
  sheep: SheepBreed;
  coat: number;
  wolf: WolfBreed;
  fur: number;
}

const SHEEP_NAMES = new Map<string, SheepBreed>(SHEEP_BREEDS.map((b) => [b, b]));
const WOLF_NAMES = new Map<string, WolfBreed>(WOLF_BREEDS.map((b) => [b, b]));

export const sheepBreed = (name: string) => SHEEP_NAMES.get(name) ?? "mason";
export const wolfBreed = (name: string) => WOLF_NAMES.get(name) ?? "brute";

/** What a sheep of this breed can build. */
export const buildsOf = (breed: Breed) => SHEEP[sheepBreed(breed)].builds;

/** What a wolf of this breed can do. */
export const kitOf = (breed: Breed) => WOLF[wolfBreed(breed)].kit;

export const levelOf = (xp: number) => Math.min(TOP_LEVEL, 1 + Math.floor(xp / LEVEL_XP));

/** The level an ability's next rank opens at: abilities on odd levels, the ultimate late. */
export const opensAt = (slot: number, rank: number) => (slot === 3 ? 5 + rank * 4 : 1 + rank * 2);

export const topRank = (slot: number) => (slot === 3 ? 2 : 3);
