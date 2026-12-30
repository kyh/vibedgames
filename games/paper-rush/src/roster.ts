import type { Court } from "./map.ts";
import { BASE_Z } from "./map.ts";

export type Hero = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export const heroIds: Hero[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export type Team = 0 | 1;

export interface Point {
  x: number;
  y: number;
  z: number;
}

export interface Input {
  forward: number;
  right: number;
  yaw: number;
  pitch: number;
  fire: boolean;
  jump: boolean;
  reload: boolean;
  shift: boolean;
  ability: boolean;
}

interface Loadout {
  name: string;
  hp: number;
  speed: number;
  ammo: number;
  reload: number;
  interval: number;
  shift: number;
  ability: number;
  pellets: number;
  damage: number;
}

export const heroes: [
  Loadout,
  Loadout,
  Loadout,
  Loadout,
  Loadout,
  Loadout,
  Loadout,
  Loadout,
  Loadout,
  Loadout,
] = [
  {
    ability: 7,
    ammo: 28,
    damage: 16,
    hp: 175,
    interval: 0.083,
    name: "Kite",
    pellets: 1,
    reload: 1.25,
    shift: 4,
    speed: 8.2,
  },
  {
    ability: 7,
    ammo: 7,
    damage: 12,
    hp: 275,
    interval: 0.68,
    name: "Rook",
    pellets: 10,
    reload: 1.55,
    shift: 9,
    speed: 6.2,
  },
  {
    ability: 8,
    ammo: 14,
    damage: 42,
    hp: 200,
    interval: 0.27,
    name: "Bloom",
    pellets: 1,
    reload: 1.1,
    shift: 5,
    speed: 7.3,
  },
  {
    ability: 8,
    ammo: 36,
    damage: 12,
    hp: 165,
    interval: 0.066,
    name: "Vex",
    pellets: 1,
    reload: 1.15,
    shift: 5,
    speed: 8.5,
  },
  {
    ability: 10,
    ammo: 10,
    damage: 56,
    hp: 295,
    interval: 0.39,
    name: "Flint",
    pellets: 1,
    reload: 1.65,
    shift: 6,
    speed: 6.1,
  },
  {
    ability: 11,
    ammo: 30,
    damage: 20,
    hp: 195,
    interval: 0.066,
    name: "Pulse",
    pellets: 1,
    reload: 1.45,
    shift: 8,
    speed: 7.2,
  },
  {
    ability: 10,
    ammo: 6,
    damage: 106,
    hp: 160,
    interval: 0.78,
    name: "Wisp",
    pellets: 1,
    reload: 1.5,
    shift: 5,
    speed: 7.4,
  },
  {
    ability: 8,
    ammo: 24,
    damage: 18,
    hp: 180,
    interval: 0.099,
    name: "Volt",
    pellets: 1,
    reload: 1.35,
    shift: 7,
    speed: 8,
  },
  {
    ability: 9,
    ammo: 9,
    damage: 7,
    hp: 260,
    interval: 0.52,
    name: "Tide",
    pellets: 14,
    reload: 1.6,
    shift: 7,
    speed: 6.5,
  },
  {
    ability: 7,
    ammo: 16,
    damage: 33,
    hp: 210,
    interval: 0.21,
    name: "Sol",
    pellets: 1,
    reload: 1.3,
    shift: 10,
    speed: 7.1,
  },
];

export interface Flag extends Point {
  team: Team;
  carrier: number | null;
  home: boolean;
  returnIn: number;
}

export interface Pack {
  x: number;
  z: number;
  cooldown: number;
}

export interface Blade extends Point {
  vx: number;
  vy: number;
  vz: number;
  owner: number;
  returning: boolean;
  age: number;
  target: number | null;
  hit: Set<number>;
}

export type SimEvent =
  | { type: "shot"; actor: number; from: Point; to: Point[] }
  | { type: "hit"; actor: number; target: number; amount: number; head: boolean; point: Point }
  | { type: "link"; actor: number; from: Point; to: Point }
  | { type: "kill"; actor: number; target: number }
  | { type: "heal"; actor: number; target: number; amount: number }
  | { type: "cast"; actor: number; slot: "shift" | "ability" }
  | {
      type: "flag";
      team: Team;
      actor: number | null;
      action: "take" | "return" | "drop" | "capture";
    }
  | { type: "jump" | "reload" | "respawn"; actor: number };

export const base = (team: Team) => ({ x: 0, y: 0, z: team === 0 ? BASE_Z : -BASE_Z });

export const newFlag: (team: Team) => Flag = (team) => ({
  ...base(team),
  carrier: null,
  home: true,
  returnIn: 0,
  team,
});

export class Actor {
  readonly id: number;
  readonly hero: Hero;
  readonly team: Team;
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  yaw = 0;
  pitch = 0;
  grounded = true;
  hp = 0;
  ammo = 0;
  reload = 0;
  fire = 0;
  shift = 0;
  ability = 0;
  shield = 0;
  dash = 0;
  haste = 0;
  slow = 0;
  boost = 0;
  burst = 0;
  readonly rammed = new Set<number>();
  respawn = 0;
  invulnerable = 0;
  kills = 0;
  deaths = 0;
  captures = 0;
  lastHit = 0;
  pushX = 0;
  pushZ = 0;

  constructor(id: number, hero: Hero) {
    this.id = id;
    this.hero = hero;
    this.team = id < 3 ? 0 : 1;
    const role = heroes[hero];
    this.hp = role.hp;
    this.ammo = role.ammo;

    if (id % 3 !== 0) {
      this.x = id % 3 === 1 ? -2.6 : 2.6;
    }

    this.z = this.team === 0 ? 21 : -21;
    this.yaw = this.team === 0 ? 0 : Math.PI;
  }

  revive() {
    const { kills, deaths, captures } = this;
    Object.assign(this, new Actor(this.id, this.hero), {
      captures,
      deaths,
      invulnerable: 1.65,
      kills,
    });
  }
}

export interface World {
  readonly court: Court;
  actors: Actor[];
  flags: [Flag, Flag];
  events: SimEvent[];
  blades: Blade[];
  packs: Pack[];
  random: () => number;
  elapsed: number;
  remaining: number;
}
