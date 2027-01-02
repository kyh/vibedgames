import * as T from "three";
import { sampleClip } from "./library.ts";
import type { Clip } from "./library.ts";
import type { Limbs } from "./limbs.ts";
import type { Figure, Frame } from "./rig.ts";
import { sides } from "./skeleton.ts";
import type { Pose } from "./skeleton.ts";

const { clamp, damp, lerp, smoothstep, euclideanModulo } = T.MathUtils;

/** Top speed without any spell on, in metres a second. */
export const fullSpeed = 5.6;

const strides = {
  run: [3.5, 0.55],
  sprint: [3.74, -0.02],
  run_lean: [4.38, 0.03],
  run_heavy: [5.3, 0.04],
  walk: [1.53, 0.52],
} as const;

export type Run = Exclude<keyof typeof strides, "walk">;

interface Style {
  run: Run;
  /** Two steps at full speed, in seconds. */
  period: number;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export const gait = (
  clips: Map<string, Clip>,
  frame: Frame,
  body: Figure,
  limb: Limbs,
  style: Style,
) => {
  const clip = (name: string) => {
    const found = clips.get(name);

    if (!found) {
      throw new Error(`Missing motion ${name}`);
    }

    return found;
  };

  const walk = clip("walk");
  const running = clip(style.run);
  const upright = clip("run");
  const lift = { Left: 0, Right: 0 };
  const ankle = new T.Vector3();
  const knee = new T.Vector3();
  const foot = new T.Quaternion();
  const toe = new T.Quaternion();
  const turn = new T.Quaternion();
  const vertical = new T.Vector3(0, 1, 0);
  let phase = 0.06;
  let way = 0;
  let pace = 0;
  let backward = false;
  let moving = 0;
  let walks = true;

  const state = {
    moving: 0,
    speed: 0,
    way: 0,
    backward: false,
    phase: 0,
    planted: { Left: true, Right: true },
    changed: false,
  };

  const sampleAt = (
    from: Clip,
    [, touch]: readonly [number, number],
    out: Pose,
    heights: { Left: number; Right: number },
  ) => {
    sampleClip(from, euclideanModulo(phase + touch, 1) * from.seconds, out, heights);
  };

  return {
    state,
    clear() {
      moving = 0;
      pace = 0;
      way = 0;
      backward = false;
    },
    step(side: number, ahead: number, dt: number) {
      const speed = Math.hypot(side, ahead);
      const towards = Math.atan2(side, ahead);

      if (speed > 0.3) {
        backward = Math.abs(towards) > (backward ? 1.45 : 2);
        const goal = backward ? wrap(towards - Math.PI) : towards;
        const turned = clamp((goal - way) * (1 - Math.exp(-15 * dt)), -15 * dt, 15 * dt);
        way = moving < 0.05 ? goal : way + turned;
      }

      pace = moving < 0.05 ? speed : damp(pace, speed, 18, dt);
      const goal = smoothstep(speed, 0.25, 1.5);
      moving = clamp(moving + clamp(goal - moving, -dt / 0.18, dt / 0.15), 0, 1);

      if (moving === 0) {
        phase = backward ? 0.3 : 0.56;
      }

      const [own] = strides[style.run];
      const quick = Math.sqrt(Math.max(speed, 0.5) / fullSpeed);
      const slowing = speed < 0.85 * pace;
      const slow = walks ? pace < 2.25 : pace < 1.9 && !slowing;
      state.changed = slow !== walks && moving > 0;
      walks = slow;
      const long = ((style.period * fullSpeed) / frame.leg) * quick;
      const stride = walks ? strides.walk[0] * clamp(pace / 1.4, 0.55, 1.3) : long;
      phase = euclideanModulo(phase + ((backward ? -1 : 1) * speed * dt) / (stride * frame.leg), 1);
      state.moving = smoothstep(moving, 0, 1);
      state.speed = pace;
      state.way = way;
      state.backward = backward;
      state.phase = phase;

      return stride / (walks ? strides.walk[0] : own);
    },
    pose(out: Pose, stretch: number, away: number) {
      if (walks) {
        sampleAt(walk, strides.walk, out, lift);
      } else if (backward) {
        sampleAt(upright, strides.run, out, lift);
      } else {
        sampleAt(running, strides[style.run], out, lift);
      }

      body.place(out);
      turn.setFromAxisAngle(vertical, away);

      for (const side of sides) {
        const ball = body.placed[`${side}ToeBase`];
        const { Hips: hips } = body.placed;
        foot.copy(body.turned[`${side}Foot`]).premultiply(turn);
        toe.copy(body.turned[`${side}ToeBase`]).premultiply(turn);
        ankle.subVectors(ball, hips);
        ankle.z *= lerp(stretch, 1, smoothstep(lift[side], 0.06, 0.3));
        ankle.applyQuaternion(turn).add(hips);
        knee.copy(frame.link[`${side}ToeBase`]).applyQuaternion(foot);
        ankle.sub(knee);
        knee.copy(body.placed[`${side}Leg`]).sub(body.placed[`${side}UpLeg`]);
        knee.z += 0.35;
        knee.applyQuaternion(turn);
        limb.leg(out, side, ankle, knee, foot);
        limb.set(out, `${side}ToeBase`, toe);
        state.planted[side] = lift[side] < 0.014;
      }

      out.grip.Left = 0.55;
      out.grip.Right = 0.55;
    },
  };
};
