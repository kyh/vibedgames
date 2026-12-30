import { Bone, MathUtils, Quaternion, Vector3 } from "three";
import type { Group } from "three";

type Joint = (name: string) => Bone;

const atBone = (bone: Bone, position: Vector3, rotation: Quaternion) => {
  position.copy(bone.position);
  rotation.identity();
  let node = bone.parent;

  while (node instanceof Bone) {
    position.applyQuaternion(node.quaternion).add(node.position);
    rotation.premultiply(node.quaternion);
    node = node.parent;
  }
};

const chain = (start: Bone, middle: Bone, end: Bone) => {
  const base = new Vector3();
  const parent = new Quaternion();
  const upper = middle.position.clone().normalize();
  const lower = end.position.clone().normalize();
  const a = middle.position.length();
  const b = end.position.length();
  const soft = (a + b) * 0.095;
  const edge = a + b - soft;
  const axis = new Vector3();
  const bend = new Vector3();
  const first = new Quaternion();
  const second = new Quaternion();
  const rest = new Vector3();
  atBone(end, rest, parent);

  const pose = (target: Vector3, pole: Vector3, orientation: Quaternion) => {
    atBone(start, base, parent);
    axis.subVectors(target, base);
    const distance = Math.max(axis.length(), Math.abs(a - b) + 0.002);

    const span =
      distance <= edge ? distance : edge + soft * (1 - Math.exp((edge - distance) / soft));

    axis.normalize();
    const reach = (a * a - b * b + span * span) / (2 * span);
    const height = Math.sqrt(Math.max(0, a * a - reach * reach));
    bend
      .copy(pole)
      .addScaledVector(axis, -pole.dot(axis))
      .normalize()
      .multiplyScalar(height)
      .addScaledVector(axis, reach);
    axis.multiplyScalar(span).sub(bend).normalize();
    first.setFromUnitVectors(upper, bend.normalize());
    second.setFromUnitVectors(lower, axis);
    start.quaternion.copy(parent.invert()).multiply(first);
    middle.quaternion.copy(first.invert()).multiply(second);
    end.quaternion.copy(second.invert()).multiply(orientation);
  };

  return { pose, rest };
};

const { smoothstep, lerp } = MathUtils;
const up = new Vector3(0, 1, 0);
const across = new Vector3(1, 0, 0);
const forward = new Vector3(0, 0, -1);

export const stride = 3.5;

export const makeLeg = (joint: Joint, side: number) => {
  const key = side < 0 ? "Left" : "Right";
  const leg = chain(joint(`${key}UpLeg`), joint(`${key}Leg`), joint(`${key}Foot`));
  const goal = new Vector3();
  const knee = new Vector3();
  const tilt = new Quaternion();
  const toe = joint(`${key}ToeBase`);
  const turn = new Quaternion();

  return (
    cycle: number,
    speed: number,
    air: number,
    lateral: number,
    ahead: number,
    rise: number,
  ) => {
    const t = (cycle + (side < 0 ? 0 : 0.5)) % 1;
    const stance = 0.15;
    const swing = Math.max(0, (t - stance) / (1 - stance));
    const lift = Math.sin(swing * Math.PI);
    const recovery = lift * lift;
    const step = speed * (1 - air);
    const offset = stride * (stance * 0.5 - t + smoothstep(swing, 0, 1)) * step;
    const tuck = (side < 0 ? 0.16 + rise * 0.15 : 0.11) * air;
    const width = Math.abs(leg.rest.x);
    goal.set(
      side * lerp(Math.max(0.155, width), Math.min(0.17, width), step) + offset * lateral,
      leg.rest.y + step * (0.23 * recovery + 0.052 * lift * Math.sin(swing * Math.PI * 2)) + tuck,
      leg.rest.z - offset * ahead + side * (0.075 * (1 - step) + air * 0.175),
    );
    knee.set(side * 0.16 + lateral * step * 0.33, 0, -1);
    const roll = step * recovery * (0.54 + 0.68 * Math.sin(swing * Math.PI * 2)) * ahead;
    tilt.setFromAxisAngle(across, -roll - air * 0.34);
    turn.setFromAxisAngle(up, -lateral * step * 0.38);
    tilt.premultiply(turn);
    toe.rotation.x = roll * 0.38;
    leg.pose(goal, knee, tilt);
  };
};

export const makeArm = (joint: Joint, side: number) => {
  const key = side < 0 ? "Left" : "Right";
  const arm = chain(joint(`${key}Arm`), joint(`${key}ForeArm`), joint(`${key}Hand`));
  const palm = new Quaternion().setFromAxisAngle(up, (side * Math.PI) / 2);
  const twist = new Quaternion();
  const grip = new Quaternion();
  const aim = new Quaternion();
  const hand = new Vector3();
  const elbow = new Vector3();
  const wrist = joint(`${key}Hand`);
  const forearm = wrist.position.clone().normalize();

  const thumbSide = joint(`${key}HandIndex1`)
    .position.clone()
    .sub(joint(`${key}HandPinky1`).position)
    .projectOnPlane(joint(`${key}HandMiddle1`).position)
    .normalize();

  const sideAxis = new Vector3();

  const fingers = ["Index", "Middle", "Ring", "Pinky"].map((finger) =>
    [1, 2, 3].map((i) => joint(`${key}Hand${finger}${i}`)),
  );

  const thumb = joint(`${key}HandThumb1`);

  return (weapon: Group, cast: number, reload: number) => {
    const support = side < 0;
    const open = support ? cast : 0;
    const pull = support ? reload : 0;
    hand.set(support ? -0.072 : 0.038, support ? -0.109 : -0.108, support ? -0.084 : 0.108);
    hand.x -= pull * 0.108;
    hand.y -= pull * 0.151;
    hand.z += pull * 0.057;
    hand.applyQuaternion(weapon.quaternion).add(weapon.position);
    hand.x -= open * 0.32;
    hand.y += open * 0.14;
    elbow.set(side * 0.76, -1, 0.6);
    grip.copy(weapon.quaternion).multiply(palm);
    twist.setFromAxisAngle(forward, support ? -2.17 + open * 0.45 + pull * 0.66 : 1.36);
    grip.premultiply(twist);
    aim.setFromAxisAngle(across, open * 0.28 + pull * 0.4);
    grip.premultiply(aim);
    arm.pose(hand, elbow, grip);
    sideAxis.copy(thumbSide).applyQuaternion(wrist.quaternion);
    const deviation = Math.asin(MathUtils.clamp(-sideAxis.dot(forearm), -1, 1));
    const correction = deviation - MathUtils.clamp(deviation, -0.45, 0.31);
    twist.setFromAxisAngle(sideAxis.cross(forearm).normalize(), correction);
    wrist.quaternion.premultiply(twist);

    for (const [i, finger] of fingers.entries()) {
      for (const [j, bone] of finger.entries()) {
        bone.rotation.z = -side * (1 - open) * (j === 0 ? 0.27 : 0.87) * (i === 0 ? 0.63 : 1);
      }
    }

    thumb.rotation.y = side * (0.45 - 0.34 * open);
  };
};
