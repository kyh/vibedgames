import * as T from "three";
import { Spring } from "./spring.ts";
import type { Figure } from "./rig.ts";
import type { Joint, Pose } from "./skeleton.ts";

const { clamp, damp } = T.MathUtils;

const inverse = new T.Quaternion();
const turn = new T.Quaternion();
const own = new T.Vector3();

/** Turns one joint around an axis of the body's space, as `body.place` last found it. */
export const bend = (body: Figure, pose: Pose, joint: Joint, axis: T.Vector3, angle: number) => {
  own.copy(axis).applyQuaternion(inverse.copy(body.turned[joint]).invert());
  pose.turns[joint].multiply(turn.setFromAxisAngle(own, angle));
};

export interface Blow {
  /** Where it pushes, in the arena. */
  pushX: number;
  pushZ: number;
  /** 0 to 1. */
  force: number;
}

/** What weight does to a body on top of any motion: leaning into turns, flinching, landing. */
export const sway = (breaths: number) => {
  const flinchX = new Spring(2.2, 0.55);
  const flinchZ = new Spring(2.2, 0.55);
  const headX = new Spring(3, 0.42);
  const headZ = new Spring(3, 0.42);
  const twist = new Spring(2.8, 0.5);
  const dip = new Spring(2.5, 0.72);
  const leanX = new Spring(2.4, 0.85);
  const leanZ = new Spring(2.4, 0.85);
  const axis = new T.Vector3();
  const head = new T.Vector3();
  const vertical = new T.Vector3(0, 1, 0);
  const across = new T.Vector3(1, 0, 0);
  let lagX = 0;
  let lagZ = 0;
  let clock = breaths;
  let side = 1;

  return {
    hit({ pushX, pushZ, force }: Blow) {
      const length = Math.hypot(pushX, pushZ) || 1;
      const power = 5 + 19 * clamp(force, 0, 1);
      flinchX.strike((pushX / length) * power);
      flinchZ.strike((pushZ / length) * power);
      headX.strike((pushX / length) * power);
      headZ.strike((pushZ / length) * power);
      dip.strike(0.5 + 2.2 * force);
      side = -side;
      twist.strike(side * power * 0.55);
    },
    land(hard: number) {
      dip.strike(hard);
    },
    clear() {
      for (const spring of [flinchX, flinchZ, headX, headZ, twist, dip, leanX, leanZ]) {
        spring.clear();
      }

      lagX = 0;
      lagZ = 0;
    },
    step(velocityX: number, velocityZ: number, dt: number) {
      lagX = damp(lagX, velocityX, 7.5, dt);
      lagZ = damp(lagZ, velocityZ, 7.5, dt);
      leanX.step(velocityX - lagX, dt);
      leanZ.step(velocityZ - lagZ, dt);
      flinchX.step(0, dt);
      flinchZ.step(0, dt);
      headX.step(0, dt);
      headZ.step(0, dt);
      twist.step(0, dt);
      dip.step(0, dt);
      clock += dt;
    },
    add(pose: Pose, body: Figure, yaw: number, calm: number) {
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);

      const turnIn = (x: number, z: number, out: T.Vector3) =>
        out.set(x * sin + z * cos, 0, z * sin - x * cos);

      const sink = clamp(dip.value, -0.12, 1);
      const breath = Math.sin(clock * 1.9);
      const settle = Math.sin(clock * 0.83);

      turnIn(leanX.value, leanZ.value, axis);
      const lean = Math.min(axis.length() * 0.052, 0.3);
      pose.hips.x -= axis.z * 0.011;
      pose.hips.z += axis.x * 0.011;
      pose.hips.y -= sink * 0.34 + lean * 0.16 + calm * (0.007 + 0.007 * breath);
      pose.hips.x += calm * 0.012 * settle;

      if (lean > 1e-4) {
        axis.normalize();
        bend(body, pose, "Hips", axis, lean * 0.55);
        bend(body, pose, "Spine1", axis, lean * 0.7);
        bend(body, pose, "Neck", axis, lean * -0.5);
      }

      turnIn(flinchX.value, flinchZ.value, axis);
      const blow = axis.length();

      if (blow > 1e-4) {
        axis.divideScalar(blow);
        const fold = Math.min(blow, 1.1);
        pose.hips.x -= axis.z * fold * 0.13;
        pose.hips.z += axis.x * fold * 0.13;
        bend(body, pose, "Hips", axis, fold * 0.16);
        bend(body, pose, "Spine", axis, fold * 0.34);
        bend(body, pose, "Spine2", axis, fold * 0.4);
        bend(body, pose, "LeftArm", axis, fold * -0.75);
        bend(body, pose, "RightArm", axis, fold * -0.75);
      }

      turnIn(headX.value, headZ.value, head);
      const snap = head.length();

      if (snap > 1e-4) {
        head.divideScalar(snap);
        const whip = Math.min(snap * 0.6, 0.6);
        bend(body, pose, "Neck", head, whip * 0.5);
        bend(body, pose, "Head", head, whip * 0.5);
      }

      bend(body, pose, "Spine1", vertical, twist.value * 0.5);
      bend(body, pose, "Spine", across, sink * 0.5 + calm * 0.012 * breath);
      bend(body, pose, "Spine2", across, sink * 0.3 - calm * 0.026 * breath);
      bend(body, pose, "Neck", across, sink * -0.4 + calm * 0.012 * breath);
      bend(body, pose, "LeftArm", across, calm * 0.028 * Math.sin(clock * 1.9 - 0.7));
      bend(body, pose, "RightArm", across, calm * 0.028 * Math.sin(clock * 1.9 - 1));
    },
  };
};
