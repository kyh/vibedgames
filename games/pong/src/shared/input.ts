import type { JsonValue } from "@vibedgames/multiplayer";

import { PADDLE_X_MAX } from "./constants.ts";

/** Paddle targets ride the wire in 1/PADDLE_STEPS of a world unit. A power of
 *  two, so a step converts to world units exactly. */
export const PADDLE_STEPS = 32;

/** Press counters wrap here; a change, not a value, is what counts. */
export const INPUT_COUNTER = 16;
const STEP_LIMIT = Math.round(PADDLE_X_MAX * PADDLE_STEPS);

/** One player's held input. */
export interface SlotInput {
  /** Confirm presses — serve, power shot, rematch — counted mod INPUT_COUNTER. */
  c: number;
  /** Power-shot cancels, counted the same way. */
  k: number;
  /** Paddle target in 1/PADDLE_STEPS world units, canonical frame. */
  x: number;
}

/** A canonical paddle x as the nearest wire step, inside the paddle's travel. */
export const paddleStep = (x: number) =>
  Math.min(STEP_LIMIT, Math.max(-STEP_LIMIT, Math.round(x * PADDLE_STEPS)));

/** The next value of a press counter. */
export const bump = (count: number) => (count + 1) % INPUT_COUNTER;

/** When a wire input was meant for: its tick, and how many ticks after the
 *  sender's previous input (0: none before it). */
export interface InputStamp {
  at: number;
  back: number;
}

/** The wire form: the input and its stamp. The sim ignores the stamp; it lets
 *  a reader draw the paddle where its owner moved it when the room applied
 *  the input later than meant, or never applied the ones before it. */
export const encodeInput = (input: SlotInput, stamp: InputStamp) => [
  input.x,
  input.c,
  input.k,
  stamp.at,
  stamp.back,
];

const isWhole = (v: JsonValue | undefined): v is number => Number.isSafeInteger(v);

const isCount = (v: number) => v >= 0 && v < INPUT_COUNTER;

/**
 * A wire input, or null when it is not one — the same answer on every client,
 * so a malformed input seats the AI everywhere at once.
 */
export const readInput = (wire: JsonValue | undefined) => {
  if (!Array.isArray(wire) || wire.length !== 5) {
    return null;
  }

  const [x, c, k, at, back] = wire;

  if (!isWhole(x) || !isWhole(c) || !isWhole(k) || !isCount(c) || !isCount(k)) {
    return null;
  }

  if (!isWhole(at) || !isWhole(back) || at < 0 || back < 0) {
    return null;
  }

  if (Math.abs(x) > STEP_LIMIT) {
    return null;
  }

  return { c, k, x };
};

/** A valid wire input's stamp, or null. */
export const readStamp = (wire: JsonValue | undefined) => {
  if (readInput(wire) === null || !Array.isArray(wire)) {
    return null;
  }

  const [at, back] = wire.slice(3);

  return isWhole(at) && isWhole(back) ? ({ at, back } satisfies InputStamp) : null;
};

export const sameInput = (a: SlotInput | null, b: SlotInput | null) => {
  if (a === null || b === null) {
    return a === b;
  }

  return a.x === b.x && a.c === b.c && a.k === b.k;
};
