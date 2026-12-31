import { lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { Pose } from "./wire.ts";

const leapAt = (from: number, to: number, k: number) => {
  if (from > 0 && to > from) {
    return lerp(from, to, k);
  }

  return k < 0.5 ? from : to;
};

/** Where a body is, part of the way from one pose to the next. */
export const lerpPose = (p: Pose, q: Pose, k: number) => ({
  a: leapAt(p.a, q.a, k),
  f: lerpAngle(p.f, q.f, k),
  x: lerp(p.x, q.x, k),
  y: lerp(p.y, q.y, k),
});
