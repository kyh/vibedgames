import { WORLD } from "./map.ts";
import type { Vec2 } from "../sim/math.ts";

/** Which rules a match plays by. Classic: levels, mana, item shop, 3v3.
 *  Siege: 4v4, no levels or mana, crystals, the Armory, two bosses. */
export type GameMode = "classic" | "siege";

export const GAME_MODES: GameMode[] = ["siege", "classic"];

export const isGameMode = (v: unknown): v is GameMode => v === "classic" || v === "siege";

export const MODE_LABEL = {
  classic: "Classic",
  siege: "Boss Siege",
} satisfies Record<GameMode, string>;

export const TEAM_SIZE_BY_MODE = {
  classic: 3,
  siege: 4,
} satisfies Record<GameMode, number>;

/** Aimed basic attacks (both modes): shots fire this many times faster than the
 *  hero's listed attack speed, each for 1/SHOT_CADENCE of the damage, so a
 *  held trigger reads as a stream rather than a slow swing — same DPS. */
export const SHOT_CADENCE = 2;

/** Wind-up before an aimed shot leaves (ms): the attack pose still reads. */
export const SHOT_WINDUP_RANGED = 60;
export const SHOT_WINDUP_MELEE = 110;

/** Melee swings hit every enemy in this half-angle (radians) of the aim. */
export const SWING_HALF_ARC = (58 * Math.PI) / 180;

/** Extra reach on a melee swing past the hero's attack range (px). */
export const SWING_REACH = 50;

/** Bolts fly attack range plus this, so a target at the edge can still be hit. */
export const SHOT_RANGE_PAD = 80;
export const SHOT_RADIUS = 16;
export const SHOT_MIN_SPEED = 950;

export const SIEGE = {
  /** Per kill, the killer's ultimate comes back this much sooner (ms). */
  ultKillRefundMs: 10_000,
  ultAssistRefundMs: 5000,
  /** Siege ultimates recharge faster than classic ones. */
  ultCooldownMult: 0.6,
  /** Siege respawn: base + per minute, capped (s). */
  respawnBase: 7,
  respawnPerMin: 1.4,
  respawnCap: 30,
  heroKillBounty: 150,
  startingGold: 0,
  /** Central boss. */
  bossFirstAt: 150,
  bossRespawnSec: 210,
  bossTeamGold: 300,
  bossBuffPct: 15,
  bossBuffSec: 90,
  /** Guardian of each keep. */
  guardianHp: 5500,
  guardianArmor: 9,
  guardianDamage: 120,
  guardianRange: 600,
  /** Lane towers are softer in siege so pushes land inside a 12–15 min match. */
  towerHpMult: 0.8,
};

export type UpgradeId = "firepower" | "vitality" | "boots" | "arcana" | "bulwark";

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** One line per tier, the effect of buying it. */
  desc: string;
  icon: number;
  costs: number[];
}

export const UPGRADE_BY_ID = {
  arcana: {
    costs: [300, 550, 850],
    desc: "+1 rank to every ability",
    icon: 4,
    id: "arcana",
    name: "Arcana",
  },
  boots: {
    costs: [100, 180, 300, 460, 680],
    desc: "+5% move speed",
    icon: 0,
    id: "boots",
    name: "Swift Boots",
  },
  bulwark: {
    costs: [140, 240, 380, 560, 820],
    desc: "+3 armor",
    icon: 5,
    id: "bulwark",
    name: "Bulwark",
  },
  firepower: {
    costs: [150, 250, 400, 600, 900],
    desc: "+8% damage, shots and spells",
    icon: 2,
    id: "firepower",
    name: "Firepower",
  },
  vitality: {
    costs: [120, 220, 360, 540, 800],
    desc: "+90 max health",
    icon: 8,
    id: "vitality",
    name: "Vitality",
  },
} satisfies Record<UpgradeId, UpgradeDef & { id: UpgradeId }>;

const UPGRADE_ORDER: UpgradeId[] = ["firepower", "vitality", "boots", "arcana", "bulwark"];

export const UPGRADES: UpgradeDef[] = UPGRADE_ORDER.map((id) => UPGRADE_BY_ID[id]);

export const isUpgradeId = (v: unknown): v is UpgradeId =>
  typeof v === "string" && Object.hasOwn(UPGRADE_BY_ID, v);

export const emptyUpgrades: () => Record<UpgradeId, number> = () => ({
  arcana: 0,
  boots: 0,
  bulwark: 0,
  firepower: 0,
  vitality: 0,
});

export const UPGRADE_FX = {
  armorPerTier: 3,
  damagePctPerTier: 8,
  hpPerTier: 90,
  movePctPerTier: 5,
};

/** Ability ranks from the Arcana tier: basics start at 1, ultimate at 1. */
export const siegeRank = (key: "Q" | "W" | "E" | "R", arcana: number) =>
  key === "R" ? Math.min(3, 1 + Math.max(0, arcana - 1)) : Math.min(4, 1 + arcana);

export type CrystalKind = "rose" | "storm";

export interface CrystalSpec extends Vec2 {
  id: string;
  kind: CrystalKind;
}

export const CRYSTAL_STATS = {
  rose: { firstAt: 20, gold: 60, hp: 520, radius: 30, respawnSec: 40 },
  storm: { firstAt: 45, gold: 150, hp: 1100, radius: 34, respawnSec: 70 },
} satisfies Record<
  CrystalKind,
  { firstAt: number; gold: number; hp: number; radius: number; respawnSec: number }
>;

const C = WORLD.cell;
const cellPt = (cx: number, cy: number) => ({ x: cx * C + C / 2, y: cy * C + C / 2 });
const mirrorX = (p: Vec2) => ({ x: WORLD.width - p.x, y: p.y });

const ROSE_WEST: Vec2[] = [cellPt(17, 9), cellPt(17, 38), cellPt(21, 24)];

/** Rose crystals sit on each side's half; storm crystals flank the boss court. */
export const CRYSTALS: CrystalSpec[] = [
  ...ROSE_WEST.map((p, i) => ({ ...p, id: `xw${i}`, kind: "rose" as const })),
  ...ROSE_WEST.map((p, i) => ({ ...mirrorX(p), id: `xe${i}`, kind: "rose" as const })),
  { id: "xs0", kind: "storm", x: WORLD.width / 2, y: 20 * C + 8 },
  { id: "xs1", kind: "storm", x: WORLD.width / 2, y: 28 * C - 8 },
];

/** The siege Guardian stands at its keep's gate, not on the keep. */
export const guardianSpot = (team: "radiant" | "dire") =>
  team === "radiant" ? { x: 616, y: 1536 } : { x: WORLD.width - 616, y: 1536 };

export const GUARDIAN_RADIUS = 92;

export const BOSS_NAME = "Grimhorn";
export const GUARDIAN_NAME = "Guardian";
