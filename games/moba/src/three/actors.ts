import * as T from "three";
import { figureFor, JOINT } from "./figures.ts";
import type { Figure } from "./figures.ts";
import { createInk } from "./pixels.ts";
import type { Point } from "./sculpt.ts";

/** How a body is pushed out of its drawn pose this frame. */
export interface Bearing {
  tilt: number;
  flash: number;
  /** The player is the one being hurt: the flash turns red. */
  hurt: boolean;
}

export interface AttackCue {
  startedAt: number;
  resolveAt: number;
  /** A boss blow: a deep wind-up, a fast drop and a held landing. */
  heavy?: boolean;
}

export interface Stance {
  /** Seconds of the body's own clock. */
  time: number;
  /** 0 standing, 1 at a full run. */
  motion: number;
  /** Steps taken so far; every whole number is one footfall. */
  stride: number;
  /** Radians: 0 looks at the camera, a quarter turn looks right. */
  yaw: number;
  /** An attack with no cue, 0 to 1. */
  action?: number;
  /** A spell, 0 to 1. */
  cast?: number;
  /** Toppling over, 0 to 1. */
  fall?: number;
  cue?: AttackCue;
  now?: number;
  bearing?: Bearing;
}

const STILL: Bearing = { flash: 0, hurt: false, tilt: 0 };
const FOLLOW_MS = 230;

const LEAN_BACK = -0.22;

const FLIP_AT = 0.12;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => v * v * (3 - 2 * v);

/** Side and uphill views keep the face in sight, as the pack draws them; only a body
 * walking straight away shows its back. A blow turns further toward its target. */
export const drawnYaw = (yaw: number, blow: number) => {
  const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const away = Math.abs(turn);
  const face = (0.85 + 0.35 * blow) * Math.sin(Math.min(away, 2.2) / 1.4);
  const back = ease(clamp((away - 2.55) / 0.42));

  return Math.sign(turn) * (face + (Math.PI - face) * back);
};

/** Wind-up runs 0 to 1, then the blow runs 0 to 1 and `rest` lets the pose go. */
export const swingOf = ({ cue, now = 0, action = 0 }: Pick<Stance, "action" | "cue" | "now">) => {
  const follow = FOLLOW_MS * (cue?.heavy === true ? 2 : 1);

  if (cue && now >= cue.startedAt && now < cue.resolveAt + follow) {
    if (now < cue.resolveAt) {
      const t = clamp((now - cue.startedAt) / Math.max(1, cue.resolveAt - cue.startedAt));
      const drop = clamp((t - 0.8) / 0.2);

      return { blow: drop * drop * 0.7, rest: 1, wind: ease(clamp(t / 0.7)) };
    }

    const t = (now - cue.resolveAt) / follow;

    return { blow: clamp(0.7 + t * 2.4), rest: 1 - ease(clamp((t - 0.35) / 0.65)), wind: 1 };
  }

  if (action > 0) {
    const t = clamp(action);

    return {
      blow: clamp((t - 0.3) / 0.2),
      rest: 1 - ease(clamp((t - 0.62) / 0.38)),
      wind: ease(clamp(t / 0.3)),
    };
  }

  return { blow: 0, rest: 0, wind: 0 };
};

type Swing = ReturnType<typeof swingOf>;

interface Limb {
  at: [number, number, number];
  turn: [pitch: number, yaw: number, roll: number];
}

interface Pose {
  body: Limb;
  head: Limb;
  right: Limb;
  left: Limb;
  crest: Limb;
}

const limb = ([x, y, z]: Point) => ({ at: [x, y, z], turn: [0, 0, 0] }) satisfies Limb;

const move = (part: Limb, [x, y, z]: Point, turn: Point = [0, 0, 0]) => {
  part.at[0] += x;
  part.at[1] += y;
  part.at[2] += z;
  part.turn[0] += turn[0];
  part.turn[1] += turn[1];
  part.turn[2] += turn[2];
};

type Strike = (pose: Pose, back: number, hit: number, size: number) => void;

const slash: Strike = (pose, back, hit, size) => {
  move(
    pose.right,
    [-3 * back + 15 * hit, (15 * back - 3 * hit) * size, (-9 * back + 17 * hit) * size],
    [-1.15 * back + 1.25 * hit, 0, 0.25 * back - 0.9 * hit],
  );
  move(pose.left, [2 * back, 0, 4 * back - 9 * hit]);
  move(pose.body, [0, -1.5 * hit, 0], [-0.1 * back + 0.24 * hit, -0.35 * back + 0.3 * hit, 0]);
  move(pose.head, [0, 0, 1.5 * hit], [0.06 * hit, 0.2 * back - 0.15 * hit, 0]);
};

