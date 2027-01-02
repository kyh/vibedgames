import * as T from "three";
import { joints, parents, perJoint, sides } from "./skeleton.ts";
import type { Joint, Pose, Side } from "./skeleton.ts";

const straight = {
  Arm: [1, 0, 0],
  ForeArm: [1, 0, 0],
  UpLeg: [0, -1, 0],
  Leg: [0, -1, 0],
} as const;

const limbs = [
  ["Arm", "ForeArm"],
  ["ForeArm", "Hand"],
  ["UpLeg", "Leg"],
  ["Leg", "Foot"],
] as const;

interface Probe {
  joint: Joint;
  at: T.Vector3;
}

const isSkin: (node: T.Object3D) => node is T.SkinnedMesh = (node) => node instanceof T.SkinnedMesh;

const axes = [
  [0, -1, 0],
  [0, 1, 0],
  [0, 0, -1],
  [0, 0, 1],
  [-1, 0, 0],
  [1, 0, 0],
  [0, -1, 1],
  [0, -1, -1],
] as const;

const thickest = 0.14;

const hull = (source: T.Object3D, heads: Record<Joint, T.Vector3>) => {
  const probes: Probe[] = [];
  const point = new T.Vector3();
  const offset = new T.Vector3();
  const way = new T.Vector3();

  source.traverse((node) => {
    if (!isSkin(node)) {
      return;
    }

    const { skinIndex, skinWeight, position } = node.geometry.attributes;
    const names = node.skeleton.bones.map((bone) => bone.name.replace("mixamorig", ""));
    const far = new Map<string, { reach: number; probe: Probe }>();

    for (let i = 0; i < (position?.count ?? 0); i += 1) {
      let joint: Joint | undefined;

      for (let k = 0; k < 4; k += 1) {
        if ((skinWeight?.getComponent(i, k) ?? 0) > 0.6) {
          const name = names[skinIndex?.getComponent(i, k) ?? 0];
          joint = joints.find((j) => j === name);
        }
      }

      if (!joint) {
        continue;
      }

      node.getVertexPosition(i, point).applyMatrix4(node.matrixWorld);
      offset.copy(point).sub(heads[joint]);

      if (offset.z < -thickest) {
        continue;
      }

      for (const [a, [x, y, z]] of axes.entries()) {
        const reach = offset.dot(way.set(x, y, z));
        const key = `${joint}${a}`;

        if (reach > (far.get(key)?.reach ?? 0)) {
          far.set(key, { reach, probe: { joint, at: offset.clone() } });
        }
      }
    }

    probes.push(...[...far.values()].map(({ probe }) => probe));
  });

  return probes;
};

const boneOf = (model: T.Object3D, joint: Joint) => {
  const node = model.getObjectByName(`mixamorig${joint}`);

  if (!node) {
    throw new Error(`Missing fighter joint ${joint}`);
  }

  return node;
};

/** What one Meshy model needs to take the shared motion: measured once, used by every copy. */
export const measure = (source: T.Object3D) => {
  source.updateMatrixWorld(true);

  const bone = (joint: Joint) => boneOf(source, joint);
  const heads = perJoint((j) => bone(j).getWorldPosition(new T.Vector3()));
  const rest = perJoint((j) => bone(j).getWorldQuaternion(new T.Quaternion()));
  const fix = perJoint(() => new T.Quaternion());

  for (const side of sides) {
    const sign = side === "Left" ? 1 : -1;

    for (const [part, end] of limbs) {
      const [x, y, z] = straight[part];
      const own = heads[`${side}${end}`].clone().sub(heads[`${side}${part}`]).normalize();
      fix[`${side}${part}`].setFromUnitVectors(own, new T.Vector3(sign * x, y, z));
    }

    fix[`${side}Hand`].copy(fix[`${side}ForeArm`]);
  }

  const before = perJoint((j) => {
    const up = parents.get(j);

    if (!up) {
      return bone(j).parent?.getWorldQuaternion(new T.Quaternion()).invert() ?? new T.Quaternion();
    }

    return fix[up].clone().multiply(rest[up]).invert();
  });

  const after = perJoint((j) => fix[j].clone().multiply(rest[j]));

  const link = perJoint((j) => {
    const up = parents.get(j);

    return up ? heads[j].clone().sub(heads[up]) : heads[j].clone();
  });

  const probes = hull(source, heads);

  const sole = (side: Side) => {
    const own = (part: "Foot" | "ToeBase", ahead: number) => {
      const low = probes
        .filter((p) => p.joint === `${side}${part}`)
        .filter((p) => heads[p.joint].y + p.at.y < 0.05);

      const [best] = low.toSorted((a, b) => ahead * (b.at.z - a.at.z));

      return best?.at.clone().setY(-heads[`${side}${part}`].y) ?? new T.Vector3();
    };

    return { heel: own("Foot", -1), tip: own("ToeBase", 1) };
  };

  return {
    heads,
    fix,
    before,
    after,
    link,
    probes,
    soles: { Left: sole("Left"), Right: sole("Right") },
    leg: (heads.LeftUpLeg.y + heads.RightUpLeg.y) / 2,
    arm: heads.LeftArm.distanceTo(heads.LeftForeArm) + heads.LeftForeArm.distanceTo(heads.LeftHand),
  };
};

export type Frame = ReturnType<typeof measure>;

/** Works out where the joints of a pose are on one model. Turns and places are in its own space. */
export const figure = ({ link, fix, leg }: Frame) => {
  const turned = perJoint(() => new T.Quaternion());
  const placed = perJoint(() => new T.Vector3());
  const carried = new T.Quaternion();

  const seat = (joint: Joint, up: Joint) => {
    carried.multiplyQuaternions(turned[up], fix[up]);
    placed[joint].copy(link[joint]).applyQuaternion(carried).add(placed[up]);
  };

  return {
    turned,
    placed,
    seat,
    place(pose: Pose) {
      for (const j of joints) {
        const up = parents.get(j);

        if (up) {
          turned[j].multiplyQuaternions(turned[up], pose.turns[j]);
          seat(j, up);
        } else {
          turned[j].copy(pose.turns[j]);
          placed[j].copy(pose.hips).multiplyScalar(leg).add(link[j]);
        }
      }
    },
    touch: (joint: Joint, at: T.Vector3, out: T.Vector3) =>
      out.copy(at).applyQuaternion(fix[joint]).applyQuaternion(turned[joint]).add(placed[joint]),
  };
};

export type Figure = ReturnType<typeof figure>;

/** Sends poses to the bones of one copy of a model. */
export const puppet = (model: T.Object3D, { before, after, leg }: Frame) => {
  const bones = perJoint((j) => boneOf(model, j));
  const scale = bones.Hips.parent?.getWorldScale(new T.Vector3()).y ?? 1;
  const seat = bones.Hips.position.clone();

  return {
    bones,
    write(pose: Pose) {
      for (const j of joints) {
        bones[j].quaternion.multiplyQuaternions(before[j], pose.turns[j]).multiply(after[j]);
      }

      bones.Hips.position
        .copy(pose.hips)
        .multiplyScalar(leg / scale)
        .applyQuaternion(before.Hips)
        .add(seat);
    },
  };
};
