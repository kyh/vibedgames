import type Phaser from "phaser";

import type { Interpolator } from "@vibedgames/multiplayer";

import type { Relic } from "../data/relics.ts";
import type { Boss } from "../entities/boss.ts";
import type { Enemy } from "../entities/enemy.ts";
import type { Player } from "../entities/player.ts";
import type { ProjPose } from "../net/interp.ts";
import type { BossPose, EnemyPose, PlayerPose, ProjKind } from "../net/snapshot.ts";
import type { BurstKind } from "../render/bursts.ts";
import type { FallKind, Spawn } from "../sys/director.ts";
import { Grid } from "../sys/grid.ts";
import type { Spot } from "../sys/world.ts";

export interface Arrow {
  id: number;
  spr: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
}

/** What a hero's shot looks like: a thrown flame, or a swing's crescent of light. */
export type ShotLook = "shot" | "crescent";

export interface Shot {
  id: number;
  look: ShotLook;
  spr: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  owner: Player | null;
  hit: Set<Enemy>;
  hitP: Set<Player>;
  hitBoss: boolean;
}

export interface Hazard {
  id: number;
  spr: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  vx: number;
  life: number;
  dmg: number;
  hitPlayer: boolean;
}

/** The shrine's spring: one drink each calm. */
export interface Fountain extends Spot {
  used: boolean;
  g: Phaser.GameObjects.Container;
}

export interface MerchantItem extends Spot {
  relic: Relic;
  price: number;
  bought: boolean;
  g: Phaser.GameObjects.Container;
}

/** A tear in the dark that lets one enemy through when its time is up. */
export interface Rift {
  id: number;
  spr: Phaser.GameObjects.Sprite;
  spawn: Spawn;
  left: number;
}

export type PickupKind = "shard" | "heart";

/** Loot loose in the world: it falls, rolls, and runs to whoever comes near. */
export interface Pickup extends Spot {
  id: number;
  spr: Phaser.GameObjects.Sprite;
  kind: PickupKind;
  vx: number;
  vy: number;
  age: number;
}

/** A piece of the moon on its way down, then the cache it leaves in the crater. */
export interface Moonfall extends Spot {
  id: number;
  spr: Phaser.GameObjects.Sprite;
  /** The ring on the ground it is falling toward. */
  mark: Phaser.GameObjects.Sprite | null;
  markId: number;
  fall: FallKind;
  landed: boolean;
  /** Seconds until it lands, or until the cache burns out. */
  left: number;
}

/** Lightning on its way: it strikes whoever stands on the mark, friend or foe. */
export interface Bolt extends Spot {
  id: number;
  /** Whose boss called it; 0 for a storm. */
  biome: number;
  dmg: number;
  spr: Phaser.GameObjects.Sprite;
  left: number;
}

/** The vigil's lantern, and how full it is, 0..1. */
export interface Beacon extends Spot {
  id: number;
  spr: Phaser.GameObjects.Sprite;
  fill: number;
}

/** A moment everyone should see: it rides the wire just long enough to be noticed once. */
export interface Burst extends Spot {
  id: number;
  kind: BurstKind;
  r: number;
  left: number;
}

export interface Puppet<V, P> {
  view: V;
  interp: Interpolator<P>;
  prev: P | null;
  born: number;
  seen: number;
  gone: number | null;
  hushUntil: number;
}

export interface ProjPuppet {
  spr: Phaser.GameObjects.Sprite;
  kind: ProjKind;
  pose: ProjPose | null;
  interp: Interpolator<ProjPose>;
  born: number;
  seen: number;
  gone: number | null;
}

export interface SnapPlayer extends PlayerPose {
  id: string;
  hero: string;
}

export interface GuestRoomView {
  players: SnapPlayer[];
  enemyPuppets: Map<number, Puppet<Enemy, EnemyPose>>;
  bossPuppet: Puppet<Boss, BossPose> | undefined;
  proj: Map<number, ProjPuppet>;
  progressT: number;
  snapT: number;
}

export interface RoomState {
  grid: Grid;
  seq: number;
  dirty: boolean;
  enemies: Enemy[];
  boss: Boss | null;
  arrows: Arrow[];
  shots: Shot[];
  hazards: Hazard[];
  rifts: Rift[];
  pickups: Pickup[];
  moonfalls: Moonfall[];
  bolts: Bolt[];
  beacon: Beacon | null;
  bursts: Burst[];
  fountain: Fountain | null;
  merchantItems: MerchantItem[];
  roomSpawn: Spot;
  vsSpawns: Spot[];
  deadTimers: WeakMap<Enemy, number>;
  enemyIds: WeakMap<Enemy, number>;
  nextEnemyId: number;
  nextProjId: number;
  bossAnnounced: boolean;
  guest: GuestRoomView;
}

export const newGuestRoomView: () => GuestRoomView = () => ({
  bossPuppet: undefined,
  enemyPuppets: new Map(),
  players: [],
  progressT: -1,
  proj: new Map(),
  snapT: -1,
});

export const projId = (room: RoomState) => {
  const id = room.nextProjId;
  room.nextProjId += 1;

  return id;
};

/** An enemy's wire id, allocated on first use and stable for its life. */
export const enemyId = (room: RoomState, e: Enemy) => {
  let id = room.enemyIds.get(e);

  if (id === undefined) {
    id = room.nextEnemyId;
    room.nextEnemyId += 1;
    room.enemyIds.set(e, id);
  }

  return id;
};

export const newRoomState: () => RoomState = () => ({
  arrows: [],
  beacon: null,
  bolts: [],
  boss: null,
  bossAnnounced: false,
  bursts: [],
  deadTimers: new WeakMap(),
  dirty: false,
  enemies: [],
  enemyIds: new WeakMap(),
  fountain: null,
  grid: new Grid(),
  guest: newGuestRoomView(),
  hazards: [],
  merchantItems: [],
  moonfalls: [],
  nextEnemyId: 1,
  nextProjId: 1,
  pickups: [],
  rifts: [],
  roomSpawn: { x: 0, y: 0 },
  seq: 0,
  shots: [],
  vsSpawns: [],
});
