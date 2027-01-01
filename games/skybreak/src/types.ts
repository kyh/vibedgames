export const heroes = ["kiro", "bao", "yuna", "kage"] as const;

export type Hero = (typeof heroes)[number];

export type Stage = "summit" | "dusk" | "moon";

export type Mode = "solo" | "local" | "training" | "online";

export type Level = "easy" | "normal" | "hard";

export type Player = 0 | 1;

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  attack: boolean;
  special: boolean;
  dodge: boolean;
  shield: boolean;
  grab: boolean;
  smash: boolean;
}

export const neutral: Input = {
  attack: false,
  dodge: false,
  down: false,
  grab: false,
  jump: false,
  left: false,
  right: false,
  shield: false,
  smash: false,
  special: false,
  up: false,
};

export type Action =
  | "idle"
  | "run"
  | "jump"
  | "fall"
  | "hurt"
  | "dodge"
  | "shield"
  | "grab"
  | "smash"
  | "attack"
  | "up"
  | "down"
  | "special"
  | "recovery"
  | "ko";

/** Position tracks the fighter’s feet in pixels. Velocity is in pixels per frame. */
export interface Fighter {
  hero: Hero;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  action: Action;
  frame: number;
  damage: number;
  stocks: number;
  invuln: number;
  specialCooldown: number;
  dodgeCooldown: number;
  guard: number;
  guardDelay: number;
  smashDir: -1 | 0 | 1;
  fastFall: boolean;
  jumpCut: boolean;
  respawnHeld: boolean;
  queuedAttack: number;
  canRecover: boolean;
  jumps: number;
  coyote: number;
  stun: number;
  hit: boolean;
  held: number;
  queued: Action | null;
  buffer: number;
}

export interface Platform {
  x: number;
  y: number;
  w: number;
}

export const stages: Record<Stage, Platform[]> = {
  dusk: [
    { w: 930, x: 175, y: 554 },
    { w: 208, x: 536, y: 338 },
  ],
  moon: [
    { w: 840, x: 220, y: 570 },
    { w: 205, x: 150, y: 408 },
    { w: 205, x: 925, y: 408 },
    { w: 220, x: 530, y: 272 },
  ],
  summit: [
    { w: 876, x: 202, y: 552 },
    { w: 215, x: 190, y: 380 },
    { w: 215, x: 875, y: 380 },
  ],
};

export interface CombatEvent {
  type:
    | "hit"
    | "special"
    | "swing"
    | "jump"
    | "land"
    | "ko"
    | "respawn"
    | "dodge"
    | "recovery"
    | "block"
    | "break"
    | "grab"
    | "smash";
  x: number;
  y: number;
  player: Player;
  dir: number;
  power?: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  player: Player;
}

export interface Match {
  fighters: [Fighter, Fighter];
  stage: Stage;
  tick: number;
  remaining: number;
  training: boolean;
  winner: Player | "draw" | null;
  events: CombatEvent[];
  shots: Projectile[];
  freeze: number;
}
