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
    gun: "Twin chatterguns",
    heat: 4.35,
    name: "Rust Hound",
    paint: 0xf2_2c_13,
    role: "FIGHTER",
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
    name: "Hornet Mk II",
    paint: 0xff_b9_08,
    role: "INTERCEPTOR",
    shot: 0.052,
    speed: 79,
    trim: 0xf1_39_15,
    turn: 1.87,
  },
  {
    armor: 160,
    damage: 19,
    gun: "Twin thumpers",
    heat: 13,
    name: "Boarhide",
    paint: 0x00_b9_b2,
    role: "HEAVY",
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
    color: "#ffc032",
    cos: 0.768,
    name: "SWARM",
    range: 570,
    tip: "6 GUIDED ROCKETS",
    title: "Rocket swarm",
    wait: 4.8,
  },
  {
    color: "#68e6ff",
    cos: 0.89,
    name: "TESLA",
    range: 342,
    tip: "CHAIN STUN  /  340 M",
    title: "Tesla cannon",
    wait: 5.4,
  },
  {
    color: "#ff7640",
    cos: 0.925,
    name: "FIRE",
    range: 129,
    tip: "BURN CONE  /  130 M",
    title: "Flamethrower",
    wait: 3.85,
  },
  {
    color: "#91ffa7",
    cos: 0.906,
    name: "HOOK",
    range: 360,
    tip: "REEL IN  /  360 M",
    title: "Magnetic harpoon",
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
    name: "ROOKIE",
    points: 0.75,
    reload: 1.27,
    repair: 1,
    rest: 1.5,
    tip: "8s pursuit  /  Light fire  /  ×0.75",
  },
  {
    armor: 1.05,
    cone: 0.974,
    damage: 1,
    lives: 3,
    lock: 4,
    name: "RAIDER",
    points: 1,
    reload: 0.97,
    repair: 0.48,
    rest: 3,
    tip: "4s pursuit  /  3 planes  /  ×1.0",
  },
  {
    armor: 1.16,
    cone: 0.984,
    damage: 1.18,
    lives: 2,
    lock: 2.5,
    name: "ACE",
    points: 1.5,
    reload: 0.79,
    repair: 0.26,
    rest: 4,
    tip: "2.5s pursuit  /  2 planes  /  ×1.5",
  },
];

const pickOr = <T>(list: readonly T[], i: number, fallback: T) => list[i] ?? fallback;

const RAIDER: Level = {
  armor: 1.05,
  cone: 0.974,
  damage: 1,
  lives: 3,
  lock: 4,
  name: "RAIDER",
  points: 1,
  reload: 0.97,
  repair: 0.48,
  rest: 3,
  tip: "",
};

const JACKAL: Kit = {
  armor: 120,
  damage: 9,
  gun: "Twin chatterguns",
  heat: 4.35,
  name: "Rust Hound",
  paint: 0xf2_2c_13,
  role: "FIGHTER",
  shot: 0.086,
  speed: 66,
  trim: 0xff_bf_17,
  turn: 1.59,
};

export const levelAt = (i: number) => pickOr(LEVELS, i, LEVELS[1] ?? RAIDER);
export const kitAt = (i: number) => pickOr(HANGAR, i, HANGAR[0] ?? JACKAL);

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
    name: "IRON GALE",
    steps: [
      ["SCATTER THE PATROL", "Clear all three patrol waves"],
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
    [HUNTER, ACE, RAMMER],
  ],
  [
    [HUNTER, BOMBER, RAMMER, HUNTER, ACE, HUNTER],
    [ACE, HUNTER, BOMBER, HUNTER, ACE],
    [HUNTER, ACE, RAMMER, BOMBER],
  ],
];