const STRIKES: Record<Figure["style"], Strike> = {
  hop(pose, back, hit) {
    move(pose.crest, [0, 13 * hit, 0], [-0.35 * hit, 0, 0]);
    move(pose.body, [0, -3 * back + 6 * hit, 0], [-0.16 * back + 0.3 * hit, 0, 0]);
    move(pose.right, [0, 6 * hit, 5 * hit]);
    move(pose.left, [0, 6 * hit, 5 * hit]);
  },
  shoot(pose, back, hit) {
    const draw = back * (1 - hit);
    move(pose.body, [0, 0, -1.5 * hit], [-0.05 * back, 0, 0]);
    move(pose.left, [-9 * back, 24 * back, 19 * back - 3 * hit], [0.2 * back, 0, 0.3 * back]);
    move(pose.right, [15 * back - 6 * hit, 24 * back, 12 * back - 16 * draw - 9 * hit]);
    move(pose.head, [0, 0, 0], [0.04 * back, 0, 0]);
  },
  slam(pose, back, hit, size) {
    slash(pose, back, hit, size * 1.5);
    move(pose.right, [-8 * back, -14 * back, 14 * back], [0.75 * back + 0.3 * hit, 0, 0.75 * back]);
    move(pose.left, [-6 * back, 6 * back - 10 * hit, 14 * hit]);
  },
  slash,
  throw(pose, back, hit) {
    move(
      pose.right,
      [2 * back, 18 * back - 8 * hit, -10 * back + 27 * hit],
      [-0.8 * back + 1.7 * hit, 0, 0],
    );
    move(pose.body, [0, 0, 0], [-0.12 * back + 0.28 * hit, -0.2 * back + 0.4 * hit, 0]);
    move(pose.left, [0, 3 * back, 7 * back - 8 * hit]);
  },
};

const matrix = new T.Matrix4();
const euler = new T.Euler(0, 0, 0, "YXZ");

const place = (out: T.Matrix4, { at, turn }: Limb) => {
  euler.set(...turn);

  return out.makeRotationFromEuler(euler).setPosition(...at);
};

let seeds = 0;

