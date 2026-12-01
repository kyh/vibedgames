import type Phaser from "phaser";

import type { HeroDef } from "../data/heroes.ts";
import type { Player } from "../entities/player.ts";
import type { Grid } from "../sys/grid.ts";
import type { InputState } from "../sys/input.ts";

export interface SceneHooks {
  shake: (duration: number, intensity: number) => void;
  updateHud: () => void;
  spawnPlayer: (hero: HeroDef, grid: Grid, x: number, y: number) => Player;
  playerDie: () => void;
  simStep: (dt: number) => void;
  sampleInput: () => InputState;
  pinScale: () => number;
  trailerActive: () => boolean;
}

export interface SceneChrome {
  heartsText: Phaser.GameObjects.Text;
  infoText: Phaser.GameObjects.Text;
  comboText: Phaser.GameObjects.Text;
  fadeRect: Phaser.GameObjects.Rectangle;
}
