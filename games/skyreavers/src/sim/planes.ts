export interface Kit {
  name: string;
  role: string;
  gun: string;
  paint: number;
  trim: number;
  armor: number;
  speed: number;
  turn: number;
  shot: number;
  damage: number;
  heat: number;
}

export const HANGAR: readonly Kit[] = [
  {
    armor: 120,
    damage: 9,
    gun: "Chattergun pair",
    heat: 4.35,
    name: "Rust Hound",
    paint: 0xf2_2c_13,
    role: "ALL-ROUNDER",
    shot: 0.086,
    speed: 66,
    trim: 0xff_bf_17,
    turn: 1.59,
  },
  {
    armor: 90,
    damage: 6,
    gun: "Buzzsaw gatling",
    heat: 2.77,
    name: "Swiftlet",
    paint: 0xff_b9_08,
    role: "SPEEDSTER",
    shot: 0.052,
    speed: 79,
    trim: 0xf1_39_15,
    turn: 1.87,
  },
  {
    armor: 160,
    damage: 19,
    gun: "Thumper pair",
    heat: 13,
    name: "Boarhide",
    paint: 0x00_b9_b2,
    role: "HEAVYWEIGHT",
    shot: 0.294,
    speed: 57,
    trim: 0xff_81_1a,
    turn: 1.38,
  },
];

export interface Special {
  name: string;
  title: string;
  color: string;
  wait: number;
  range: number;
  cos: number;
  tip: string;
}

export const SPECIALS: readonly Special[] = [
  {
    color: "#ff6b8a",
    cos: 0.768,
    name: "SEEKERS",
    range: 570,
    tip: "SIX HOMING DARTS",
    title: "Seeker rack",
    wait: 4.8,
  },
  {
    color: "#a594ff",
    cos: 0.89,
    name: "ARC",
    range: 342,
    tip: "SHOCK JUMPS FOE TO FOE",
    title: "Arc coil",
    wait: 5.4,
  },
  {
    color: "#ffb020",
    cos: 0.925,
    name: "SCORCH",
    range: 129,
    tip: "SHORT FLAME CONE",
    title: "Scorcher",
    wait: 3.85,
  },
  {
    color: "#3fe0b4",
    cos: 0.906,
    name: "GRAPPLE",
    range: 360,
    tip: "PULLS A FIGHTER IN CLOSE",
    title: "Grapple line",
    wait: 4.15,
  },
];

export interface Level {
  name: string;
  tip: string;
  lives: number;
  lock: number;
  rest: number;
  damage: number;
  armor: number;
  reload: number;
  repair: number;
  points: number;
  cone: number;
}

export const LEVELS: readonly Level[] = [
  {
    armor: 0.87,
    cone: 0.949,
    damage: 0.68,
    lives: 3,
    lock: 8,
    name: "CADET",
    points: 0.75,
    reload: 1.27,
    repair: 1,
    rest: 1.5,
    tip: "LONG CHASE · SOFT FIRE · SCORE ×0.75",
  },
  {
    armor: 1.05,
    cone: 0.974,
    damage: 1,
    lives: 3,
    lock: 4,
    name: "VETERAN",
    points: 1,
    reload: 0.97,
    repair: 0.48,
    rest: 3,
    tip: "4S CHASE · 3 PLANES · SCORE ×1",
  },
  {
    armor: 1.16,
    cone: 0.984,
    damage: 1.18,
    lives: 2,
    lock: 2.5,
    name: "DAREDEVIL",
    points: 1.5,
    reload: 0.79,
    repair: 0.26,
    rest: 4,
    tip: "2.5S CHASE · 2 PLANES · SCORE ×1.5",
  },
];

const pickOr = <T>(list: readonly T[], i: number, fallback: T) => list[i] ?? fallback;

const VETERAN: Level = {
  armor: 1.05,
  cone: 0.974,
  damage: 1,
  lives: 3,
  lock: 4,
  name: "VETERAN",
  points: 1,
  reload: 0.97,
  repair: 0.48,
  rest: 3,
  tip: "",
};

const HOUND: Kit = {
  armor: 120,
  damage: 9,
  gun: "Chattergun pair",
  heat: 4.35,
  name: "Rust Hound",
  paint: 0xf2_2c_13,
  role: "ALL-ROUNDER",
  shot: 0.086,
  speed: 66,
  trim: 0xff_bf_17,
  turn: 1.59,
};

export const levelAt = (i: number) => pickOr(LEVELS, i, LEVELS[1] ?? VETERAN);
export const kitAt = (i: number) => pickOr(HANGAR, i, HANGAR[0] ?? HOUND);

export interface PilotRole {
  tag: string;
  speed: number;
  hp: number;
  r: number;
  turn: number;
  scale: number;
  trail: number;
  color: string;
}

export const HUNTER = 0;
export const BOMBER = 1;
export const RAMMER = 2;
export const ACE = 3;

export const ROLES: readonly PilotRole[] = [
  {
    color: "#7cf2ee",
    hp: 96,
    r: 7.2,
    scale: 1.21,
    speed: 64,
    tag: "STRIKER",
    trail: 0x82_fa_fa,
    turn: 1.31,
  },
  {
    color: "#ffb82e",
    hp: 162,
    r: 10.6,
    scale: 1.27,
    speed: 45,
    tag: "LOBBER",
    trail: 0xff_b8_2e,
    turn: 0.86,
  },
  {
    color: "#ff705a",
    hp: 76,
    r: 6.6,
    scale: 1.23,
    speed: 67,
    tag: "BRUISER",
    trail: 0xff_51_39,
    turn: 1.32,
  },
  {
    color: "#ff9ffc",
    hp: 143,
    r: 7.5,
    scale: 1.24,
    speed: 76,
    tag: "ACE",
    trail: 0xfa_8e_ff,
    turn: 1.59,
  },
];

const HUNTER_ROLE: PilotRole = {
  color: "#7cf2ee",
  hp: 96,
  r: 7.2,
  scale: 1.21,
  speed: 64,
  tag: "STRIKER",
  trail: 0x82_fa_fa,
  turn: 1.31,
};

export const roleAt = (i: number) => pickOr(ROLES, i, HUNTER_ROLE);

export interface Contract {
  name: string;
  kind: string;
  color: string;
  brief: string;
  steps: readonly (readonly [title: string, goal: string])[];
}

export const CONTRACTS: readonly Contract[] = [
  {
    brief: "Break the patrol, silence the flak and tear the Dreadnought apart.",
    color: "#ffb328",
    kind: "RAID",
    name: "SKYLARK",
    steps: [
      ["THIN THE ESCORT", "Down all three escort flights"],
      ["SPIKE THE FLAK GUNS", "Knock out three gun batteries"],
      ["KILL THE ENGINES", "Blow all four Dreadnought engine pods"],
      ["GUT THE BOILER", "Destroy the exposed reactor"],
    ],
  },
];

export const PATROLS: readonly (readonly (readonly number[])[])[] = [
  [
    [HUNTER, BOMBER, RAMMER, HUNTER],
    [HUNTER, ACE, BOMBER],
    [HUNTER, ACE],
  ],
  [
    [HUNTER, BOMBER, RAMMER, HUNTER, HUNTER],
    [ACE, HUNTER, BOMBER, HUNTER],
    [HUNTER, ACE, RAMMER, HUNTER],
  ],
  [
    [HUNTER, BOMBER, RAMMER, HUNTER, ACE, HUNTER],
    [ACE, HUNTER, BOMBER, HUNTER, ACE],
    [HUNTER, ACE, RAMMER, BOMBER],
  ],
];
