import * as T from "three";
import { markDuration } from "./heroes.ts";

const gestures = {
  magic_1h_forward: { frames: [0.296, 0.43, 0.52, 0.67], windup: 0.022, settle: 0.46 },
  magic_1h_sweep: { frames: [0.194, 0.3, 0.375, 0.485], windup: 0.022, settle: 0.54 },
  magic_1h_upward: { frames: [0.16, 0.34, 0.415, 0.6], windup: 0.065, settle: 0.58 },
  magic_2h_beam: { frames: [0.19, 0.282, 0.5, 0.825], windup: 0.035, settle: 0.63 },
  magic_2h_blast: { frames: [0.44, 0.565, 0.63, 0.79], windup: 0.09, settle: 0.47 },
  magic_2h_slam: { frames: [0.335, 0.46, 0.515, 0.66], windup: 0.105, settle: 0.47 },
} as const;

const releasePhase = 0.23;
const slamPhase = 0.27;
const chargeTime = 0.17;
const recoveryPhase = 0.46;
const spellTime = 0.82;
const shotTime = 0.44;

const isPrimary = (name: string) => name === "magic_1h_forward" || name === "magic_1h_sweep";

const kick = (t: number) => {
  const { smoothstep } = T.MathUtils;

  return smoothstep(t, 0, 0.048) - smoothstep(t, 0.048, 0.176);
};

export const castDuration = (kind: string, spell?: string) => {
  if (kind === "flare") {
    return shotTime + 0.14;
  }

  if (kind === "storm") {
    return spell === undefined
      ? spellTime + chargeTime
      : markDuration(spell) + spellTime * recoveryPhase;
  }

  return spellTime;
};

export const downbeat = (seconds: number) => seconds - Math.min(seconds, spellTime) * recoveryPhase;

const releasePose = (name?: string) => (name === "magic_2h_slam" ? slamPhase : releasePhase);

const extraHold = (name: string, duration: number) =>
  name === "magic_1h_upward" ? Math.max(0, duration - spellTime) : 0;

export const releaseTime = (name: string, duration: number) => {
  const time = isPrimary(name)
    ? Math.min(duration, shotTime)
    : duration - extraHold(name, duration);

  return time * releasePose(name);
};

const castPhase = (name: string, duration: number, elapsed: number) => {
  if (isPrimary(name) && duration >= shotTime) {
    const tail = (duration - shotTime) * T.MathUtils.smoothstep(elapsed, 0.146, duration);

    const snap =
      T.MathUtils.smoothstep(elapsed, 0.024, 0.059) - T.MathUtils.smoothstep(elapsed, 0.059, 0.101);

    return Math.min(1, (elapsed + 0.009 * snap - tail) / shotTime);
  }

  const hold = extraHold(name, duration);

  if (hold === 0) {
    return Math.min(1, elapsed / duration);
  }

  const ramp = 0.064;
  const span = hold + 0.065;
  const t = T.MathUtils.clamp(elapsed - 0.19, 0, span + ramp);
  const start = Math.max(0, ramp - t);
  const end = Math.max(0, t - span);
  const delay = (hold / span) * (t - 0.5 * ramp + (start * start - end * end) / (2 * ramp));

  return Math.min(1, (elapsed - delay) / (duration - hold));
};

const blastStance = [0.44, 0.52, 0.51, 0.57] as const;

