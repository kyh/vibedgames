import * as T from "three";
import { parents } from "./skeleton.ts";
import type { Joint, Pose, Side } from "./skeleton.ts";
import type { Figure, Frame } from "./rig.ts";

const { clamp, smoothstep } = T.MathUtils;

const basis = new T.Matrix4();
const third = new T.Vector3();
const second = new T.Vector3();

const facing = (out: T.Quaternion, along: T.Vector3, across: T.Vector3) => {
  second.copy(across).addScaledVector(along, -across.dot(along)).normalize();
  third.crossVectors(along, second);

  return out.setFromRotationMatrix(basis.makeBasis(along, second, third));
};

const rest = (
  along: readonly [number, number, number],
  across: readonly [number, number, number],
) => facing(new T.Quaternion(), new T.Vector3(...along), new T.Vector3(...across)).invert();

const hinges = {
  Left: rest([1, 0, 0], [0, -1, 0]),
  Right: rest([-1, 0, 0], [0, 1, 0]),
  leg: rest([0, -1, 0], [1, 0, 0]),
};

const palms = {
  Left: rest([1, 0, 0], [0, -1, 0]),
  Right: rest([-1, 0, 0], [0, -1, 0]),
};

export interface Grasp {
  /** From the shoulder to the wrist, in arm lengths: out to its own side, up, ahead. */
  reach: T.Vector3;
  /** Where the palm faces. */
  palm: T.Vector3;
  /** Where the fingers point. Shorter than 1, the forearm has a say. */
  point: T.Vector3;
  /** Degrees the elbow is raised from where it hangs by itself. */
  elbow: number;
}

