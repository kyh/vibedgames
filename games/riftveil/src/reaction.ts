import * as T from "three";

export const hitTime = 0.36;

export interface Impulse {
  pushX?: number;
  pushZ?: number;
}

const { smoothstep } = T.MathUtils;

const recoil = (t: number) =>
  smoothstep(t, 0, 0.18) - 1.2 * smoothstep(t, 0.26, 0.64) + 0.2 * smoothstep(t, 0.64, 0.92);

export const hitReaction = (model: T.Object3D, clip: T.AnimationClip) => {
  const joint = (name: string) => {
    const bone = model.getObjectByName(name);

    if (!bone) {
      throw new Error(`Missing reaction joint ${name}`);
    }

    return bone;
  };

  const spine = joint("mixamorigSpine");
  const chest = joint("mixamorigSpine1");
  const neck = joint("mixamorigNeck");
  const leftArm = joint("mixamorigLeftArm");

  const guard = clip.tracks
    .filter((track) => /(?:Shoulder|Arm|Hand)\.quaternion$/u.test(track.name))
    .map((track) => ({
      bone: joint(track.name.replace(".quaternion", "")),
      sample: new T.QuaternionLinearInterpolant(track.times, track.values, 4),
    }));

  const axis = new T.Vector3();
  const local = new T.Vector3();
  const rotation = new T.Quaternion();

  const bend = (bone: T.Object3D, radians: number) => {
    bone.getWorldQuaternion(rotation).invert();
    local.copy(axis).applyQuaternion(rotation);
    bone.rotateOnAxis(local, radians);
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
    pose(dt: number, fx: number, fz: number, cast: number) {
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
