import type { EnemyName } from "./animations.ts";

/** Five bosses of the DARK Series, cut and recoloured by `tools/boss-sheets.py`. */
export const BOSS_SHEETS = [
  "pyrelord",
  "colossus",
  "rimewarden",
  "rotcaller",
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
  /** Its waves, and the thrust behind them, go out both ways at once. */
  bothWays?: true;
  /** Px its wave is thrust out on: all of that strikes, and the wave runs on from the point. */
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
  /** Px its charge strikes ahead of it, where that is further than its own side. */
  prow?: number;
  /** Px ahead that a fist lies on after a blow, where it can be struck like the body. */
  fists?: readonly [near: number, far: number];
  /** Px of clear air drawn under it: nothing there hurts in mid leap. */
  hover?: number;
  adds: readonly EnemyName[];
  /** What it brings, said once as it arrives; its name stands over its life. */
  epithet: string;
}

const PYRELORD: BossKind = {
  adds: ["warrior", "archer"],
  cd: [1.25, 0.8],
  epithet: "JUMP THE FLAMES IT THROWS",
  fan: 1,
  half: 14,
  hpMul: 0.8,
  lance: 100,
  moves: { jump: 3, punch: 3, wave: 4 },
  name: "PYRELORD",
  rain: "mortar",
  ranged: false,
  reach: 52,
  sheet: "pyrelord",
  slamR: 56,
  tall: 36,
  tint: 0xff_3e_9f,
  waveSpeed: 140,
};

export const BOSS_KINDS: readonly BossKind[] = [
  PYRELORD,
  {
    adds: ["bomber", "bomber"],
    cd: [1, 0.6],
    epithet: "EMBERS FALL WHERE YOU STAND",
    fan: 2,
    fists: [22, 58],
    half: 24,
    prow: 36,
    hpMul: 0.95,
    lance: 118,
    moves: { cast: 5, charge: 2, punch: 3, wave: 2 },
    name: "EMBER COLOSSUS",
    rain: "mortar",
    ranged: false,
    reach: 58,
    sheet: "colossus",
    slamR: 52,
    tall: 54,
    tint: 0xff_7a_3c,
    waveSpeed: 182,
  },
  {
    adds: ["archer", "archer"],
    cd: [0.95, 0.65],
    epithet: "THE ICE MARCHES",
    fan: 1,
    half: 12,
    prow: 36,
    hpMul: 0.95,
    lance: 78,
    moves: { cast: 4, charge: 3, punch: 4, wave: 3 },
    name: "RIMEWARDEN",
    rain: "march",
    ranged: false,
    reach: 46,
    sheet: "rimewarden",
    slamR: 36,
    tall: 30,
    tint: 0x8f_d8_ff,
    bothWays: true,
    waveSpeed: 224,
  },
  {
    adds: ["spearman", "spearman"],
    cd: [0.95, 0.6],
    epithet: "IT ROTS AWAY AND RISES UNDER YOU",
    fan: 1,
    half: 16,
    hpMul: 1.1,
    moves: { burrow: 4, cast: 4, punch: 4 },
    name: "ROTCALLER",
    rain: "ring",
    ranged: false,
    reach: 76,
    sheet: "rotcaller",
    slamR: 50,
    tall: 42,
    tint: 0x9c_ff_5a,
    waveSpeed: 150,
  },
  {
    adds: ["stormcaller", "warden"],
    cd: [0.8, 0.5],
    epithet: "MIND ITS HANDS",
    fan: 1,
    fists: [38, 80],
    hover: 13,
    half: 30,
    hpMul: 1.25,
    lance: 94,
    moves: { cast: 4, jump: 4, punch: 3, wave: 3 },
    name: "VOID SOVEREIGN",
    rain: "ring",
    ranged: true,
    reach: 94,
    sheet: "sovereign",
    slamR: 66,
    tall: 88,
    tint: 0xc8_6a_ff,
    bothWays: true,
    waveSpeed: 205,
  },
];

/** Px from its feet to the middle of its drawing, where blows spark. */
export const midriff = ({ tall }: BossKind) => Math.max(20, tall * 0.55);

export const bossKind = (biome: number) => {
  const i = (((Math.floor(biome) - 1) % BOSS_KINDS.length) + BOSS_KINDS.length) % BOSS_KINDS.length;

  return BOSS_KINDS[i] ?? PYRELORD;
};
