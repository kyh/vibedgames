import * as T from "three";

interface HandMotion {
  speed: number;
  cast: number;
  recoil: number;
  air: number;
  phase: number;
  dt: number;
}

type FingerAngle = [bend: number, spread: number];

const { clamp } = T.MathUtils;

const prepare = (model: T.Object3D, side: "Left" | "Right") => {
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

    const fan = (2.5 - digit) * 0.092;
    const curl = 0.78 + digit * 0.065;
    const extend = 0.035 * digit;

    return [
      segment(base, [0, 0], [0.07 * curl, 0]),
      segment(middle, [extend, fan], [0.95 * curl, 0]),
      segment(tip, [extend, 0], [1.12 * curl, 0]),
    ];
  });

  const angle = new T.Euler(0, 0, 0, "YXZ");

  let grip: number | undefined;

  return (target: number, cast: number, dt: number) => {
    const step = 12.5 * dt;
    grip = grip === undefined || dt === 0 ? target : clamp(target, grip - step, grip + step);
    angle.setFromQuaternion(wrist.quaternion, "YXZ");
    angle.x = clamp(angle.x, -0.31 - 0.47 * cast, 0.32);
    angle.y = clamp(angle.y, -0.94, 0.94);
    angle.z = clamp(angle.z, -0.214, 0.214);
    wrist.quaternion.setFromEuler(angle);

    for (const { joint, open, closed, digit } of fingers) {
      const cup = cast * grip * (1 - grip) * (digit - 1.5) * 0.19;
      joint.quaternion.slerpQuaternions(open, closed, grip + cup);
    }
  };
};

/** Cache palm-space gestures in the rig's bind pose, then apply them after each mixer update. */
export const createHandPose = (model: T.Object3D) => {
  const left = prepare(model, "Left");
  const right = prepare(model, "Right");

  return (
    { speed, cast, recoil, air, phase, dt }: HandMotion,
    fingers: { left: number; right: number; weight: number },
  ) => {
    const grip = (0.31 + 0.45 * speed + 0.15 * recoil) * (1 - 0.55 * air) * (1 - cast);
    const gather = cast * (1 - T.MathUtils.smoothstep(phase, 0.079, 0.225));
    left(T.MathUtils.lerp(grip + 0.25 * gather, fingers.left, fingers.weight), cast, dt);
    right(T.MathUtils.lerp(grip + 0.67 * gather, fingers.right, fingers.weight), cast, dt);
  };
};
