import type { EnemyName } from "./animations.ts";

/** Five bodies of our own, drawn by `tools/boss-sheets.py`. */
export const BOSS_SHEETS = [
  "pyrewyrm",
  "cinderking",
  "rimewarden",
  "blightmaw",
  "sovereign",
] as const;

export type BossSheet = (typeof BOSS_SHEETS)[number];

/** What a boss may choose to do next. */
export type BossMove = "punch" | "wave" | "jump" | "charge" | "cast" | "burrow";

/** Where a cast's marks fall: over the prey, in a march toward it, or a ring that closes. */
export type Rain = "mortar" | "march" | "ring";

export interface BossKind {
  name: string;
  sheet: BossSheet;
  tint: number;
  hpMul: number;
  cd: readonly [number, number];
  waveSpeed: number;
  fan: number;
  /** Its waves roll out both ways at once. */
  bothWays?: true;
  /** Px of blade its wave is thrust out on: all of that strikes, and the wave runs on from the point. */
  lance?: number;
  slamR: number;
  /** Prefers its distance. */
  ranged: boolean;
  /** Everything it knows, and how much it likes each. */
  moves: Readonly<Partial<Record<BossMove, number>>>;
  rain: Rain;
  /** Px in front of it a swing covers. */
  reach: number;
  /** The part of its drawing that can be struck: px to either side of its feet, and up from them. */
  half: number;
  tall: number;
  adds: readonly EnemyName[];
  /** What it brings, said once as it arrives; its name stands over its life. */
  epithet: string;
}

const PYREWYRM: BossKind = {
  adds: ["warrior", "archer"],
  cd: [1.25, 0.8],
  epithet: "JUMP THE FLAMES IT THROWS",
  fan: 1,
  half: 22,
  hpMul: 0.8,
  moves: { jump: 3, punch: 3, wave: 4 },
  name: "PYREWYRM",
  rain: "mortar",
  ranged: false,
  reach: 54,
  sheet: "pyrewyrm",
  slamR: 46,
  tall: 44,
  tint: 0xff_3e_9f,
  bothWays: true,
  waveSpeed: 140,
};

export const BOSS_KINDS: readonly BossKind[] = [
  PYREWYRM,
  {
    adds: ["bomber", "bomber"],
    cd: [1, 0.6],
    epithet: "EMBERS FALL WHERE YOU STAND",
    fan: 2,
    half: 26,
    hpMul: 0.95,
    moves: { cast: 5, charge: 2, punch: 3, wave: 2 },
    name: "CINDERKING",
    rain: "mortar",
    ranged: false,
    reach: 48,
    sheet: "cinderking",
    slamR: 52,
    tall: 46,
    tint: 0xff_7a_3c,
    waveSpeed: 182,
  },
  {
    adds: ["archer", "archer"],
    cd: [0.95, 0.65],
    epithet: "THE ICE MARCHES",
    fan: 2,
    half: 16,
    hpMul: 0.95,
    lance: 80,
    moves: { cast: 4, charge: 3, punch: 4, wave: 2 },
    name: "RIMEWARDEN",
    rain: "march",
    ranged: false,
    reach: 60,
    sheet: "rimewarden",
    slamR: 40,
    tall: 50,
    tint: 0x8f_d8_ff,
    waveSpeed: 224,
  },
  {
    adds: ["spearman", "spearman"],
    cd: [0.95, 0.6],
    epithet: "IT SWIMS UNDER YOU",
    fan: 1,
    half: 29,
    hpMul: 1.1,
    moves: { burrow: 5, charge: 4, punch: 3 },
    name: "BLIGHTMAW",
    rain: "ring",
    ranged: false,
    reach: 56,
    sheet: "blightmaw",
    slamR: 50,
    tall: 36,
    tint: 0x9c_ff_5a,
    waveSpeed: 150,
  },
  {
    adds: ["stormcaller", "warden"],
    cd: [0.8, 0.5],
    epithet: "IT IS THE MOON",
    fan: 3,
    half: 18,
    hpMul: 1.25,
    moves: { burrow: 4, cast: 4, charge: 2, wave: 3 },
    name: "VOID SOVEREIGN",
    rain: "ring",
    ranged: true,
    reach: 34,
    sheet: "sovereign",
    slamR: 50,
    tall: 56,
    tint: 0xc8_6a_ff,
    waveSpeed: 205,
  },
];

export const bossKind = (biome: number) => {
  const i = (((Math.floor(biome) - 1) % BOSS_KINDS.length) + BOSS_KINDS.length) % BOSS_KINDS.length;

  return BOSS_KINDS[i] ?? PYREWYRM;
};
