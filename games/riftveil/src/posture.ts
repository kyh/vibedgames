import * as T from "three";
import type { heroes } from "./heroes.ts";
import type { locomotion } from "./locomotion.ts";

type Hero = (typeof heroes)[number]["name"];

type Stride = ReturnType<ReturnType<typeof locomotion>["sample"]>;

const stances = {
  Cael: { lift: -0.17, guard: 0.31, twist: 0.24, breaths: 4 },
  Varr: { lift: -0.24, guard: 0.28, twist: 0.15, breaths: 1 },
  Iria: { lift: 0.31, guard: 0.03, twist: 0.08, breaths: 3 },
  Sola: { lift: -0.41, guard: 0.56, twist: 0.39, breaths: 5 },
  Ren: { lift: 0.25, guard: 0.08, twist: 0.04, breaths: 1 },
  Nyx: { lift: 0.15, guard: -0.15, twist: 0.46, breaths: 4 },
} satisfies Record<Hero, { lift: number; guard: number; twist: number; breaths: number }>;

const { smoothstep } = T.MathUtils;

export const posture = (root: T.Group, name: Hero, period: number) => {
  const joint = (key: string) => {
    const bone = root.getObjectByName(`mixamorig${key}`);

    if (!bone) {
      throw new Error(`Missing posture joint ${key}`);
    }

    return bone;
  };

  const { lift, guard, twist, breaths } = stances[name];
  const spine = joint("Spine");
  const chest = joint("Spine2");
  const neck = joint("Neck");
  const head = joint("Head");
  const right = joint("RightArm");
  const left = joint("LeftArm");
  const leftElbow = joint("LeftForeArm");
  const rightElbow = joint("RightForeArm");
  const orientation = new T.Quaternion();
  const axis = new T.Vector3();
  const vertical = new T.Vector3(0, 1, 0);
  const forward = new T.Vector3();
  const lateral = new T.Vector3();
  const desired = new T.Quaternion();
  const turn = new T.Quaternion();
  const gazeChain = [neck, head];
  const neutral = new T.Quaternion();
  let clock = 0;

  const pivot = (bone: T.Object3D, direction: T.Vector3, radians: number) => {
    bone.getWorldQuaternion(orientation).invert();
    axis.copy(direction).applyQuaternion(orientation);
    bone.rotateOnAxis(axis, radians);
  };

  const gaze = (weight: number) => {
    head.getWorldQuaternion(orientation);
    desired.copy(root.quaternion).multiply(orientation.invert());

    for (const bone of gazeChain) {
      const share = bone === neck ? 0.56 : 0.44;
      turn.slerpQuaternions(neutral, desired, share * weight);
      bone.getWorldQuaternion(orientation);
      turn.multiply(orientation).premultiply(orientation.invert());
      bone.quaternion.multiply(turn);
    }
  };

  return (dt: number, stride: Stride, cast: number, guardTurn: number, study: number) => {
    clock = (clock + dt) % period;
    const { air, planted, drive, bank, swing, liftOff, speed } = stride;
    const free = 1 - cast;
    const ready = planted * free;
    const breath = (clock * breaths * Math.PI * 2) / period;
    const inhale = Math.sin(breath);
    const exhale = Math.sin(breath - 0.76);

    forward.set(0, 0, 1).applyQuaternion(root.quaternion);
    lateral.set(1, 0, 0).applyQuaternion(root.quaternion);

    if (free > 0) {
      const pump = swing * free;
      const float = liftOff * free;
      const spread = stride.balance * (0.18 + 0.093 * speed) * free;
      const trail = 0.22 * stride.surge * free;
      const reach = 0.155 * stride.sway * free;
      const anticipation = (drive + 0.14 * liftOff) * free;
      pivot(
        spine,
        lateral,
        anticipation +
          (0.074 - 0.071 * inhale) * ready +
          0.078 * stride.balance * (1 - speed) * free,
      );
      pivot(spine, forward, -bank * free + 0.064 * pump - 0.068 * exhale * ready - 0.45 * reach);
      pivot(chest, vertical, (twist + 0.097 * exhale) * ready + 0.129 * pump + 0.24 * float);
      pivot(chest, lateral, -0.05 * inhale * ready + 0.06 * speed * free);
      pivot(right, forward, -(lift + 0.17 * exhale) * ready - 0.4 * float - spread - reach);
      pivot(left, lateral, -(guard + 0.14 * inhale) * ready + 0.54 * float + trail);
      pivot(left, forward, 0.21 * float + 0.09 * pump + spread - reach);
      rightElbow.rotateX(-0.19 * float - 0.13 * ready * inhale);
      leftElbow.rotateX(-0.22 * float + 0.15 * ready * exhale);
      const coil = guardTurn * ready;
      pivot(chest, vertical, 0.37 * coil);
      pivot(spine, lateral, 0.13 * Math.abs(coil));
      pivot(right, lateral, -(coil > 0 ? 0.52 : 0.81) * coil + trail);
      pivot(right, vertical, -0.68 * Math.max(0, coil));
      pivot(left, lateral, 0.39 * coil);
      pivot(right, forward, -0.25 * coil);
      rightElbow.rotateX(-0.46 * Math.abs(coil));
    }

    gaze((1 - study) * (0.91 - 0.22 * air) * (1 - 0.7 * smoothstep(cast, 0.1, 1)));
  };
};
