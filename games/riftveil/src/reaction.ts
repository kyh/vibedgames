import * as T from "three";
import type { locomotion } from "./locomotion.ts";
import type { Fighter } from "./sim.ts";

type Dodge = ReturnType<ReturnType<typeof locomotion>["sample"]>["dodge"];

export const hitTime = 0.36;

export interface Impulse {
  pushX?: number;
  pushZ?: number;
}

const { smoothstep } = T.MathUtils;

const recoil = (t: number) =>
  smoothstep(t, 0, 0.18) - 1.2 * smoothstep(t, 0.26, 0.64) + 0.2 * smoothstep(t, 0.64, 0.92);

export const bodyReaction = (model: T.Object3D, clip: T.AnimationClip) => {
  const joint = (name: string) => {
    const bone = model.getObjectByName(name);

    if (!bone) {
      throw new Error(`Missing reaction joint ${name}`);
    }

    return bone;
  };

  const spine = joint("mixamorigSpine");
  const hips = joint("mixamorigHips");
  const chest = joint("mixamorigSpine1");
  const neck = joint("mixamorigNeck");
  const leftArm = joint("mixamorigLeftArm");
  const rightArm = joint("mixamorigRightArm");
  const leftElbow = joint("mixamorigLeftForeArm");
  const rightElbow = joint("mixamorigRightForeArm");

  const legs = ["Left", "Right"].map((side) => {
    const hip = joint(`mixamorig${side}UpLeg`);
    const toe = joint(`mixamorig${side}ToeBase`);
    const sole = toe.getWorldDirection(new T.Vector3());

    return { hip, toe, rest: Math.atan2(sole.z, sole.y), sign: side === "Left" ? 1 : -1 };
  });

  const guard = clip.tracks
    .filter((track) => /(?:Shoulder|Arm|Hand)\.quaternion$/u.test(track.name))
    .map((track) => ({
      bone: joint(track.name.replace(".quaternion", "")),
      sample: new T.QuaternionLinearInterpolant(track.times, track.values, 4),
    }));

  const axis = new T.Vector3();
  const dashAxis = new T.Vector3();
  const forward = new T.Vector3();
  const lateral = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  const target = new T.Vector3();
  const arc = new T.Quaternion();
  const local = new T.Vector3();
  const rotation = new T.Quaternion();

  const bend = (bone: T.Object3D, radians: number, direction = axis) => {
    bone.getWorldQuaternion(rotation).invert();
    local.copy(direction).applyQuaternion(rotation);
    bone.rotateOnAxis(local, radians);
  };

  const trail = (arm: T.Object3D, elbow: T.Object3D, side: number, dodge: Dodge, free: number) => {
    const far = side === dodge.lead;
    const reach = (far ? 1 : 0.58) - (far ? 0.31 : 1.25) * dodge.plant;
    const weight = dodge.stretch * free;
    target.set(-dodge.x * reach, far ? -0.1 : -0.64, -dodge.z * reach);
    target.addScaledVector(lateral, side * (far ? 0.43 : 0.54)).normalize();
    arm.getWorldQuaternion(rotation).invert();
    local.copy(elbow.position).normalize();
    arc.setFromUnitVectors(local, target.applyQuaternion(rotation));
    rotation.copy(arm.quaternion).multiply(arc);
    arm.quaternion.slerp(rotation, weight);
    arc.setFromAxisAngle(local.set(0, 0, 1), side * (far ? 0.29 : 0.59));
    elbow.quaternion.slerp(arc, weight);
  };

  const lunge = (dodge: Dodge, free: number) => {
    const { x, z, load, lean, plant } = dodge;
    dashAxis.set(z, 0, -x);
    model.getWorldDirection(forward);
    lateral.crossVectors(up, forward);
    const alignment = forward.x * x + forward.z * z;
    const fold = (0.7 - 0.23 * alignment) * lean * free;
    const twist = dodge.lead * alignment * (0.23 + 0.23 * plant) * dodge.stretch * free;
    hips.position.z += (0.21 + 0.057 * plant) * load;

    for (const { hip, toe, rest, sign } of legs) {
      bend(hip, sign * (0.135 + 0.075 * plant) * load, forward);
      toe.getWorldDirection(target);
      const roll = Math.atan2(target.dot(forward), target.y);
      bend(toe, Math.min(0, rest - roll) * load, lateral);
    }

    bend(spine, 0.62 * fold, dashAxis);
    bend(chest, 0.38 * fold, dashAxis);
    bend(chest, twist, up);
    bend(neck, -twist, up);
    bend(neck, -0.83 * fold, dashAxis);
    trail(leftArm, leftElbow, 1, dodge, free);
    trail(rightArm, rightElbow, -1, dodge, free);
  };

  let duration = 0;
  let elapsed = 0;
  let strength = 0;

  return {
    start(seconds: number, { pushX = 0, pushZ = 0 }: Impulse = {}) {
      duration = seconds;
      elapsed = 0;
      axis.set(pushZ, 0, -pushX);
      const force = axis.length();
      strength = force ? 0.63 + 0.37 * smoothstep(force, 6, 35) : 0.78;
      axis.normalize();
    },
    pose(dt: number, fighter: Fighter, cast: number, dodge: Dodge) {
      const { fx, fz, burn, burnTick, chill, shock } = fighter;
      const free = (1 - cast) * (1 - dodge.lean);

      if (free > 0 && (chill > 0 || burn > 0 || shock > 0)) {
        const cold = free * smoothstep(chill, 0, 0.34);
        const shiver = cold * Math.sin(37 * chill);
        const singe = free * smoothstep(burn, 0, 0.24) * recoil(burnTick / 0.27);
        const jolt = free * smoothstep(shock, 0, 0.4) * recoil(((2 - shock) % 0.5) / 0.26);
        chest.rotateX(0.24 * cold + 0.22 * singe - 0.16 * jolt);
        chest.rotateZ(0.045 * shiver + 0.11 * singe);
        neck.rotateX(-0.15 * cold + 0.17 * jolt);
        leftArm.rotateX(0.21 * cold - 0.42 * singe - 0.23 * jolt);
        rightArm.rotateX(0.21 * cold - 0.37 * singe - 0.47 * jolt);
        const tuck = 0.42 * cold + 0.06 * shiver + 0.31 * jolt;
        leftElbow.rotateX(-tuck);
        rightElbow.rotateX(-tuck);
      }

      if (dodge.lean || dodge.stretch || dodge.load) {
        lunge(dodge, 1 - cast);
      }

      if (elapsed >= duration) {
        return 0;
      }

      elapsed += dt;
      const t = Math.min(1, elapsed / duration);

      if (!axis.lengthSq()) {
        axis.set(-fz, 0, fx).normalize();
      }

      const force = strength * (1 - 0.38 * cast);
      const drive = recoil(t) * force;
      const follow = recoil(t - 0.08) * force;
      const side = fx * axis.x + fz * axis.z;
      const back = fx * axis.z - fz * axis.x;
      bend(spine, 0.41 * drive);
      bend(chest, 0.24 * follow);
      chest.rotateY(drive * (0.3 * side + 0.17 * back));
      bend(neck, 0.42 * follow - 0.28 * drive);

      const weight =
        strength * smoothstep(t, 0, 0.21) * (1 - smoothstep(t, 0.4, 1)) * (0.85 - 0.63 * cast);

      const time = clip.duration * (0.09 + 0.53 * t);

      for (const { bone, sample } of guard) {
        rotation.fromArray(sample.evaluate(time));
        bone.quaternion.slerp(rotation, weight);
      }

      leftArm.rotateX(-0.44 * weight);

      return weight;
    },
  };
};
