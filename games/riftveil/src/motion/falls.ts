import * as T from "three";
import { sampleClip } from "./library.ts";
import type { Clip } from "./library.ts";
import { blownAhead, blownBack, tumbleAhead, tumbleBack, tumbleRound } from "./moves/shared.ts";
import type { Figure, Frame } from "./rig.ts";
import { sides } from "./skeleton.ts";
import type { Joint, Pose } from "./skeleton.ts";
import { newStance } from "./stance.ts";
import type { drafting } from "./stance.ts";
import { bend } from "./sway.ts";
import { compile } from "./track.ts";

const { clamp, smoothstep } = T.MathUtils;

const tracks = {
  tumbleBack: compile(tumbleBack, 0),
  tumbleAhead: compile(tumbleAhead, 0),
  tumbleRound: compile(tumbleRound, 0),
  blownBack: compile(blownBack, 0),
  blownAhead: compile(blownAhead, 0),
};

const collapses = {
  kneel: { clip: "death", from: 0.95, speed: 1.35, ahead: true },
  backward: { clip: "death_back", from: 0.1, speed: 1.45, ahead: false },
  reeling: { clip: "death_thrown", from: 0.16, speed: 1.1, ahead: false },
} as const;

type Collapse = keyof typeof collapses;

type Tumble = keyof typeof tracks;

export interface Fall {
  name: Collapse | Tumble;
  /** Whether it goes forward over the face. The body turns to fit the push. */
  ahead: boolean;
  /** Radians the body spins on its way down. */
  spin: number;
}

const isTumble = (name: Fall["name"]): name is Tumble => name in tracks;

const tumble = (name: Tumble, ahead: boolean, spin = 0) => ({ name, ahead, spin });

const collapse = (name: Collapse, spin = 0) => ({ name, ahead: collapses[name].ahead, spin });

const trunk = new Set<Joint>(["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"]);

/** Picks how a heavy blow throws a body. `turn` counts blows, so they differ. */
export const pickTumble: (frontal: boolean, turn: number) => Fall = (frontal, turn) => {
  if (turn % 3 === 2) {
    return tumble("tumbleRound", !frontal);
  }

  return frontal ? tumble("tumbleBack", false) : tumble("tumbleAhead", true);
};

/** Picks a death by the direction and weight of the last blow. */
export const pickDeath: (frontal: boolean, force: number, turn: number) => Fall = (
  frontal,
  force,
  turn,
) => {
  const way = turn % 2 === 0 ? 1 : -1;

  if (force > 0.62) {
    return frontal ? tumble("blownBack", false) : tumble("blownAhead", true);
  }

  if (!frontal) {
    return force > 0.3 && way > 0 ? tumble("blownAhead", true) : collapse("kneel");
  }

  if (force > 0.3) {
    return way > 0 ? collapse("reeling", 4.1) : collapse("backward", 0.5);
  }

  return turn % 3 === 1
    ? collapse("backward", -0.4)
    : { ...collapse("kneel", 0.3 * way), ahead: false };
};

/** Poses a body that is thrown, rolls, or lies on the floor. */
export const falling = (
  clips: Map<string, Clip>,
  frame: Frame,
  body: Figure,
  draft: ReturnType<typeof drafting>,
) => {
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

  const lift = { Left: 0, Right: 0 };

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
    length({ name }: Fall) {
      if (isTumble(name)) {
        return tracks[name].seconds - 1;
      }

      const { clip, from, speed } = collapses[name];

      return ((clips.get(clip)?.seconds ?? from) - from) / speed;
    },
    pose(
      out: Pose,
      { name }: Fall,
      { flight, down, height, slack }: Record<"down" | "flight" | "height" | "slack", number>,
    ) {
      let rest = 1;
      let hover = 0;
      let ground = Infinity;

      if (isTumble(name)) {
        tracks[name].read(flight < 1 ? flight : 1 + down, stance);
        draft(stance, out);
        rest = smoothstep(flight, 0.3, 0.96);
      } else {
        const { clip, from, speed } = collapses[name];
        const source = clips.get(clip);

        if (source) {
          sampleClip(source, from + down * speed, out, lift);
          const upright = clamp((out.hips.y + 0.65) / 0.4, 0, 1);
          hover = upright * Math.max(0, Math.min(lift.Left, lift.Right)) * frame.leg;
          out.grip.Left = 0.35;
          out.grip.Right = 0.35;
        }
      }

      if (slack > 0) {
        const floor = lowest(out, trunk);

        for (const limb of limp) {
          drop(out, limb, floor, slack);
        }

        ground = floor;
      }

      const low = Math.min(lowest(out) + 0.03 * slack, ground) - hover;
      const gap = low * (1 - rest);
      out.hips.y -= (low * rest + Math.min(0, gap + height)) / frame.leg;
    },
  };
};
