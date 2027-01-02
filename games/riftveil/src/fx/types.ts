import type * as T from "three";
import type { Spell } from "../heroes.ts";
import type { Zone } from "../state.ts";

/** One effect in the scene. The stage reuses it: `update` false means it is over and may be taken again. */
export interface Effect {
  object: T.Object3D;
  /** Called once a frame with the seconds since the last. Return false once nothing is left to see. */
  update: (dt: number) => boolean;
}

/** A system every effect writes into: one draw call for the whole match, such as all sparks. */
export interface Shared {
  object: T.Object3D;
  update: (dt: number) => void;
  clear: () => void;
}

/** The floor as broken stone has to match it. */
export interface Floor {
  /** GLSL for `vec3 paving(vec2 p)`: the color of the paving `p` metres (x, z) from the middle. */
  paint: string;
  /** What that code reads. */
  uniforms: Record<string, T.IUniform>;
  /** The stone inside, where a slab is torn, and its dust. */
  raw: T.Color;
}

/** Uniforms every shader of the stage shares, under these names. */
export interface StageUniforms extends Record<string, T.IUniform> {
  now: T.IUniform<number>;
  ground: T.IUniform<number>;
  sun: T.IUniform<T.Vector3>;
  sunlight: T.IUniform<T.Color>;
  sky: T.IUniform<T.Color>;
  noise: T.IUniform<T.Texture>;
  /** The camera, and the chest of the fighter it follows, or the camera again when there is none. */
  eye: T.IUniform<T.Vector3>;
  watched: T.IUniform<T.Vector3>;
}

/** A fighter as the effects see it: live positions in the world, written into `out`. */
export interface Body {
  /** Seat in the match. */
  index: number;
  /** The posed character, for effects that paint its skin. */
  model: T.Object3D;
  /** The ground under the fighter, at y 0 also while it is in the air. */
  foot: (out: T.Vector3) => T.Vector3;
  chest: (out: T.Vector3) => T.Vector3;
  head: (out: T.Vector3) => T.Vector3;
  hand: (side: "left" | "right", out: T.Vector3) => T.Vector3;
  /** Where the fighter aims, on the ground plane. */
  forward: (out: T.Vector3) => T.Vector3;
  alive: boolean;
}

/** What every effect may use. One per match. */
export interface Stage {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  /** The system asks for less motion: no shake, no flashes, calmer particles. */
  reduced: boolean;
  /** Phones and slow machines: about half the particles. */
  low: boolean;
  /** Direction to the sun, and its light and the sky's on dust and smoke. */
  sun: T.Vector3;
  sunlight: T.Color;
  sky: T.Color;
  /** Seat this screen follows, or -1. Blows to it stay clear of the camera. */
  local: number;
  /** Seconds since the match was opened. */
  now: number;
  /** Radius of the floor that is left. Nothing may lie on the ground beyond it. */
  ground: T.IUniform<number>;
  floor: Floor;
  uniforms: StageUniforms;
  /** The one system kept under `key`, made on first use. */
  share: <S extends Shared>(key: string, make: (stage: Stage) => S) => S;
  /** The effect kept under `key`, or a new one. It is in the scene and updated until it ends. */
  take: <E extends Effect>(key: string, make: (stage: Stage) => E) => E;
  /** Real light for this frame; the brightest few win. */
  shine: (glow: {
    color: T.Color;
    distance: number;
    intensity: number;
    position: T.Vector3;
  }) => void;
  /** Shakes the camera, less the further away. 1 is a meteor at the player's feet. */
  shake: (at: T.Vector3, power: number) => void;
  /** Bends the picture in a ring that runs out from a blast, and blurs it outwards for a moment. */
  shock: (at: T.Vector3, power?: number) => void;
  /** Bends the picture around a mass. Ask again every frame. */
  lens: (at: T.Vector3, radius: number, power: number) => void;
  /** Reddens the edges of this screen, 0 to 1, for a blow to the fighter it follows. */
  wound: (power: number) => void;
  /** The fighter in a seat. */
  body: (index: number) => Body;
}

/** A spell from key press to release. */
export interface Cast {
  spell: Spell;
  body: Body;
  /** The caster's feet as the cast began, or as it was released. */
  from: T.Vector3;
  /** The point on the ground the player picked. */
  aim: T.Vector3;
  /** Unit vector from `from` towards `aim`, on the ground. */
  way: T.Vector3;
  /** Seconds the aura it puts on lasts, 0 for a spell without one. */
  seconds: number;
}

/** Something a spell left in the arena. The effect lives as long as the zone does, and then ends itself. */
export interface ZoneView {
  /** Called every frame while the zone exists. */
  update: (zone: Zone, dt: number) => void;
  /** Called once when it is gone. What it drew must die away by itself. */
  end: () => void;
}

export interface Strike {
  at: T.Vector3;
  way: T.Vector3;
  radius: number;
  body: Body;
}

export interface Hit {
  /** Where on the victim. */
  at: T.Vector3;
  /** Direction of the blow, on the ground. */
  way: T.Vector3;
  /** 0 a scratch, 1 the heaviest blow in the game. */
  force: number;
  victim: Body;
  color: T.Color;
}

export interface BoltView {
  /** Called every frame with the bolt's place, its direction and the seconds it has flown. */
  update: (at: T.Vector3, way: T.Vector3, age: number, dt: number) => void;
  /** It struck something, or ran out of reach when `at` is undefined. */
  end: (at?: T.Vector3) => void;
}

/** How one ability looks. Leave out what it does not need. */
export interface SpellFx {
  /** The cast begins; `spell.windup` seconds until `release`. */
  windup?: (stage: Stage, cast: Cast) => void;
  /** The spell takes hold. For a dodge, the moment it starts. */
  release?: (stage: Stage, cast: Cast) => void;
  /** A zone appeared. */
  zone?: (stage: Stage, zone: Zone) => ZoneView;
  /** The spell strikes an area: a meteor lands, a field ticks. */
  strike?: (stage: Stage, strike: Strike) => void;
  /** A bolt left the hand. */
  bolt?: (stage: Stage, body: Body) => BoltView;
  /** It wounds a fighter. Left out: the shared hit for the spell's color. */
  hit?: (stage: Stage, hit: Hit) => void;
  /** Takes every effect once, so its shaders are ready before the match starts. */
  warm?: (stage: Stage) => void;
}
