import * as T from "three";

const centre = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"] as const;
const limb = ["Shoulder", "Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase"] as const;

export const sides = ["Left", "Right"] as const;

export type Side = (typeof sides)[number];

type Part = (typeof limb)[number];

export type Joint = (typeof centre)[number] | `${Side}${Part}`;

const limbOf = <S extends Side>(side: S) => limb.map((part) => `${side}${part}` as const);

/** The 22 joints that carry motion, each after its parent. Fingers have their own module. */
export const joints: readonly Joint[] = [...centre, ...limbOf("Left"), ...limbOf("Right")];

const parentOfPart = {
  Shoulder: undefined,
  Arm: "Shoulder",
  ForeArm: "Arm",
  Hand: "ForeArm",
  UpLeg: undefined,
  Leg: "UpLeg",
  Foot: "Leg",
  ToeBase: "Foot",
} as const satisfies Record<Part, Part | undefined>;

export const parents = new Map<Joint, Joint>([
  ["Spine", "Hips"],
  ["Spine1", "Spine"],
  ["Spine2", "Spine1"],
  ["Neck", "Spine2"],
  ["Head", "Neck"],
]);

for (const side of sides) {
  for (const part of limb) {
    const up = parentOfPart[part];
    const root = part === "Shoulder" ? "Spine2" : "Hips";
    parents.set(`${side}${part}`, up ? `${side}${up}` : root);
  }
}

/** Upper body: everything a gait can leave to a cast. */
export const upper = new Set<Joint>(joints.filter((j) => !/Hips|Leg|Foot|Toe/u.test(j)));

/**
 * A body at one moment. Each turn is relative to the parent, in the axes of a T-pose: x to the
 * character's left, y up, z ahead. So the same numbers mean the same pose on every rig.
 */
export interface Pose {
  turns: Record<Joint, T.Quaternion>;
  /** Where the hips are from their place in the T-pose, in leg lengths. */
  hips: T.Vector3;
  /** How closed each hand is: 0 open, 1 a fist. */
  grip: Record<Side, number>;
}

const each = <V>(make: (joint: Joint) => V) => {
  const turns = {
    Hips: make("Hips"),
    Spine: make("Spine"),
    Spine1: make("Spine1"),
    Spine2: make("Spine2"),
    Neck: make("Neck"),
    Head: make("Head"),
    LeftShoulder: make("LeftShoulder"),
    LeftArm: make("LeftArm"),
    LeftForeArm: make("LeftForeArm"),
    LeftHand: make("LeftHand"),
    LeftUpLeg: make("LeftUpLeg"),
    LeftLeg: make("LeftLeg"),
    LeftFoot: make("LeftFoot"),
    LeftToeBase: make("LeftToeBase"),
    RightShoulder: make("RightShoulder"),
    RightArm: make("RightArm"),
    RightForeArm: make("RightForeArm"),
    RightHand: make("RightHand"),
    RightUpLeg: make("RightUpLeg"),
    RightLeg: make("RightLeg"),
    RightFoot: make("RightFoot"),
    RightToeBase: make("RightToeBase"),
  } satisfies Record<Joint, V>;

  return turns;
};

export const perJoint = each;

export const newPose: () => Pose = () => ({
  turns: each(() => new T.Quaternion()),
  hips: new T.Vector3(),
  grip: { Left: 0.3, Right: 0.3 },
});

export const copyPose = (out: Pose, from: Pose) => {
  for (const j of joints) {
    out.turns[j].copy(from.turns[j]);
  }

  out.hips.copy(from.hips);
  out.grip.Left = from.grip.Left;
  out.grip.Right = from.grip.Right;
};

/** Moves `out` towards `to`. `only` limits it to some joints and leaves the hips alone. */
export const mixPose = (out: Pose, to: Pose, weight: number, only?: ReadonlySet<Joint>) => {
  if (weight <= 0) {
    return;
  }

  for (const j of joints) {
    if (!only || only.has(j)) {
      out.turns[j].slerp(to.turns[j], weight);
    }
  }

  if (!only) {
    out.hips.lerp(to.hips, weight);
  }

  out.grip.Left += (to.grip.Left - out.grip.Left) * weight;
  out.grip.Right += (to.grip.Right - out.grip.Right) * weight;
};
