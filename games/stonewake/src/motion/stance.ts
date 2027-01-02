import * as T from "three";
import type { Limbs } from "./limbs.ts";
import type { Figure, Frame } from "./rig.ts";
import { sides } from "./skeleton.ts";
import type { Pose, Side } from "./skeleton.ts";
import { size, slot } from "./track.ts";

const { clamp, degToRad } = T.MathUtils;

/** A stance as numbers: see `slot` in track.ts. */
export const newStance = () => new Float64Array(size);

const flipped = [
  slot.hips,
  ...[slot.pelvis, slot.spine, slot.look].flatMap((at) => [at + 1, at + 2]),
  ...[slot.LeftFoot, slot.RightFoot].flatMap((at) => [at, at + 2]),
  slot.spin,
];

const pairs: [number, number][] = [
  [slot.Left, slot.Right],
  [slot.LeftFoot, slot.RightFoot],
];

const swapped = pairs.flatMap(([a, b]) =>
  Array.from({ length: b - a }, (_, i) => ({ one: a + i, other: b + i })),
);

/** Turns a stance into the same one with left and right changed over. */
export const mirror = (s: Float64Array) => {
  for (const at of flipped) {
    s[at] = -(s[at] ?? 0);
  }

  for (const { one, other } of swapped) {
    const held = s[one] ?? 0;
    s[one] = s[other] ?? 0;
    s[other] = held;
  }
};

const back = [
  ["Spine", 0.28],
  ["Spine1", 0.36],
  ["Spine2", 0.36],
] as const;

/** Poses a body by where its hips, hands and feet should be. */
export const drafting = (frame: Frame, body: Figure, limb: Limbs) => {
  const { turned, placed, seat } = body;
  const angles = new T.Euler(0, 0, 0, "YXZ");
  const turn = new T.Quaternion();
  const other = new T.Quaternion();
  const held = new T.Quaternion();
  const level = new T.Quaternion();
  const ankle = new T.Vector3();
  const knee = new T.Vector3();

  const grasp = {
    reach: new T.Vector3(),
    palm: new T.Vector3(),
    point: new T.Vector3(),
    elbow: 0,
  };

  const euler = (s: Float64Array, at: number, share: number, out: T.Quaternion) =>
    out.setFromEuler(
      angles.set(
        degToRad((s[at] ?? 0) * share),
        degToRad((s[at + 1] ?? 0) * share),
        degToRad((s[at + 2] ?? 0) * share),
      ),
    );

  const foot = (pose: Pose, side: Side, s: Float64Array, leg: number) => {
    const at = side === "Left" ? slot.LeftFoot : slot.RightFoot;
    const loose = s[slot.loose] ?? 0;
    const out = side === "Left" ? 1 : -1;
    const deep = out * clamp(-(s[slot.hips + 1] ?? 0) - 0.12, 0, 0.5) * (1 - loose);
    const yaw = degToRad(s[at + 2] ?? 0) + 0.5 * deep;
    const ball = -frame.soles[side].tip.y;
    angles.set(0, yaw, 0);
    level.setFromEuler(angles);
    angles.set(degToRad(s[at + 3] ?? 0), yaw, 0);
    turn.setFromEuler(angles);
    ankle.set(
      ((s[at] ?? 0) + 0.3 * deep) * leg,
      (s[at + 4] ?? 0) * leg + ball,
      (s[at + 1] ?? 0) * leg,
    );

    if (loose > 0) {
      knee
        .copy(ankle)
        .setY(ankle.y - leg)
        .applyQuaternion(turned.Hips)
        .add(placed.Hips);
      ankle.lerp(knee, loose);
      turn.slerp(other.multiplyQuaternions(turned.Hips, turn), loose);
      level.slerp(other.multiplyQuaternions(turned.Hips, level), loose);
    }

    knee.copy(frame.link[`${side}ToeBase`]).applyQuaternion(turn);
    ankle.sub(knee);
    knee.set(Math.sin(yaw) * 0.6 + 1.1 * deep, 0, Math.cos(yaw) * 0.6 + 0.5);
    knee.applyQuaternion(other.identity().slerp(turned.Hips, 0.35 + 0.65 * loose));
    limb.leg(pose, side, ankle, knee, turn);
    limb.set(pose, `${side}ToeBase`, level);
  };

  return (s: Float64Array, pose: Pose) => {
    pose.hips.set(s[slot.hips] ?? 0, s[slot.hips + 1] ?? 0, s[slot.hips + 2] ?? 0);
    limb.set(pose, "Hips", euler(s, slot.pelvis, 1, turn));
    placed.Hips.copy(pose.hips).multiplyScalar(frame.leg).add(frame.link.Hips);

    for (const [joint, share] of back) {
      pose.turns[joint].copy(euler(s, slot.spine, share, turn));
    }

    turned.Spine.multiplyQuaternions(turned.Hips, pose.turns.Spine);
    seat("Spine", "Hips");
    turned.Spine1.multiplyQuaternions(turned.Spine, pose.turns.Spine1);
    seat("Spine1", "Spine");
    turned.Spine2.multiplyQuaternions(turned.Spine1, pose.turns.Spine2);
    seat("Spine2", "Spine1");

    const loose = clamp(s[slot.loose] ?? 0, 0, 1);
    euler(s, slot.look, 1, turn);
    other.multiplyQuaternions(turned.Spine2, turn);
    turn.slerp(other, loose);
    other.copy(turned.Spine2).invert().multiply(turn);
    const angle = 2 * Math.acos(clamp(Math.abs(other.w), 0, 1));
    const gaze = angle > 1.2 ? 1.2 / angle : 1;
    pose.turns.Neck.identity().slerp(other, 0.45 * gaze);
    pose.turns.Head.identity().slerp(other, 0.55 * gaze);
    turned.Neck.multiplyQuaternions(turned.Spine2, pose.turns.Neck);
    seat("Neck", "Spine2");
    turned.Head.multiplyQuaternions(turned.Neck, pose.turns.Head);
    seat("Head", "Neck");

    held.identity().slerp(turned.Spine2, loose);

    for (const side of sides) {
      const at = slot[side];
      seat(`${side}Shoulder`, "Spine2");
      grasp.reach.set(s[at] ?? 0, s[at + 1] ?? 0, s[at + 2] ?? 0);
      grasp.palm.set(s[at + 3] ?? 0, s[at + 4] ?? 0, s[at + 5] ?? 0);
      grasp.point.set(s[at + 6] ?? 0, s[at + 7] ?? 0, s[at + 8] ?? 0);
      grasp.elbow = s[at + 9] ?? 0;
      pose.grip[side] = s[at + 10] ?? 0;
      limb.arm(pose, side, grasp, held);
      seat(`${side}UpLeg`, "Hips");
      foot(pose, side, s, frame.leg);
    }
  };
};