/** Bends arms and legs of a placed figure to reach, as far as its bones allow. */
export const limbs = (frame: Frame, { turned, placed, seat }: Figure) => {
  const way = new T.Vector3();
  const pole = new T.Vector3();
  const hinge = new T.Vector3();
  const upper = new T.Vector3();
  const lower = new T.Vector3();
  const near = new T.Vector3();
  const carried = new T.Quaternion();
  const swing = new T.Quaternion();
  const roll = new T.Quaternion();
  const fore = new T.Quaternion();
  const spin = new T.Vector3();
  const upperArm = frame.link.LeftForeArm.length();
  const lowerArm = frame.link.LeftHand.length();
  const thigh = frame.link.LeftLeg.length();
  const shin = frame.link.LeftFoot.length();

  const set = (pose: Pose, joint: Joint, turn: T.Quaternion) => {
    const up = parents.get(joint);
    turned[joint].copy(turn);

    if (up) {
      pose.turns[joint].copy(carried.copy(turned[up]).invert()).multiply(turn);
    } else {
      pose.turns[joint].copy(turn);
    }
  };

  const fold = (a: number, b: number, far: number) => {
    const along = (a * a - b * b + far * far) / (2 * far);
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    hinge.crossVectors(pole, way);
    upper.copy(way).multiplyScalar(along);
    upper.addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    lower.copy(way).multiplyScalar(far).sub(upper).normalize();
    upper.normalize();
  };

  const clavicle = (pose: Pose, side: Side, sign: number) => {
    near.copy(way).applyQuaternion(carried.copy(turned.Spine2).invert());
    const rise = 0.5 * smoothstep(near.y, 0.1, 1) - 0.06 * smoothstep(-near.y, 0.3, 1);
    const ahead = 0.24 * near.z + 0.2 * smoothstep(-sign * near.x, 0, 0.8);
    spin.set(0, -sign * ahead, sign * rise);
    const angle = spin.length();
    swing.setFromAxisAngle(spin.divideScalar(angle || 1), angle).premultiply(turned.Spine2);
    set(pose, `${side}Shoulder`, swing);
    seat(`${side}Arm`, `${side}Shoulder`);
  };

  return {
    set,
    arm(pose: Pose, side: Side, { reach, palm, point, elbow }: Grasp, held: T.Quaternion) {
      const sign = side === "Left" ? 1 : -1;
      const round = 1 - smoothstep(reach.length(), 0, 0.45);
      way.set(reach.x + 0.3 * round, reach.y - 0.1 * round, reach.z + 0.45 * round);
      way.setX(way.x * sign).applyQuaternion(held);
      const far = clamp(way.length(), 0.3, 0.995) * (upperArm + lowerArm);
      way.normalize();
      clavicle(pose, side, sign);
      pole
        .set(sign * 0.62, -0.7, -0.38)
        .normalize()
        .applyQuaternion(turned.Spine2);
      const hangs = pole.dot(way);
      const lost = smoothstep(Math.abs(hangs), 0.6, 0.95);
      pole.addScaledVector(way, -hangs).normalize();

      if (lost > 0) {
        near.set(sign, 0, hangs < 0 ? -0.25 : -1.6).applyQuaternion(turned.Spine2);
        near.addScaledVector(way, -near.dot(way)).normalize();
        pole.multiplyScalar(1 - lost).addScaledVector(near, lost);
      }

      pole.applyAxisAngle(way, sign * T.MathUtils.degToRad(elbow));
      fold(upperArm, lowerArm, far);

      near.set(sign * point.x, point.y, point.z);
      const firm = Math.min(1, near.length());
      near
        .applyQuaternion(held)
        .addScaledVector(lower, 1 - firm)
        .normalize();
      facing(swing, lower, hinge).multiply(hinges[side]);
      spin.set(sign * palm.x, palm.y, palm.z).applyQuaternion(held);
      spin.addScaledVector(near, -spin.dot(near));
      const unsure = 1 - smoothstep(spin.length(), 0, 0.5);
      spin.addScaledVector(pole.set(0, -1, 0).applyQuaternion(swing), unsure);
      facing(roll, near, spin).multiply(palms[side]);

      // WARNING: An elbow cannot twist. Share the hand's roll along the arm, or the sleeve wrings.
      carried.copy(swing).invert().multiply(roll);
      const twist = 2 * Math.atan2(sign * carried.x, carried.w);
      const wound = Math.atan2(Math.sin(twist), Math.cos(twist));
      const turn = wound * (1 - smoothstep(Math.abs(wound), 1.7, 3.1));
      fore.copy(swing).premultiply(carried.setFromAxisAngle(lower, 0.55 * turn));
      facing(swing, upper, hinge).multiply(hinges[side]);
      swing.premultiply(carried.setFromAxisAngle(upper, 0.15 * turn));
      set(pose, `${side}Arm`, swing);
      seat(`${side}ForeArm`, `${side}Arm`);
      set(pose, `${side}ForeArm`, fore);
      seat(`${side}Hand`, `${side}ForeArm`);
      set(pose, `${side}Hand`, roll);
    },
    short: (side: Side, ankle: T.Vector3) =>
      ankle.distanceTo(placed[`${side}UpLeg`]) - 0.995 * (thigh + shin),
    leg(pose: Pose, side: Side, ankle: T.Vector3, bent: T.Vector3, foot: T.Quaternion) {
      way.copy(ankle).sub(placed[`${side}UpLeg`]);
      const far = clamp(way.length(), 0.25 * (thigh + shin), 0.995 * (thigh + shin));
      way.normalize();
      pole.copy(bent);
      fold(thigh, shin, far);
      set(pose, `${side}UpLeg`, facing(swing, upper, hinge).multiply(hinges.leg));
      seat(`${side}Leg`, `${side}UpLeg`);
      set(pose, `${side}Leg`, facing(swing, lower, hinge).multiply(hinges.leg));
      seat(`${side}Foot`, `${side}Leg`);
      set(pose, `${side}Foot`, foot);
      seat(`${side}ToeBase`, `${side}Foot`);
    },
  };
};

export type Limbs = ReturnType<typeof limbs>;
