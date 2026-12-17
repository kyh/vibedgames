import { Interpolator, lerp } from "@vibedgames/multiplayer";
import type { Player } from "@vibedgames/multiplayer";

import { RIVAL_DELAY_MS, RIVAL_EXTRAPOLATE_MS } from "../shared/constants.ts";

export interface PacPose {
  x: number;
  z: number;
}

/** One report from a rival in the round. */
export interface PacSample extends PacPose {
  /** Server time (ms since the epoch) when the sender sent this report. */
  t: number;
  /** Bumped on every respawn or teleport: a new value never blends with the old. */
  spawn: number;
}

type PlayerStateField = NonNullable<Player["state"]>[string] | undefined;

const isFiniteNumber = (v: PlayerStateField): v is number => Number.isFinite(v);

/**
 * A player's latest report, or null while they are out of the round (title or
 * game-over screen) or have not reported a position yet. Only a player with a
 * report is a rival: an idle one must neither park a pac in the maze nor put
 * everyone else on race rules.
 */
export const readPacSample = (state: Player["state"]) => {
  if (state?.active !== true) {
    return null;
  }

  const { spawn, t, x, z } = state;

  if (!isFiniteNumber(t) || !isFiniteNumber(x) || !isFiniteNumber(z)) {
    return null;
  }

  return { spawn: isFiniteNumber(spawn) ? spawn : 0, t, x, z };
};

const clampToCell = (from: number, to: number) =>
  to > from ? Math.min(to, Math.ceil(from)) : Math.max(to, Math.floor(from));

/**
 * Blend two poses. Past the newest report (`alpha` above 1, a late update) a
 * pac is carried on only as far as the next cell centre: every step ends on
 * one, so going further would push it into the wall it stopped against.
 */
export const lerpPose = (a: PacPose, b: PacPose, alpha: number) => {
  const x = lerp(a.x, b.x, alpha);
  const z = lerp(a.z, b.z, alpha);

  return alpha <= 1 ? { x, z } : { x: clampToCell(b.x, x), z: clampToCell(b.z, z) };
};

export class PacTrack {
  private readonly interp = new Interpolator<PacPose>({
    delayMs: RIVAL_DELAY_MS,
    lerp: lerpPose,
    maxExtrapolateMs: RIVAL_EXTRAPOLATE_MS,
  });
  private spawn = Number.NaN;

  /**
   * Feed the sender's latest report. Call it every frame: a repeat is ignored.
   * Only a new spawn counter (a respawn or round restart) starts the track
   * over; a late burst after a hitch blends like any other report.
   */
  push(sample: PacSample, receivedAt?: number) {
    if (this.interp.latest !== undefined && sample.spawn !== this.spawn) {
      this.interp.clear();
    }

    this.spawn = sample.spawn;
    this.interp.push(sample.t, { x: sample.x, z: sample.z }, receivedAt);
  }

  /** Where to draw the pac now; undefined before its first report. */
  sample(localNow?: number) {
    return this.interp.sample(localNow);
  }
}
