import * as T from "three";
import { sides } from "./motion/skeleton.ts";
import type { Side } from "./motion/skeleton.ts";

type FingerAngle = [bend: number, spread: number];

const { clamp } = T.MathUtils;

const quick = 12.5;

const prepare = (model: T.Object3D, side: Side) => {
  const sign = side === "Left" ? 1 : -1;
  const wrist = model.getObjectByName(`mixamorig${side}Hand`);

  if (!wrist) {
    throw new Error("Missing fighter wrist");
  }

  // WARNING: Meshy can swap digit names, so rank knuckles from thumb to little finger.
  const digits = wrist.children
    .filter((bone) => /Hand\w+1$/u.test(bone.name))
    .map((base) => {
      const chain = base.name.slice(0, -1);
      const middle = base.children.find((bone) => bone.name === `${chain}2`);
      const tip = middle?.children.find((bone) => bone.name === `${chain}3`);

      if (!middle || !tip) {
        throw new Error("Incomplete fighter finger");
      }

      const knuckle = middle.position.clone().applyQuaternion(base.quaternion).add(base.position);

      return { base, middle, order: sign * knuckle.x, tip };
    })
    .toSorted((a, b) => a.order - b.order);

  if (digits.length !== 5) {
    throw new Error(`Expected five fingers on ${wrist.name}`);
  }

  const fingers = digits.flatMap(({ base, middle, tip }, digit) => {
    const toPalm = new T.Quaternion();

    const segment = (joint: T.Object3D, open: FingerAngle, closed: FingerAngle) => {
      const fromPalm = toPalm.clone().invert();
      toPalm.multiply(joint.quaternion);

      const pose = ([bend, spread]: FingerAngle) =>
        new T.Quaternion()
          .setFromEuler(new T.Euler(bend, 0, sign * spread, "ZXY"))
          .premultiply(fromPalm)
          .multiply(toPalm)
          .normalize();

      return { closed: pose(closed), joint, open: pose(open), digit };
    };

    if (digit === 0) {
      return [
        segment(base, [0.026, 0.15], [0.15, -0.12]),
        segment(middle, [0.026, 0], [0.24, -0.18]),
        segment(tip, [0.026, 0], [0.24, -0.18]),
      ];
    }

    const fan = (2.5 - digit) * 0.115;
    const curl = 1 + digit * 0.07;
    const extend = 0.035 * digit;

    return [
      segment(base, [-0.06, 0], [0.5 * curl, 0]),
      segment(middle, [extend, fan], [1.18 * curl, 0]),
      segment(tip, [extend, 0], [1.05 * curl, 0]),
    ];
  });

  let grip: number | undefined;

  return (target: number, dt: number) => {
    const step = quick * dt;
    grip = grip === undefined ? target : clamp(target, grip - step, grip + step);

    for (const { joint, open, closed, digit } of fingers) {
      const cup = grip * (1 - grip) * (digit - 1.5) * 0.19;
      joint.quaternion.slerpQuaternions(open, closed, grip + cup);
    }
  };
};

/** Finds the open hand and the fist in the rig's bind pose, then closes each hand between them. */
export const createHandPose = (model: T.Object3D) => {
  const hands = sides.map((side) => ({ side, close: prepare(model, side) }));

  return (grip: Record<Side, number>, dt: number) => {
    for (const { side, close } of hands) {
      close(grip[side], dt);
    }
  };
};
