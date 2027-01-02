import * as T from "three";
import { sides } from "./skeleton.ts";
import type { Pose } from "./skeleton.ts";

const { clamp } = T.MathUtils;

const fastest = 42;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Slows hands that would flip over between two frames to a turn that the eye can follow. */
export const wrists = () => {
  const shown = {
    Left: { arm: new T.Quaternion(), hand: new T.Quaternion() },
    Right: { arm: new T.Quaternion(), hand: new T.Quaternion() },
  };

  const gap = new T.Quaternion();
  const along = new T.Vector3(1, 0, 0);

  return {
    clear({ turns }: Pose) {
      for (const side of sides) {
        shown[side].arm.copy(turns[`${side}ForeArm`]);
        shown[side].hand.copy(turns[`${side}Hand`]);
      }
    },
    slow({ turns }: Pose, dt: number) {
      const most = fastest * dt;

      for (const side of sides) {
        const arm = turns[`${side}ForeArm`];
        const hand = turns[`${side}Hand`];
        const was = shown[side];
        gap.copy(was.arm).invert().multiply(arm);
        const roll = wrap(2 * Math.atan2(gap.x, gap.w));
        const over = roll - clamp(roll, -most, most);
        arm.multiply(gap.setFromAxisAngle(along, -over));
        hand.premultiply(gap.setFromAxisAngle(along, over));
        was.arm.copy(arm);
        was.hand.rotateTowards(hand, most);
        hand.copy(was.hand);
      }
    },
  };
};