/** A body from the pack rebuilt with depth: it turns, steps and swings on its own joints. */
export const createActor = (key: string, height: number) => {
  const figure = figureFor(key);
  const { rest, hold, style, stride: reach } = figure;
  const { material, uniforms } = createInk((seeds += 1));
  const mesh = new T.Mesh(figure.geometry, material);
  mesh.frustumCulled = false;
  const root = new T.Group();
  root.add(mesh);
  const size = height / figure.tall;
  let hand = 1;
  const joints = uniforms.joints.value;

  const stand = (stance: Stance) => {
    const { time, motion } = stance;
    const breath = Math.sin(time * 3.4) * (1 - motion);
    const step = Math.sin(stance.stride * Math.PI);

    const pose: Pose = {
      body: { at: [0, breath * 0.7, 0], turn: [0.1 * motion, 0.12 * step * motion, 0] },
      crest: limb(rest.crest),
      head: limb([0, 0, 0]),
      left: limb(rest.left),
      right: limb(rest.right),
    };

    move(
      pose.head,
      [0, breath * 0.8, 0],
      [0, -0.2 * Math.sin(stance.yaw) - 0.1 * step * motion, 0.05 * step * motion],
    );
    move(
      pose.crest,
      [0, 0, 0],
      [-0.16 * motion + 0.09 * Math.sin(time * 5.2), 0, 0.1 * step * motion],
    );
    move(pose.right, [0, breath, step * 6 * motion], [hold[0] + 0.25 * step * motion, 0, hold[1]]);
    move(pose.left, [0, breath, -step * 6 * motion]);

    return pose;
  };

  const strike = (pose: Pose, swing: Swing, cast: number) => {
    const back = swing.wind * (1 - swing.blow) * swing.rest;
    const hit = swing.blow * swing.rest;
    STRIKES[style](pose, back, hit, 1);

    if (cast > 0) {
      const up = Math.sin(Math.min(1, cast * 1.6) * Math.PI);
      move(pose.right, [4 * up, 15 * up, 7 * up], [-0.35 * up, 0, 0]);
      move(pose.left, [-3 * up, 12 * up, 8 * up]);
      move(pose.body, [0, 1.5 * up, 0], [-0.1 * up, 0, 0]);
    }
  };

  const setJoints = (pose: Pose, stance: Stance) => {
    const { stride, motion, fall = 0, time } = stance;
    const trunk = joints[JOINT.body] ?? matrix;
    place(trunk, pose.body);

    for (const [joint, part] of [
      [JOINT.right, pose.right],
      [JOINT.left, pose.left],
    ] as const) {
      const out = joints[joint] ?? matrix;
      place(out, part).premultiply(trunk);
    }

    const headJoint = joints[JOINT.head] ?? matrix;
    const [hx, hy, hz] = rest.head;
    place(headJoint, pose.head);
    headJoint.multiply(matrix.makeTranslation(-hx, -hy, -hz));
    headJoint.premultiply(matrix.makeTranslation(hx, hy, hz)).premultiply(trunk);
    const crest = joints[JOINT.crest] ?? matrix;
    place(crest, pose.crest).premultiply(headJoint);

    for (const [joint, side] of [
      [JOINT.rightFoot, -1],
      [JOINT.leftFoot, 1],
    ] as const) {
      const phase = stride * Math.PI + (side > 0 ? Math.PI : 0);
      const lift = Math.max(0, Math.cos(phase)) * 5.5 * motion;
      euler.set(-0.5 * lift * 0.12 + fall * 0.6 * side, 0, 0);
      (joints[joint] ?? matrix)
        .makeRotationFromEuler(euler)
        .setPosition(side * rest.foot[0], lift, Math.sin(phase) * reach * motion);
    }

    const tip = style === "hop" ? crest : (joints[JOINT.right] ?? matrix);
    const flicker = 1 + 0.16 * Math.sin(time * 21) + 0.08 * Math.sin(time * 34);
    const ty = { hop: 26, shoot: 0, slam: 24, slash: 24, throw: 15 }[style];
    const burn = style === "slash" ? flicker : 1;
    (joints[JOINT.flame] ?? matrix)
      .makeRotationZ(0.12 * Math.sin(time * 13))
      .scale(new T.Vector3(1, burn, 1))
      .setPosition(0, ty, 0)
      .premultiply(tip);
  };

  const pose = (stance: Stance) => {
    const { fall = 0, cast = 0, bearing = STILL } = stance;

    if (style !== "hop" && Math.abs(Math.sin(stance.yaw)) > FLIP_AT) {
      hand = Math.sin(stance.yaw) > 0 ? -1 : 1;
    }

    const yaw = stance.yaw * hand;
    const swing = swingOf(stance);
    const drawn = stand({ ...stance, yaw });
    strike(drawn, swing, cast);
    mesh.scale.set(size * hand, size, size);
    setJoints(drawn, stance);
    mesh.rotation.set(
      LEAN_BACK,
      drawnYaw(yaw, swing.blow * swing.rest) * hand,
      (-bearing.tilt * Math.PI) / 180 - Math.sin(stance.yaw) * fall * 1.4,
      "ZXY",
    );
    const flash = clamp(bearing.flash) * 0.85;
    uniforms.flash.value.set(1, bearing.hurt ? 0.2 : 1, bearing.hurt ? 0.2 : 1, flash);
  };

  pose({ motion: 0, stride: 0, time: 0, yaw: 0 });

  const echo = (color: number) => {
    const ink = createInk();
    const tint = new T.Color().setHex(color, T.LinearSRGBColorSpace);
    ink.uniforms.flash.value.set(tint.r, tint.g, tint.b, 1);

    for (const [i, joint] of joints.entries()) {
      ink.uniforms.joints.value[i]?.copy(joint);
    }

    const ghost = new T.Mesh(figure.geometry, ink.material);
    ghost.frustumCulled = false;
    mesh.updateWorldMatrix(true, false);
    ghost.applyMatrix4(mesh.matrixWorld);

    return {
      mesh: ghost,
      fade(left: number) {
        ink.uniforms.fade.value = left;
      },
      dispose() {
        ghost.removeFromParent();
        ink.material.dispose();
      },
    };
  };

  return {
    root,
    pose,
    echo,
    dispose() {
      material.dispose();
    },
  };
};