const authoredTime = (name: keyof typeof gestures, phase: number, braced = false) => {
  const { frames, windup, settle } = gestures[name];
  const [draw, release, hold, recover] = braced ? blastStance : frames;

  const { smoothstep } = T.MathUtils;
  const peak = releasePose(name);

  return (
    draw +
    (release - draw) * smoothstep(phase, windup, peak) +
    (hold - release) * smoothstep(phase, peak, settle) +
    (recover - hold) * smoothstep(phase, settle, 1)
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
  root: T.Group,
  spine: T.Object3D,
  hips: T.Object3D,
  rightArm: T.Object3D,
) => {
  const leftArm = spine.getObjectByName("mixamorigLeftArm");
  const leftElbow = leftArm?.getObjectByName("mixamorigLeftForeArm");
  const rightElbow = rightArm.getObjectByName("mixamorigRightForeArm");
  const chest = spine.getObjectByName("mixamorigSpine2");
  const neck = spine.getObjectByName("mixamorigNeck");

  const hand = rightArm.getObjectByName("mixamorigRightHand");

  if (!leftArm || !leftElbow || !rightElbow || !hand || !chest || !neck) {
    throw new Error("Missing casting joints");
  }

  const shoulder = new T.Vector3();
  const reachVector = new T.Vector3();
  const localAxis = new T.Vector3();
  const inverse = new T.Quaternion();
  const correction = new T.Quaternion();
  const target = new T.Quaternion();
  const corrected = new T.Quaternion();

  const sweep = (bone: T.Object3D, x: number, y: number, z: number, amount: number) => {
    bone.getWorldQuaternion(inverse).invert();
    localAxis.set(x, y, z).applyQuaternion(root.quaternion).applyQuaternion(inverse);
    bone.rotateOnAxis(localAxis, amount);
  };

  let cast:
    | {
        upper: T.AnimationAction;
        lower: T.AnimationAction;
        motion: ReturnType<typeof castMotion>;
        seconds: number;
      }
    | undefined;

  let elapsed = 0;
  let discharge = Infinity;
  let phase = 1;
  let carry = 0;
  let blast = false;
  let stance = 0;
  let spread = 0;
  let pivot = 0;
  let lift = 0;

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
    cancel() {
      stop();
      carry = 0;
      phase = 1;
      elapsed = 0;
    },
    start(motion: ReturnType<typeof castMotion>, seconds: number, spell: string) {
      stop();
      elapsed = 0;
      carry = phase < 1 ? 1 : 0;
      blast = (spell === "nova" || spell === "mend") && motion.name === "magic_2h_blast";
      discharge = Infinity;

      if (spell === "flare" || spell === "nova") {
        discharge = releaseTime(motion.name, seconds);
      } else if (spell === "storm") {
        discharge = downbeat(seconds);
      }

      cast = { motion, seconds, upper: play(motion.arms), lower: play(motion.legs) };

      return carry > 0;
    },
    update(dt: number, planted: number) {
      pivot = 0;
      spread = 0;
      lift = 0;

      if (!cast) {
        return 0;
      }

      elapsed += dt;
      phase = castPhase(cast.motion.name, cast.seconds, elapsed);

      if (phase === 1) {
        carry = 0;
        stop();

        return 0;
      }

      const { smoothstep } = T.MathUtils;
      const rise = smoothstep(phase, 0, 0.17);
      const { name, arms, legs } = cast.motion;
      const { settle } = gestures[name];
      carry = carry > 0 ? 1 - rise : 0;
      const weight = (carry > 0 ? 1 : rise) * (1 - smoothstep(phase, settle, 1));

      if (isPrimary(name)) {
        const step = smoothstep(phase, 0, 0.27);
        const recover = smoothstep(phase, 0.61, 0.93);
        const stride = step - recover;
        spread = stride * (name === "magic_1h_sweep" ? 1.12 : 0.79);
        lift = 0.082 * Math.sin(Math.PI * stride);
        pivot = 1 - smoothstep(phase, 0.85, 1);
      } else if (name === "magic_1h_upward" || name === "magic_2h_slam" || blast) {
        const step = smoothstep(phase, 0.018, 0.22);
        const recover = smoothstep(phase, 0.58, 0.94);
        spread = step - recover;
        lift = 0.129 * Math.sin(Math.PI * spread);
        pivot = 1 - smoothstep(phase, 0.85, 1);
      } else if (name === "magic_2h_beam") {
        pivot = weight;
      }

      cast.upper.time = authoredTime(name, phase) * arms.duration;
      cast.lower.time = blast ? authoredTime(name, phase, true) * legs.duration : cast.upper.time;
      cast.upper.setEffectiveWeight(weight);
      stance = weight * planted;
      cast.lower.setEffectiveWeight(stance * (isPrimary(name) ? 0.27 : 1));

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
      const { smoothstep } = T.MathUtils;

      if (isPrimary(name)) {
        const draw = smoothstep(phase, 0, 0.074) - smoothstep(phase, 0.078, 0.195);
        const tuck = smoothstep(phase, 0.022, 0.09) - smoothstep(phase, 0.09, 0.166);
        hips.position.y -= 0.055 * draw * stance;
        sweep(chest, 0, 1, 0, -0.31 * draw);
        sweep(neck, 0, 1, 0, 0.25 * draw);
        sweep(rightArm, 1, 0, 0, -0.61 * draw);
        sweep(rightElbow, 1, 0, 0, -0.49 * tuck);
        sweep(leftArm, 0, 1, 0, -0.38 * draw);
        sweep(leftArm, 1, 0, 0, -0.33 * draw);
      } else {
        const gather = smoothstep(phase, 0, 0.115) - smoothstep(phase, 0.117, 0.218);
        const high = name === "magic_1h_upward" || name === "magic_2h_slam";
        const arch = high ? 0.22 : 0.12;
        sweep(spine, 1, 0, 0, -arch * gather);
        sweep(neck, 1, 0, 0, arch * gather);
        sweep(chest, 0, 1, 0, -0.18 * gather);
        sweep(leftArm, 1, 0, 0, (high ? 0.42 : 0.21) * gather);
        sweep(rightElbow, 1, 0, 0, (high ? -0.3 : -0.55) * gather);
        sweep(rightArm, 0, 1, 0, 0.16 * gather);
      }

      if (blast) {
        const drive =
          weight * smoothstep(phase, 0.13, releasePhase) * (1 - smoothstep(phase, 0.5, 0.8));

        const twist = drive * stance;
        spine.rotateX(0.26 * twist);
        spine.rotateY(0.42 * twist);
        spine.rotateZ(-0.24 * twist);
        leftArm.rotateX(0.44 * drive);
        rightArm.rotateX(0.24 * drive);
        rightElbow.rotateX(-1.02 * drive);
        const thrust = drive * (0.82 + 0.39 * smoothstep(phase, 0.19, 0.36));
        sweep(rightArm, 0, 1, 0, thrust);
        sweep(rightArm, 1, 0, 0, 0.24 * thrust);
        sweep(leftArm, 0, 0, 1, -0.46 * thrust);
      }

      if (name === "magic_1h_upward") {
        const charge = weight * smoothstep(phase, 0.06, 0.24);

        const wind =
          charge * (smoothstep(elapsed - discharge, -0.38, -0.19) - smoothstep(phase, 0.39, 0.55));

        const strike = charge * smoothstep(phase, 0.387, 0.54);
        const settle = strike * smoothstep(phase, 0.655, 0.91);
        const carryThrough = strike * smoothstep(phase, 0.52, 0.69);
        hips.position.z += (0.063 * charge + 0.221 * strike - 0.18 * settle) * stance;
        hips.position.x += (0.196 * strike - 0.097 * settle - 0.056 * wind) * stance;
        hips.position.z += 0.043 * wind * stance;
        spine.rotateZ(-0.12 * wind);
        rightElbow.rotateX(-0.31 * wind);
        hips.position.y += 0.186 * strike * stance;
        spine.rotateY(-0.15 * charge + 0.46 * strike + 0.27 * carryThrough - 0.35 * settle);
        spine.rotateX(0.53 * strike - 0.27 * settle);
        rightArm.rotateX(1.27 * strike + 0.39 * carryThrough - 0.51 * settle);
        sweep(rightArm, 0, 1, 0, -1.03 * strike + 1.11 * carryThrough);
        sweep(rightArm, 0, 0, 1, 0.48 * strike - 0.31 * carryThrough);
        rightElbow.rotateX(-0.32 * settle);
        sweep(leftArm, 1, 0, 0, 1.26 * charge - 0.48 * settle);
        sweep(leftArm, 0, 0, 1, 0.49 * charge - 0.21 * strike);
        leftElbow.rotateX(-0.27 * charge);
      }

      if (isPrimary(name)) {
        const cut = name === "magic_1h_sweep";
        const push = smoothstep(phase, 0.08, 0.34) - smoothstep(phase, 0.48, 0.83);
        const dip = smoothstep(phase, 0.028, 0.24) - smoothstep(phase, 0.33, 0.69);
        const returnSwing = smoothstep(phase, 0.34, 0.62) - smoothstep(phase, 0.62, 0.98);

        hips.position.z += stance * ((cut ? 0.228 : 0.116) * dip + 0.053 * push);
        hips.position.x += stance * ((cut ? 0.075 : 0.061) * push + 0.048 * returnSwing);
        hips.position.y += stance * (0.105 * push - 0.032 * returnSwing);
        sweep(spine, 1, 0, 0, stance * ((cut ? 0.25 : 0.11) * dip - 0.12 * returnSwing));
        sweep(spine, 0, 1, 0, weight * (cut ? 0.33 : -0.24) * returnSwing);
        sweep(leftArm, 0, 0, 1, stance * (0.21 * push - 0.22 * returnSwing));

        const reach = smoothstep(phase, 0.095, releasePhase) * (1 - smoothstep(phase, 0.38, 0.57));
        const gather = weight * (1 - smoothstep(phase, 0.08, releasePhase));
        const extend = weight * smoothstep(phase, 0.07, 0.2);
        const release = extend * smoothstep(phase, 0.31, 0.53);
        const relax = extend * smoothstep(phase, 0.45, 0.76);

        spine.rotateX(-0.19 * gather + 0.14 * extend * moving - 0.22 * release + 0.13 * relax);
        spine.rotateZ(0.13 * gather - 0.16 * release);
        leftArm.rotateX(0.64 * extend - 0.32 * relax);
        leftElbow.rotateX(-0.55 * extend);
        rightArm.rotateX(-0.24 * gather - 0.39 * release + 0.57 * relax);
        rightElbow.rotateX(-0.37 * gather - 0.58 * release + 0.31 * relax);

        if (!cut) {
          const chop = smoothstep(phase, 0.34 + 0.12 * moving, 0.615);
          const follow = weight * chop;
          sweep(spine, 1, 0, 0, 0.24 * follow);
          sweep(spine, 0, 1, 0, -0.32 * follow);
          sweep(rightArm, 1, 0, 0, 1.54 * follow);
          sweep(rightArm, 0, 1, 0, -0.62 * follow);
          sweep(leftArm, 1, 0, 0, 0.52 * follow);
        }

        if (!reach) {
          return;
        }

        rightArm.getWorldPosition(shoulder);
        hand.getWorldPosition(reachVector);
        inverse.copy(root.quaternion).invert();
        reachVector.sub(shoulder).applyQuaternion(inverse);
        shoulder.sub(root.position).applyQuaternion(inverse);
        const span = Math.max(0.1, Math.hypot(reachVector.x, reachVector.z));
        const desired = Math.asin(T.MathUtils.clamp((-0.09 - shoulder.x) / span, -0.7, 0.7));
        const angle = Math.atan2(reachVector.x, reachVector.z);
        const yaw = T.MathUtils.clamp(desired - angle, -0.61, 0.61);
        sweep(rightArm, 0, 1, 0, yaw * reach * weight);
      }
    },
    recoil() {
      const t = elapsed - discharge;

      if (!cast || t <= 0 || t >= 0.23) {
        return;
      }

      const { name } = cast.motion;
      const primary = isPrimary(name);
      const slam = name === "magic_2h_slam";
      const arm = kick(t - (primary ? 0.009 : 0));
      const shoulderKick = kick(t - 0.012);
      const brace = kick(t - 0.029);
      const force = primary ? 1 : 1.2;
      sweep(spine, 1, 0, 0, -0.2 * brace * force);
      sweep(chest, 1, 0, 0, -0.105 * shoulderKick * force);
      sweep(neck, 1, 0, 0, 0.24 * brace * force);

      if (primary) {
        sweep(chest, 0, 1, 0, -0.21 * shoulderKick);
        sweep(rightArm, 1, 0, 0, (name === "magic_1h_forward" ? 0.295 : 0.39) * arm);
        sweep(rightElbow, 1, 0, 0, -0.96 * arm);
        sweep(leftArm, 1, 0, 0, 0.21 * brace);
      } else if (name !== "magic_1h_upward") {
        const rebound = slam ? -0.24 * shoulderKick : 0.36 * arm;
        sweep(rightArm, 1, 0, 0, rebound);
        sweep(leftArm, 1, 0, 0, rebound);
      }
    },
    get lowerWeight() {
      return cast?.lower.getEffectiveWeight() ?? 0;
    },
    get pivot() {
      return pivot;
    },
    get spread() {
      return spread;
    },
    get lift() {
      return lift;
    },
    get carry() {
      return carry;
    },
    get phase() {
      return phase;
    },
    get elapsed() {
      return elapsed;
    },
  };
};
