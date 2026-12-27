import type { Vec } from "./constants.ts";

/** Rock a bare ship wears away in a second of digging (terrain units). */
export const NOISE_BARE_RATE = 150;

/** How long a bare ship digs, from silent to full. */
export const NOISE_BARE_S = 34;

/** No ship gets there faster than this, however much it cuts. */
export const NOISE_FASTEST_S = 13;

/** Loud: ships hear it on their maps, and the HUD says so. */
export const NOISE_LOUD = 0.5;

/** Digging stopped this long ago starts to be forgotten. */
export const NOISE_LINGER_MS = 1500;

/** Full to silent, once it is being forgotten. */
export const NOISE_CALM_S = 11;

/** Full noise holds this long while what heard it closes in. */
export const NOISE_HEARD_MS = 6000;

/** A ship's place, and how loud its digging is there. */
export interface Loud extends Vec {
  noise: number;
}

/** A living ship enemies can be sent after. */
export interface Quarry extends Loud {
  id: string;
}

const seemsOff = (from: Vec, ship: Loud) =>
  Math.hypot(ship.x - from.x, ship.y - from.y) - ship.noise * NOISE_PULL_PX;

/** The ship an enemy goes for: the nearest, but a loud one is worth a detour. */
export const seemsNearest = (ships: readonly Loud[], from: Vec) => {
  let best: Loud | null = null;

  for (const ship of ships) {
    if (!best || seemsOff(from, ship) < seemsOff(from, best)) {
      best = ship;
    }
  }

  return best;
};

const CALLER_PX = 2200;

/** The ship a rushing enemy goes for: its caller, however loud others are. */
export const callerOr = (ships: readonly Quarry[], from: Vec, caller: string) =>
  ships.find((s) => s.id === caller && Math.hypot(s.x - from.x, s.y - from.y) < CALLER_PX) ??
  seemsNearest(ships, from);

/** What is left of the noise once a swarm was called. */
export const NOISE_AFTER = 0.5;

/** A loud ship shows on maps this far off. */
export const NOISE_MAP_R = 7200;

/** Enemies treat a ship at full noise as this much nearer than it is. */
export const NOISE_PULL_PX = 700;

/** One ship calls no two swarms closer together than this. */
export const SWARM_GAP_MS = 14_000;

const LOUDNESS = 0.4;
const RATE_S = 0.8;
const QUIET_START = 0.4;
const QUIET_GROWTH = 0.4;
const LOUD_START = 0.6;
const LOUD_GROWTH = 1.2;
const DANGER_MAX = 2.6;
const ROUND_S = 600;
const SWARM_START = 5;
const SWARM_GROWTH = 7;

/** How loud one ship's digging is. */
export interface Noise {
  /** 0 silent, 1 heard by everything around. */
  level: number;
  /** Rock worn away a second, of late. */
  rate: number;
  cutAt: number;
  /** Heard: the level stays full until then. 0 when not. */
  heardUntil: number;
}

/** A silent ship's noise. */
export const newNoise = () => ({ cutAt: 0, heardUntil: 0, level: 0, rate: 0 }) satisfies Noise;

/** A ship wore `removed` rock away. */
export const addNoise = (n: Noise, removed: number, now: number) => {
  if (removed > 0) {
    n.rate += removed / RATE_S;
    n.cutAt = now;
  }
};

/** One frame of a ship's noise: it grows with the rock it cuts, fades once it
 *  stops, and at full it is heard. True on the frame that happens. */
export const settleNoise = (n: Noise, alive: boolean, now: number, dt: number) => {
  if (!alive) {
    Object.assign(n, newNoise());

    return false;
  }

  const pace = (n.rate / NOISE_BARE_RATE) ** LOUDNESS / NOISE_BARE_S;
  n.rate *= Math.exp(-dt / RATE_S);

  if (n.heardUntil > 0) {
    if (now >= n.heardUntil || n.heardUntil - now > NOISE_HEARD_MS) {
      n.heardUntil = 0;
      n.level = NOISE_AFTER;
    }

    return false;
  }

  if (now - n.cutAt > NOISE_LINGER_MS) {
    n.level = Math.max(0, n.level - dt / NOISE_CALM_S);

    return false;
  }

  n.level += Math.min(pace, 1 / NOISE_FASTEST_S) * dt;

  if (n.level >= 1) {
    n.level = 1;
    n.heardUntil = now + NOISE_HEARD_MS;

    return true;
  }

  return false;
};

/** How hard the host leans on a ship: a little more as the round goes on, and
 *  much more the louder it digs. Same scale as `arenaIntensity`. */
export const dangerOf = (noise: number, tSec: number) => {
  const late = Math.min(1, Math.max(0, tSec / ROUND_S));
  const quiet = QUIET_START + QUIET_GROWTH * late;

  return Math.min(DANGER_MAX, quiet + noise * (LOUD_START + LOUD_GROWTH * late));
};

/** Ships in the swarm that full noise brings. */
export const swarmSize = (tSec: number) =>
  Math.round(SWARM_START + SWARM_GROWTH * Math.min(1, Math.max(0, tSec / ROUND_S)));

/** Room a swarm waits for in a full arena. */
export const PACK_MIN = 5;

/** Who is owed a swarm. A ship at full noise is, until one comes for it or it
 *  goes silent, so a full arena puts a swarm off and does not cancel it. */
export class SwarmDebts {
  private readonly owed = new Set<string>();

  /** A swarm is due and there is no room for it. */
  waiting = false;

  /** The ships to send a swarm after now, with `room` for that many enemies.
   *  Those swarmed `lately` run up no new debt. */
  due(ships: readonly Quarry[], lately: ReadonlyMap<string, unknown>, room: number) {
    for (const { id, noise } of ships) {
      if (noise <= 0) {
        this.owed.delete(id);
      } else if (noise >= 1 && !lately.has(id)) {
        this.owed.add(id);
      }
    }

    const due = ships.filter((s) => this.owed.has(s.id));
    this.waiting = due.length > 0 && room < PACK_MIN;

    return this.waiting ? [] : due;
  }

  /** Its swarm came. */
  paid(id: string) {
    this.owed.delete(id);
  }

  clear() {
    this.owed.clear();
    this.waiting = false;
  }
}
