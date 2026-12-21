import type * as THREE from "three";

export type FoeKind = "fighter" | "mine" | "turret" | "engine" | "core";

export const FOE_KINDS: readonly FoeKind[] = ["fighter", "mine", "turret", "engine", "core"];

export const kindAt = (i: number) => FOE_KINDS[i] ?? "fighter";

export const kindNamed = (name: string) => FOE_KINDS.find((k) => k === name) ?? "fighter";

/** A foe as one page sees it this frame: the host's own sim, or a guest's interpolated copy. */
export interface FoeView {
  id: string;
  kind: FoeKind;
  role: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
  yaw: number;
  pitch: number;
  bank: number;
  r: number;
  hp: number;
  max: number;
  stun: number;
  evade: number;
  ram: boolean;
  objective: boolean;
  leader: boolean;
  hidden: boolean;
  dist: number;
  dot: number;
  hurt: number;
}

export interface Shot {
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  life: number;
  damage: number;
  bad: boolean;
  flak: boolean;
  rocket: boolean;
  speed: number;
  aim: string | null;
  size: number;
  color: number;
  tip: number;
  cause: string;
  cosmetic: boolean;
  passed: boolean;
  foiled: boolean;
  side: number;
  tail: THREE.Vector3 | null;
  explodes: boolean;
}

export interface FxSink {
  blast: (p: THREE.Vector3, size: number, minor?: boolean) => void;
  smoke: (p: THREE.Vector3, r: number, hot?: boolean) => void;
  vapour: (p: THREE.Vector3, r: number) => void;
  ring: (p: THREE.Vector3, r: number, color: number) => void;
  spark: (p: THREE.Vector3, v: THREE.Vector3, color: number) => void;
  trail: (a: THREE.Vector3, b: THREE.Vector3, width: number, color: number, life?: number) => void;
  arc: (a: THREE.Vector3, b: THREE.Vector3) => void;
  flame: (p: THREE.Vector3, v: THREE.Vector3) => void;
}

export type HitKind = "gun" | "rocket" | "zap" | "fire" | "burn" | "hook" | "ram" | "mine";

export type Sound = (name: string, volume?: number, pan?: number) => void;

export const shot = (over: Partial<Shot> & Pick<Shot, "p" | "v">) =>
  ({
    age: 0,
    aim: null,
    bad: false,
    cause: "",
    color: 0xff_b6_29,
    cosmetic: false,
    damage: 0,
    explodes: false,
    flak: false,
    foiled: false,
    life: 1.29,
    passed: false,
    rocket: false,
    side: 0,
    size: 1,
    speed: over.v.length(),
    tail: null,
    tip: 0xff_ed_7d,
    ...over,
  }) satisfies Shot;
