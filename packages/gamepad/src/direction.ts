import type { Dir4, Dir8, StickState } from "./types.ts";

const COMPASS_4 = ["right", "down", "left", "up"] as const satisfies readonly Dir4[];

const COMPASS_8 = [
  "right",
  "down-right",
  "down",
  "down-left",
  "left",
  "up-left",
  "up",
  "up-right",
] as const satisfies readonly Dir8[];

const SLACK_4 = (10 * Math.PI) / 180;
const SLACK_8 = (6 * Math.PI) / 180;

const snap = <T extends Dir8>(
  compass: readonly T[],
  angle: number,
  held: T | null,
  slack: number,
) => {
  const step = (Math.PI * 2) / compass.length;

  if (held !== null) {
    const off = angle - compass.indexOf(held) * step;

    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= step / 2 + slack) {
      return held;
    }
  }

  const sector = Math.round(angle / step);

  return compass[(sector + compass.length) % compass.length] ?? null;
};

export type SteadyDirections = Pick<StickState, "dir4" | "dir8">;

export const NO_DIRECTION: SteadyDirections = { dir4: null, dir8: null };

/** Snap a heading to both compasses, keeping the direction already held until
 *  the thumb is clearly past the line between two. */
export const steadyDirections = (angle: number, held: SteadyDirections) => ({
  dir4: snap(COMPASS_4, angle, held.dir4, SLACK_4),
  dir8: snap(COMPASS_8, angle, held.dir8, SLACK_8),
});

/** Snap a stick reading to a 4-way direction, or null in the dead zone. Steady:
 *  a thumb resting on a diagonal keeps the direction it had. */
export const stickDirection4 = (stick: StickState) =>
  stick.active && !stick.inDeadZone ? stick.dir4 : null;

/** Snap a stick reading to an 8-way direction, or null in the dead zone. Steady
 *  in the same way as {@link stickDirection4}. */
export const stickDirection8 = (stick: StickState) =>
  stick.active && !stick.inDeadZone ? stick.dir8 : null;
