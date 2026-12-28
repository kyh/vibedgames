import { isPlaytestRequested, publishDiagnostics, publishTestHooks } from "@vibedgames/playtest";
import type { NetDiagnostics } from "@vibedgames/playtest";
import type { Skill } from "./upgrades.ts";

/** True when the playtest surface (hooks, manifest, rich senses) is live. */
export const PLAYTEST_SURFACE = import.meta.env.DEV || isPlaytestRequested();

/** Something near the ship, as a vector FROM the ship (screen axes: +dx right,
 *  +dy down), px. */
export interface Contact {
  kind: string;
  dx: number;
  dy: number;
  /** Centre-to-centre distance. */
  dist: number;
}

export interface Target extends Contact {
  /** Where to point the nose to hit it: the contact led by the shot's flight
   *  time, still relative to the ship. */
  aimDx: number;
  aimDy: number;
  /** Hull radius (an asteroid shrinks as it is chipped). */
  radius: number;
}

export interface Threat extends Contact {
  /** Free space between my hull and its hull; ≤ 0 is a collision. */
  gap: number;
  /** Closing speed along the line between us, px/s; positive = approaching. */
  closing: number;
}

export interface Diagnostics {
  frame: number;
  /** Points earned this run, the objective metric. Never drops, so
   *  `after > before` is a sound progression assertion. */
  score: number;
  /** Always false: starfall is endless (death respawns, a run never "ends"). */
  complete: boolean;
  player: { x: number; y: number; speed: number };
  /** Live hostiles: enemies + asteroids in the local world. */
  entities: number;
  /** My live beams — lets a bot assert an input path actually fires
   *  (qa-005: held SPACE must autofire with no pointer down). */
  beams: number;
  /** BEACON arena event (dir-004): null between events. One small allocation
   *  per frame WHILE a beacon is live (~48s per ~180s) — the QA-probe value of
   *  phase/controller visibility outweighs the contract's no-alloc lean. */
  beacon: {
    x: number;
    y: number;
    phase: "charge" | "active";
    controllerId: string | null;
    contested: boolean;
  } | null;
  alive: boolean;
  /** ms until the ship respawns; 0 while alive. */
  respawnInMs: number;
  /** Respawn invulnerability: nothing can hurt the ship. */
  invulnerable: boolean;
  /** Shield is the health bar: 0 = the next hit kills. */
  shield: number;
  shieldMax: number;
  /** Skills bought this round. */
  skills: Skill[];
  weapon: string;
  firing: boolean;
  /** Degrees between the nose and the led aim line to `target`; 0 = dead on. */
  aimErrorDeg: number;
  /** What to shoot: the nearest enemy when one is close, else the nearest rock. */
  target: Target | null;
  /** Nearest things that hurt on contact, tightest gap first. */
  threats: Threat[];
  /** Nearest pickups: ore, weapons, shield mods, boosters. */
  pickups: Contact[];
  /** Nearest face of the fixed rock (it blocks and can be cut), or null. */
  rock: Contact | null;
  /** Pieces of ore aboard. */
  ore: number;
  /** How loud my digging is, 0 to 1. At 1 a swarm comes for me; it fades when
   *  I stop digging. */
  noise: number;
  /** The nearest shop (inside its rim nothing can hurt you), or null. */
  shop: Contact | null;
  /** In a shop: guns are off, and `buyable` can be bought. */
  docked: boolean;
  /** Skills the ore aboard pays for, open to this ship now. */
  buyable: Skill[];
  /** Distance from the ship to each arena wall. */
  walls: { left: number; right: number; up: number; down: number };
  /** Viewport in CSS px and camera zoom: the ship sits at its centre, so a
   *  relative vector maps to a pointer position through these. */
  view: { w: number; h: number; zoom: number };
  /** Online: my ship and every other living ship as this page drew it this frame. */
  net: NetDiagnostics | null;
}

export const diag: Diagnostics = {
  aimErrorDeg: 0,
  alive: false,
  beacon: null,
  beams: 0,
  buyable: [],
  complete: false,
  docked: false,
  entities: 0,
  firing: false,
  frame: 0,
  invulnerable: false,
  net: null,
  noise: 0,
  ore: 0,
  pickups: [],
  player: { speed: 0, x: 0, y: 0 },
  respawnInMs: 0,
  rock: null,
  score: 0,
  shield: 0,
  shieldMax: 0,
  shop: null,
  target: null,
  threats: [],
  skills: [],
  view: { h: 0, w: 0, zoom: 1 },
  walls: { down: 0, left: 0, right: 0, up: 0 },
  weapon: "",
};

export const installTestHooks = (hooks: {
  activePlay: () => void;
  /** Reseed the gameplay stream and restart as a fresh offline solo run. */
  restart: (seed: number) => void;
  /** Offline-only real freeze (see header). No-op while online. */
  setPaused: (paused: boolean) => void;
}) => {
  publishDiagnostics(() => diag);

  if (!PLAYTEST_SURFACE) {
    return;
  }

  publishTestHooks({
    seed(seed: number) {
      hooks.restart(seed);
    },
    setPausedForScreenshot(paused: boolean) {
      hooks.setPaused(paused);
    },
    setState(name: string) {
      const applies = name === "active-play";

      if (applies) {
        hooks.activePlay();
      }

      return applies ? { state: name } : undefined;
    },
  });
};
