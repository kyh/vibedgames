/** Last frame of every clip a painted body has, for seeking one by the simulation's own clock. */
export const LAST_FRAME = {
  death: 11,
  hit: 2,
  idle: 7,
  raise: 3,
  recover: 4,
  run: 7,
  spawn: 7,
  strike: 3,
  windup: 6,
} as const;

export type FigureClip = keyof typeof LAST_FRAME;
