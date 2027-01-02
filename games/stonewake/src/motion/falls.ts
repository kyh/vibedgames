import * as T from "three";
import {
  blownAhead,
  blownBack,
  blownOver,
  buckled,
  crumpled,
  felled,
  toppled,
  whirled,
} from "./moves/deaths.ts";
import { tumbleAhead, tumbleBack, tumbleRound } from "./moves/shared.ts";
import type { Figure, Frame } from "./rig.ts";
import { sides } from "./skeleton.ts";
import type { Joint, Pose } from "./skeleton.ts";
import { mirror, newStance } from "./stance.ts";
import type { drafting } from "./stance.ts";
import { bend } from "./sway.ts";
import { compile } from "./track.ts";

const { clamp, smoothstep } = T.MathUtils;

const tracks = {
  tumbleBack: { track: compile(tumbleBack, 0), drop: 0.3, stands: false, bounce: 0 },
  tumbleAhead: { track: compile(tumbleAhead, 0), drop: 0.3, stands: false, bounce: 0 },
  tumbleRound: { track: compile(tumbleRound, 0), drop: 0.3, stands: false, bounce: 0 },
  blownBack: { track: compile(blownBack, 0), drop: 0.44, stands: false, bounce: 0.1 },
  blownAhead: { track: compile(blownAhead, 0), drop: 0.42, stands: false, bounce: 0.07 },
  blownOver: { track: compile(blownOver, 0), drop: 0.44, stands: false, bounce: 0 },
  whirled: { track: compile(whirled, 0), drop: 0.44, stands: false, bounce: 0.07 },
  buckled: { track: compile(buckled, 0), drop: 0.4, stands: true, bounce: 0.04 },
  felled: { track: compile(felled, 0), drop: 0.44, stands: true, bounce: 0.04 },
  toppled: { track: compile(toppled, 0), drop: 0.44, stands: false, bounce: 0.07 },
  crumpled: { track: compile(crumpled, 0), drop: 0.5, stands: true, bounce: 0 },
};

type Name = keyof typeof tracks;

export interface Fall {
  /**
   * In `tracks`, `drop` is how long a body that stays on the ground takes to fall. One that
   * `stands` comes down over its feet, the others drop by their weight. `bounce` is in metres.
   */
  name: Name;
  /** Radians from the way of the push to where the body faces. */
  facing: number;
  /** Left and right change places. */
  mirrored: boolean;
}

const trunk = new Set<Joint>(["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"]);

const oneOf = (names: readonly [Name, ...Name[]], turn: number) =>
  names[turn % names.length] ?? names[0];

/** Picks how a heavy blow throws a body. `turn` counts blows, so they differ. */
export const pickTumble: (frontal: boolean, turn: number) => Fall = (frontal, turn) => {
  const round = turn % 3 === 2;
  const over = frontal ? "tumbleBack" : "tumbleAhead";

  return {
    name: round ? "tumbleRound" : over,
    facing: frontal === round ? 0 : Math.PI,
    mirrored: turn % 2 === 1,
  };
};

/**
 * Picks a death. `from` is the way of the push as the fighter sees it: 0 from behind, positive to
 * the left.
 */
export const pickDeath: (from: number, force: number, turn: number) => Fall = (
  from,
  force,
  turn,
) => {
  const mirrored = turn % 4 > 1;
  const far = Math.abs(from);

  if (force < 0.2) {
    return { name: "crumpled", facing: -from, mirrored };
  }

  if (force <= 0.62 && far > 0.9 && far < 2.2 && turn % 3 < 2) {
    const left = from > 0;

    return { name: "toppled", facing: left ? -Math.PI / 2 : Math.PI / 2, mirrored: !left };
  }

  if (far < Math.PI / 2) {
    const names = force > 0.62 ? (["blownAhead"] as const) : (["felled", "blownAhead"] as const);

    return { name: oneOf(names, turn), facing: 0, mirrored };
  }

  const names =
    force > 0.62
      ? (["blownOver", "blownBack", "whirled"] as const)
      : (["whirled", "buckled", "blownBack"] as const);

  return { name: oneOf(names, turn), facing: Math.PI, mirrored };
};

/**
 * Poses a body that is thrown, rolls, or lies on the floor. Its `time` is 0 at the blow and 1 on
 * the floor. From there on it counts seconds. `limp` lets the limbs sink to the floor at the end.
 */
export const falling = (frame: Frame, body: Figure, draft: ReturnType<typeof drafting>) => {
  const stance = newStance();
  const point = new T.Vector3();
  const axis = new T.Vector3();

  const part = (root: Joint, tip: Joint, rest: readonly Joint[]) => ({
    root,
    tip,
    skin: frame.probes.filter(({ joint }) => rest.includes(joint)),
  });

  type Part = ReturnType<typeof part>;

  const limp = sides.flatMap((side) => [
    part(`${side}UpLeg`, `${side}Foot`, [`${side}Leg`, `${side}Foot`, `${side}ToeBase`]),
    part(`${side}Leg`, `${side}Foot`, [`${side}Foot`, `${side}ToeBase`]),
    part(`${side}Arm`, `${side}Hand`, [`${side}ForeArm`, `${side}Hand`]),
    part(`${side}ForeArm`, `${side}Hand`, [`${side}Hand`]),
  ]);

  const lowest = (pose: Pose, joints?: ReadonlySet<Joint>) => {
    body.place(pose);
    let low = Infinity;

    for (const { joint, at } of frame.probes) {
      if (joints?.has(joint) !== false) {
        low = Math.min(low, body.touch(joint, at, point).y);
      }
    }

    return low;
  };

  const drop = (pose: Pose, { root, tip, skin }: Part, floor: number, slack: number) => {
    const from = body.placed[root];
    axis.subVectors(body.placed[tip], from).setY(0).normalize();
    axis.set(axis.z, 0, -axis.x);
    let low = -1.3;
    let high = 1.3;

    for (let i = 0; i < 8; i += 1) {
      const angle = (low + high) / 2;
      let gap = Infinity;

      for (const { joint, at } of skin) {
        body.touch(joint, at, point).sub(from).applyAxisAngle(axis, angle);
        gap = Math.min(gap, from.y + point.y - floor);
      }

      if (gap > 0) {
        low = angle;
      } else {
        high = angle;
      }
    }

    bend(body, pose, root, axis, low * slack);
    body.place(pose);
  };

  return {
    drop: ({ name }: Fall) => tracks[name].drop,
    pose(
      out: Pose,
      { name, mirrored }: Fall,
      { time, height, limp: how }: Record<"height" | "limp" | "time", number>,
    ) {
      const { track, stands, bounce } = tracks[name];
      track.read(time, stance);

      if (mirrored) {
        mirror(stance);
      }

      draft(stance, out);
      const weight = how > 0 ? clamp((time - 0.1) / 0.86, 0, 1) ** 2 : smoothstep(time, 0.3, 0.96);
      const rest = stands ? 1 : weight;
      const again = clamp((time - 1) / 0.24, 0, 1);
      const calm = 1 + 0.3 * (track.seconds - 1);
      const slack = how * smoothstep(time, calm, calm + 0.3);
      let ground = Infinity;

      if (slack > 0) {
        const floor = lowest(out, trunk);

        for (const limb of limp) {
          drop(out, limb, floor, slack);
        }

        ground = floor;
      }

      const low = Math.min(lowest(out) + 0.03 * slack, ground);
      const gap = low * (1 - rest);
      out.hips.y -= (low * rest + Math.min(0, gap + height)) / frame.leg;
      out.hips.y += (4 * bounce * again * (1 - again)) / frame.leg;
    },
  };
};
