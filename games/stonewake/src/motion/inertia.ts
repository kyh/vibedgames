import * as T from "three";
import { copyPose, joints, newPose, perJoint } from "./skeleton.ts";
import type { Pose } from "./skeleton.ts";

const turn = new T.Quaternion();
const axis = new T.Vector3();

const toVector = (q: T.Quaternion, out: T.Vector3) => {
  const sign = q.w < 0 ? -1 : 1;
  out.set(q.x, q.y, q.z).multiplyScalar(sign);
  const sine = out.length();

  return sine < 1e-7
    ? out.multiplyScalar(2)
    : out.multiplyScalar((2 * Math.atan2(sine, sign * q.w)) / sine);
};

const fromVector = (v: T.Vector3, out: T.Quaternion) => {
  const angle = v.length();

  return angle < 1e-7
    ? out.identity()
    : out.setFromAxisAngle(axis.copy(v).divideScalar(angle), angle);
};

class Fading {
  readonly value = new T.Vector3();

  private readonly rate = new T.Vector3();

  private readonly pull = new T.Vector3();

  start(gap: T.Vector3, rate: T.Vector3) {
    this.value.copy(gap);
    this.rate.copy(rate);
  }

  fade(stiffness: number, dt: number) {
    const { pull, rate, value } = this;
    const left = Math.exp(-stiffness * dt);
    pull.copy(rate).addScaledVector(value, stiffness);
    value.addScaledVector(pull, dt).multiplyScalar(left);
    rate.addScaledVector(pull, -stiffness * dt).multiplyScalar(left);
  }

  clear() {
    this.value.set(0, 0, 0);
    this.rate.set(0, 0, 0);
  }
}

const fastest = 14;

const calm = 45;

const legs = new Set(joints.filter((joint) => /Leg|Foot|Toe/u.test(joint)));

/**
 * Carries a body over from one motion to the next. The new motion plays from its first frame, and
 * what is left of the old one, with its speed, dies away on top. So nothing pops and nothing waits.
 */
export const inertia = () => {
  const shown = newPose();
  const before = newPose();
  const gaps = perJoint(() => new Fading());
  const hips = new Fading();
  const gap = new T.Vector3();
  const rate = new T.Vector3();
  let pending = 0;
  let parts = joints;
  let stiffness = 20;
  let last = 0;

  return {
    cut(quick: number, some = joints) {
      pending = quick;
      parts = some;
    },
    adopt(now: Pose, earlier: Pose) {
      copyPose(shown, now);
      copyPose(before, earlier);
    },
    clear(pose: Pose) {
      pending = 0;
      last = 0;
      hips.clear();
      copyPose(shown, pose);
      copyPose(before, pose);

      for (const j of joints) {
        gaps[j].clear();
      }
    },
    smooth(pose: Pose, dt: number) {
      if (pending > 0) {
        const pace = last > 0 ? 1 / last : 0;

        for (const j of parts) {
          toVector(turn.copy(pose.turns[j]).invert().premultiply(shown.turns[j]), gap);
          toVector(turn.copy(before.turns[j]).invert().premultiply(shown.turns[j]), rate);
          gaps[j].start(gap, rate.multiplyScalar(pace).clampLength(0, fastest));
        }

        gap.subVectors(shown.hips, pose.hips);
        rate.subVectors(shown.hips, before.hips).multiplyScalar(pace).clampLength(0, 3);
        hips.start(gap, rate);
        stiffness = pending;
        pending = 0;
      }

      copyPose(before, shown);
      last = dt;

      for (const j of joints) {
        gaps[j].fade(legs.has(j) ? Math.min(stiffness, calm) : stiffness, dt);
        pose.turns[j].premultiply(fromVector(gaps[j].value, turn));
      }

      hips.fade(Math.min(stiffness, calm), dt);
      pose.hips.add(hips.value);
      copyPose(shown, pose);
    },
  };
};
