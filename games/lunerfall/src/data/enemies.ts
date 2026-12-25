import type { EnemyName } from "./animations.ts";

export type Behavior = "melee" | "charger" | "archer" | "bomber";

export interface EnemyKind {
  name: EnemyName;
  behavior: Behavior;
  hp: number;
  speed: number;
  contactDmg: number;
  hw: number;
  h: number;
  stopAtLedge: boolean;
  attackRange?: number;
  attackDmg?: number;
  attackKb?: number;
  windup?: number;
  active?: number;
  recover?: number;
  cooldown?: number;
  chargeSpeed?: number;
  chargeTime?: number;
  shootRange?: number;
  projSpeed?: number;
  fuse?: number;
  blastR?: number;
  blastDmg?: number;
}

/** Seconds a slain bomber stays lit before it goes off. */
export const LIT_FUSE = 0.5;

export const ENEMIES = {
  archer: {
    attackDmg: 1,
    behavior: "archer",
    contactDmg: 0,
    cooldown: 1.3,
    h: 26,
    hp: 1,
    hw: 9,
    name: "archer",
    projSpeed: 175,
    shootRange: 155,
    speed: 62,
    stopAtLedge: true,
    windup: 0.46,
  },
  bomber: {
    behavior: "bomber",
    blastDmg: 1,
    blastR: 38,
    contactDmg: 0,
    fuse: 0.62,
    h: 24,
    hp: 1,
    hw: 8,
    name: "bomber",
    speed: 104,
    stopAtLedge: true,
  },
  spearman: {
    attackDmg: 1,
    attackKb: 170,
    attackRange: 78,
    behavior: "charger",
    chargeSpeed: 235,
    chargeTime: 0.45,
    contactDmg: 0,
    cooldown: 1.1,
    h: 26,
    hp: 2,
    hw: 11,
    name: "spearman",
    recover: 0.5,
    speed: 66,
    stopAtLedge: true,
    windup: 0.42,
  },
  warrior: {
    active: 0.12,
    attackDmg: 1,
    attackKb: 130,
    attackRange: 22,
    behavior: "melee",
    contactDmg: 0,
    cooldown: 0.7,
    h: 26,
    hp: 2,
    hw: 9,
    name: "warrior",
    recover: 0.3,
    speed: 78,
    stopAtLedge: true,
    windup: 0.42,
  },
} satisfies Record<EnemyName, EnemyKind>;
