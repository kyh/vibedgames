import type Phaser from "phaser";

import type { HeroDef } from "../data/heroes.ts";
import type { Enemy } from "../entities/enemy.ts";
import type { Player } from "../entities/player.ts";
import type { Grid } from "../sys/grid.ts";
import type { InputState } from "../sys/input.ts";
import type { DuelCard } from "./duel-card.ts";

export interface SceneHooks {
  /** Trauma, 0..1, for everyone here; a direction pushes the view along the blow. */
  shake: (power: number, dirX?: number, dirY?: number) => void;
  /** Trauma that fades with distance from the local player. */
  shakeAt: (x: number, y: number, power: number) => void;
  /** An enemy the players brought down, however it happened. */
  slain: (e: Enemy, dir?: number) => void;
  /** A burst of light that hurts everything hostile in it. */
  blast: (x: number, y: number, r: number, dmg: number, color: number) => void;
  /** A fresh map and its first calm. */
  openRun: () => void;
  updateHud: () => void;
  spawnPlayer: (hero: HeroDef, grid: Grid, x: number, y: number) => Player;
  playerDie: () => void;
  /** Dim the world and clear the HUD: the run is over. */
  mourn: () => void;
  simStep: (dt: number) => void;
  sampleInput: () => InputState;
  pinScale: () => number;
  trailerActive: () => boolean;
}

export interface SceneChrome {
  /** The duelists' corners; they stand empty outside a duel. */
  host: DuelCard;
  guest: DuelCard;
  comboText: Phaser.GameObjects.Text;
  fadeRect: Phaser.GameObjects.Rectangle;
}
