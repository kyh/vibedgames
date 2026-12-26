import type { EnemyName } from "./animations.ts";

/** The Luneblade bodies a boss may wear: the Salamander as drawn, or a hero's own in another colour. */
export const BOSS_SHEETS = [
  "salamander",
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
  slamR: number;
  /** Prefers its distance. */
  ranged: boolean;
  /** Everything it knows, and how much it likes each. */
  moves: Readonly<Partial<Record<BossMove, number>>>;
  rain: Rain;
  /** Px in front of it a swing covers. */
  reach: number;
  adds: readonly EnemyName[];
  /** What it brings, said once as it arrives; its name stands over its life. */
  epithet: string;
}

const SALAMANDER: BossKind = {
  adds: ["warrior", "archer"],
  cd: [1.25, 0.8],
  epithet: "JUMP THE FLAMES IT THROWS",
  fan: 1,
  hpMul: 0.8,
  moves: { jump: 3, punch: 3, wave: 4 },
  name: "SALAMANDER",
  rain: "mortar",
  ranged: false,
  reach: 32,
  sheet: "salamander",
  slamR: 46,
  tint: 0xff_3e_9f,
  bothWays: true,
  waveSpeed: 140,
};

export const BOSS_KINDS: readonly BossKind[] = [
  SALAMANDER,
  {
    adds: ["bomber", "bomber"],
    cd: [1, 0.6],
    epithet: "EMBERS FALL WHERE YOU STAND",
    fan: 2,
    hpMul: 0.95,
    moves: { cast: 5, charge: 2, punch: 3, wave: 2 },
    name: "CINDERKING",
    rain: "mortar",
    ranged: false,
    reach: 38,
    sheet: "cinderking",
    slamR: 52,
    tint: 0xff_7a_3c,
    waveSpeed: 182,
  },
  {
    adds: ["archer", "archer"],
    cd: [0.95, 0.65],
    epithet: "THE ICE MARCHES",
    fan: 2,
    hpMul: 0.95,
    moves: { cast: 4, charge: 3, punch: 4, wave: 2 },
    name: "RIMEWARDEN",
    rain: "march",
    ranged: false,
    reach: 60,
    sheet: "rimewarden",
    slamR: 40,
    tint: 0x8f_d8_ff,
    waveSpeed: 224,
  },
  {
    adds: ["spearman", "spearman"],
    cd: [0.95, 0.6],
    epithet: "IT SWIMS UNDER YOU",
    fan: 1,
    hpMul: 1.1,
    moves: { burrow: 5, charge: 4, punch: 3 },
    name: "BLIGHTMAW",
    rain: "ring",
    ranged: false,
    reach: 40,
    sheet: "blightmaw",
    slamR: 50,
    tint: 0x9c_ff_5a,
    waveSpeed: 150,
  },
  {
    adds: ["stormcaller", "warden"],
    cd: [0.8, 0.5],
    epithet: "IT IS THE MOON",
    fan: 3,
    hpMul: 1.25,
    moves: { burrow: 4, cast: 4, charge: 2, wave: 3 },
    name: "VOID SOVEREIGN",
    rain: "ring",
    ranged: true,
    reach: 34,
    sheet: "sovereign",
    slamR: 50,
    tint: 0xc8_6a_ff,
    waveSpeed: 205,
  },
];

export const bossKind = (biome: number) => {
  const i = (((Math.floor(biome) - 1) % BOSS_KINDS.length) + BOSS_KINDS.length) % BOSS_KINDS.length;

  return BOSS_KINDS[i] ?? SALAMANDER;
};
