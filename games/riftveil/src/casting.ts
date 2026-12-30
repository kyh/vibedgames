import * as T from "three";

const gestures = {
  magic_1h_forward: [0.26, 0.43, 0.52, 0.67],
  magic_1h_sweep: [0.17, 0.3, 0.375, 0.485],
  magic_1h_upward: [0.16, 0.34, 0.415, 0.6],
  magic_2h_beam: [0.19, 0.282, 0.5, 0.825],
  magic_2h_blast: [0.44, 0.565, 0.63, 0.79],
  magic_2h_slam: [0.335, 0.46, 0.515, 0.66],
} as const;

export const releasePhase = 0.23;

const authoredTime = (name: keyof typeof gestures, phase: number) => {
  const [draw, release, hold, recover] = gestures[name];
  const { smoothstep } = T.MathUtils;

  return (
    draw +
    (release - draw) * smoothstep(phase, 0.022, releasePhase) +
    (hold - release) * smoothstep(phase, releasePhase, 0.56) +
    (recover - hold) * smoothstep(phase, 0.56, 1)
  );
};

export const castMotion = (
  name: keyof typeof gestures,
  [legs, arms]: readonly T.AnimationClip[],
) => {
  const axis = legs?.tracks.find((track) => track.name === "mixamorigHips.quaternion");

  if (!legs || !arms || !axis) {
    throw new Error(`Incomplete cast ${name}`);
  }

  const hips = new T.QuaternionLinearInterpolant(axis.times, axis.values, 4);

  return { legs, arms, hips, name };
};

export const castLayer = (
  mixer: T.AnimationMixer,
  spine: T.Object3D,
  hips: T.Object3D,
  rightArm: T.Object3D,
) => {
  const worldY = new T.Vector3();
  const inverse = new T.Quaternion();
  const correction = new T.Quaternion();
  const target = new T.Quaternion();
  const corrected = new T.Quaternion();

  let cast:
    | {
        upper: T.AnimationAction;
        lower: T.AnimationAction;
        motion: ReturnType<typeof castMotion>;
        seconds: number;
      }
    | undefined;

  let elapsed = 0;
  let phase = 1;

  const stop = () => {
    cast?.upper.stop();
    cast?.lower.stop();
    cast = undefined;
  };

  const play = (clip: T.AnimationClip) => {
    const action = mixer.clipAction(clip).reset().play();
    action.paused = true;

    return action;
  };

  return {
    start(motion: ReturnType<typeof castMotion>, seconds: number) {
      stop();
      elapsed = 0;
      cast = { motion, seconds, upper: play(motion.arms), lower: play(motion.legs) };
    },
    update(dt: number, strength: number, planted: number) {
      if (!cast) {
        return 0;
      }

      elapsed += dt;
      phase = Math.min(1, elapsed / cast.seconds);

      if (phase === 1) {
        stop();

        return 0;
      }

      const { smoothstep } = T.MathUtils;
      const weight = strength * smoothstep(phase, 0, 0.13) * (1 - smoothstep(phase, 0.55, 1));
      const t = authoredTime(cast.motion.name, phase) * cast.motion.arms.duration;
      cast.upper.time = t;
      cast.lower.time = t;
      cast.upper.setEffectiveWeight(weight);
      cast.lower.setEffectiveWeight(weight * planted);

      return weight;
    },
    align(weight: number, turn: number, moving: number) {
      spine.rotateY(-turn * (0.72 + 0.28 * weight));

      if (!cast || !weight) {
        return;
      }

      // WARNING: Locomotion replaces the authored hip turn. Carry that rotation into the torso.
      target.fromArray(cast.motion.hips.evaluate(cast.upper.time));
      correction.copy(hips.quaternion).invert().multiply(target);
      corrected.copy(spine.quaternion).premultiply(correction);
      corrected.rotateTowards(
        spine.quaternion,
        Math.max(0, corrected.angleTo(spine.quaternion) - 1.3),
      );
      spine.quaternion.slerp(corrected, weight);

      const { name } = cast.motion;

      if (moving && (name === "magic_1h_forward" || name === "magic_1h_sweep")) {
        const { smoothstep } = T.MathUtils;
        const reach = smoothstep(phase, 0.095, releasePhase) * (1 - smoothstep(phase, 0.38, 0.57));
        rightArm.getWorldQuaternion(inverse).invert();
        worldY.set(0, 1, 0).applyQuaternion(inverse);
        rightArm.rotateOnAxis(worldY, -0.42 * reach * weight * moving);
      }
    },
    get phase() {
      return phase;
    },
  };
};
