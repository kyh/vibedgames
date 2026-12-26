import type { EnemyName } from "./animations.ts";

export type Behavior = "melee" | "charger" | "archer" | "bomber" | "flyer" | "storm" | "rival";

export interface EnemyKind {
  name: EnemyName;
  behavior: Behavior;
  /** The colour of the light round it. */
  rim: number;
  /** One line on how to beat it, shown the first time it steps out. */
  hint?: string;
  hp: number;
  speed: number;
  contactDmg: number;
  hw: number;
  /** What it needs clear above its feet to pass under. */
  h: number;
  /** How high it stands to be hit, where that is more. */
  tall?: number;
  stopAtLedge: boolean;
  /** Light blows it can turn aside from the front before its guard gives. */
  guard?: number;
  /** Damage it shrugs off before it staggers; without it, every blow does. */
  poise?: number;
  /** Points its weapon up at whoever hangs overhead. */
  raises?: true;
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

/** Seconds a broken guard or a spent poise leaves a body open. */
export const STAGGER = 1.5;

const EDGE = 0xe0_46_7c;

export const ENEMIES = {
  archer: {
    attackDmg: 1,
    behavior: "archer",
    contactDmg: 0,
    cooldown: 1.3,
    h: 26,
    hint: "CUT ITS ARROWS DOWN",
    hp: 1,
    hw: 9,
    name: "archer",
    projSpeed: 175,
    rim: 0xff_c2_4a,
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
    hint: "KNOCK IT INTO THE CROWD",
    hp: 1,
    hw: 8,
    name: "bomber",
    rim: 0xff_9a_2e,
    speed: 104,
    stopAtLedge: true,
  },
  fallen: {
    attackDmg: 1,
    attackKb: 200,
    attackRange: 150,
    behavior: "rival",
    blastDmg: 1,
    blastR: 46,
    chargeSpeed: 430,
    chargeTime: 0.3,
    contactDmg: 0,
    cooldown: 0.75,
    h: 30,
    hint: "BRING IT DOWN FOR ITS RELIC",
    hp: 26,
    hw: 9,
    name: "fallen",
    poise: 9,
    recover: 0.75,
    rim: 0xff_3d_7f,
    speed: 118,
    stopAtLedge: false,
    tall: 40,
    windup: 0.5,
  },
  lantern: {
    attackDmg: 1,
    attackRange: 128,
    behavior: "flyer",
    chargeSpeed: 270,
    chargeTime: 0.62,
    contactDmg: 0,
    cooldown: 1.7,
    h: 22,
    hint: "JUMP ON IT WHEN IT SINKS",
    hp: 1,
    hw: 9,
    name: "lantern",
    recover: 1.1,
    rim: 0xff_9a_2e,
    speed: 74,
    stopAtLedge: false,
    windup: 0.55,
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
    hint: "STEP PAST ITS CHARGE",
    hp: 2,
    hw: 11,
    name: "spearman",
    raises: true,
    recover: 0.5,
    rim: 0xff_6b_a0,
    speed: 66,
    stopAtLedge: true,
    tall: 40,
    windup: 0.42,
  },
  stormcaller: {
    attackDmg: 1,
    behavior: "storm",
    contactDmg: 0,
    cooldown: 3.1,
    h: 26,
    hint: "KEEP MOVING, ITS BOLTS FALL ON YOU",
    hp: 2,
    hw: 9,
    name: "stormcaller",
    recover: 0.55,
    rim: 0xb0_7c_ff,
    shootRange: 215,
    speed: 54,
    stopAtLedge: true,
    tall: 40,
    windup: 0.95,
  },
  warden: {
    active: 0.14,
    attackDmg: 1,
    attackKb: 220,
    attackRange: 28,
    behavior: "melee",
    contactDmg: 0,
    cooldown: 1.2,
    guard: 4,
    h: 30,
    hint: "DIVE ON IT OR GET BEHIND IT",
    hp: 4,
    hw: 11,
    name: "warden",
    recover: 0.6,
    rim: 0x7f_c8_ff,
    speed: 48,
    stopAtLedge: true,
    tall: 40,
    windup: 0.6,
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
    raises: true,
    recover: 0.3,
    rim: EDGE,
    speed: 78,
    stopAtLedge: true,
    windup: 0.42,
  },
} satisfies Record<EnemyName, EnemyKind>;
