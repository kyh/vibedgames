import type { CarView } from "../net/pose";
import type { Shot } from "../sim/shots";

/** One car as it was drawn on one frame. */
export interface TapeCar {
  key: string;
  x: number;
  z: number;
  swing: number;
  flash: number;
  view: CarView;
}

/** Everything a frame needs to be drawn again: `t` on the scene's clock, `seconds` into the round. */
export interface TapeFrame {
  t: number;
  seconds: number;
  cars: readonly TapeCar[];
  shots: readonly Shot[];
  /** The power cubes on the board. */
  cubes: readonly number[];
}

interface Cue {
  t: number;
  run: () => void;
}

/** Seconds of play the tape holds. */
export const TAPE_SECONDS = 6;
/** Frames a second the tape keeps: playback eases between them. */
export const TAPE_HZ = 30;

/** A replay opens this long before the blow it is about and runs no longer than the second number. */
export const REEL_LEAD = 0.9;
export const REEL_MOST = 3.4;

/** The blow itself plays at this rate, from the first number of seconds before it to the second after. */
export const SLOW_RATE = 0.35;
export const SLOW_BEFORE = 0.1;
export const SLOW_AFTER = 0.26;
const LEAST = 0.6;

/** The last few seconds of a round as drawn, and the effects that went off in them. */
export class Tape {
  readonly frames: TapeFrame[] = [];
  readonly cues: Cue[] = [];

  record(frame: TapeFrame) {
    const { cues, frames } = this;
    frames.push(frame);
    const oldest = frame.t - TAPE_SECONDS;
    let stale = 0;

    while ((frames[stale]?.t ?? oldest) < oldest) {
      stale += 1;
    }

    frames.splice(0, stale);
    stale = 0;

    while ((cues[stale]?.t ?? oldest) < oldest) {
      stale += 1;
    }

    cues.splice(0, stale);
  }

  /** An effect that went off at `t`, to be set off again when a replay passes it. */
  cue(t: number, run: () => void) {
    this.cues.push({ run, t });
  }

  /** When the last frame was taken, or a time long gone if there is none. */
  get last() {
    return this.frames.at(-1)?.t ?? Number.NEGATIVE_INFINITY;
  }

  clear() {
    this.frames.length = 0;
    this.cues.length = 0;
  }
}

/** A stretch of tape being played back: `at` is where it has got to, on the tape's clock. */
export interface Reel {
  frames: readonly TapeFrame[];
  cues: readonly Cue[];
  from: number;
  to: number;
  /** The blow the replay is about. */
  focus: number;
  at: number;
  /** Seconds it is holding still for. */
  hold: number;
  /** The next cue to set off. */
  next: number;
  /** The frame at or before `at`. */
  frame: number;
  /** The car credited with the knock-off, or "". */
  by: string;
}

/** What a replay is about: the last blow the car took, when it went over the edge, and who gets the credit. */
export interface Fall {
  hitAt: number;
  fellAt: number;
  by: string;
}

/**
 * The replay of a knock-off: the tape from just before the blow that did it to
 * its end, or from just before the car went over if no blow is recent enough to
 * show. Null if the tape is too short to be worth showing.
 */
export const cutReel: (tape: Tape, fall: Fall) => Reel | null = (tape, fall) => {
  const frames = [...tape.frames];
  const [first] = frames;
  const last = frames.at(-1);

  if (!first || !last || last.t - first.t < LEAST) {
    return null;
  }

  const earliest = Math.max(first.t, last.t - REEL_MOST);
  const shown = (t: number) => t >= earliest && t < last.t;
  const fellAt = shown(fall.fellAt) ? fall.fellAt : last.t - LEAST;
  const focus = shown(fall.hitAt) ? fall.hitAt : fellAt;
  const from = Math.max(earliest, focus - REEL_LEAD);
  const cues = tape.cues.filter((cue) => cue.t >= from);

  return {
    at: from,
    by: fall.by,
    cues,
    focus: Math.max(focus, from),
    frame: Math.max(
      0,
      frames.findIndex((frame) => frame.t > from) - 1,
    ),
    frames,
    from,
    hold: 0,
    next: 0,
    to: last.t,
  };
};

/** How fast the reel runs where it is: slow through the blow, as played either side of it. */
export const reelRate = (reel: Reel) =>
  reel.at > reel.focus - SLOW_BEFORE && reel.at < reel.focus + SLOW_AFTER ? SLOW_RATE : 1;

/**
 * Run the reel on by `dt` seconds of the viewer's time and set off the effects
 * it passes. Gives back the seconds of tape that went by; the reel is over once
 * `at` reaches `to`.
 */
export const wind = (reel: Reel, dt: number) => {
  if (reel.hold > 0) {
    reel.hold = Math.max(0, reel.hold - dt);

    return 0;
  }

  const step = Math.min(dt * reelRate(reel), reel.to - reel.at);
  reel.at += step;

  while ((reel.frames[reel.frame + 1]?.t ?? Number.POSITIVE_INFINITY) <= reel.at) {
    reel.frame += 1;
  }

  for (let cue = reel.cues[reel.next]; cue && cue.t <= reel.at; cue = reel.cues[reel.next]) {
    reel.next += 1;
    cue.run();
  }

  return step;
};

const turn = (from: number, to: number, k: number) => {
  const full = Math.PI * 2;
  const gap = ((((to - from) % full) + full + Math.PI) % full) - Math.PI;

  return from + gap * k;
};

const mix = (from: number, to: number, k: number) => from + (to - from) * k;

type Quat = CarView["q"];

const spin: (from: Quat, to: Quat, k: number) => Quat = (from, to, k) => {
  const dot = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3];
  const way = dot < 0 ? -1 : 1;
  const x = mix(from[0], to[0] * way, k);
  const y = mix(from[1], to[1] * way, k);
  const z = mix(from[2], to[2] * way, k);
  const w = mix(from[3], to[3] * way, k);
  const length = Math.hypot(x, y, z, w) || 1;

  return [x / length, y / length, z / length, w / length];
};

const between: (from: TapeCar, to: TapeCar | undefined, k: number) => TapeCar = (from, to, k) => {
  if (!to || to.view.mode !== from.view.mode) {
    return from;
  }

  return {
    ...from,
    flash: mix(from.flash, to.flash, k),
    swing: mix(from.swing, to.swing, k),
    view: {
      ...from.view,
      a: turn(from.view.a, to.view.a, k),
      q: spin(from.view.q, to.view.q, k),
      vx: mix(from.view.vx, to.view.vx, k),
      vz: mix(from.view.vz, to.view.vz, k),
      x: mix(from.view.x, to.view.x, k),
      y: mix(from.view.y, to.view.y, k),
      z: mix(from.view.z, to.view.z, k),
    },
    x: mix(from.x, to.x, k),
    z: mix(from.z, to.z, k),
  };
};

/** The board as it stood where the reel is: every car eased between the two frames either side. */
export const reelFrame: (reel: Reel) => TapeFrame | null = (reel) => {
  const from = reel.frames[reel.frame];
  const to = reel.frames[reel.frame + 1];

  if (!from) {
    return null;
  }

  if (!to || to.t <= from.t) {
    return from;
  }

  const k = Math.min(1, Math.max(0, (reel.at - from.t) / (to.t - from.t)));
  const later = new Map(to.cars.map((car) => [car.key, car]));

  return {
    ...from,
    cars: from.cars.map((car) => between(car, later.get(car.key), k)),
    seconds: mix(from.seconds, to.seconds, k),
  };
};
