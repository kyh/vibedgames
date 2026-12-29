import * as THREE from "three";
import { isMesh } from "./mesh.ts";

/** A ball of a body in the world, wherever its pose has put it. */
export interface Lump {
  at: THREE.Vector3;
  radius: number;
}

interface Part {
  holder: THREE.Object3D;
  local: THREE.Vector3;
  radius: number;
}

const FULLNESS = 1.15;
const FEW = 8;

const isSkinned = (o: THREE.Object3D): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh;

const partsOfSkin = (mesh: THREE.SkinnedMesh) => {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const { bones, boneInverses } = mesh.skeleton;
  const owned: THREE.Vector3[][] = bones.map(() => []);

  if (!position || !skinIndex || !skinWeight) {
    return [];
  }

  for (let i = 0; i < position.count; i += 1) {
    let owner = 0;
    let most = 0;

    for (let k = 0; k < 4; k += 1) {
      const weight = skinWeight.getComponent(i, k);

      if (weight > most) {
        most = weight;
        owner = skinIndex.getComponent(i, k);
      }
    }

    const inverse = boneInverses[owner];

    if (inverse) {
      owned[owner]?.push(
        new THREE.Vector3()
          .fromBufferAttribute(position, i)
          .applyMatrix4(mesh.bindMatrix)
          .applyMatrix4(inverse),
      );
    }
  }

  return owned.flatMap((points, i) => {
    const holder = bones[i];

    if (!holder || points.length < FEW) {
      return [];
    }

    const local = new THREE.Vector3();

    for (const p of points) {
      local.addScaledVector(p, 1 / points.length);
    }

    const spread = points.reduce((sum, p) => sum + p.distanceTo(local), 0) / points.length;

    return [{ holder, local, radius: spread * FULLNESS }];
  });
};

const partsOfTool = (mesh: THREE.Mesh) => {
  const box = new THREE.Box3().setFromObject(new THREE.Mesh(mesh.geometry));
  const size = box.getSize(new THREE.Vector3());
  const long = Math.max(size.x, size.y, size.z);
  const wide = Math.max(0.05, size.x + size.y + size.z - long) / 2;
  const count = Math.min(6, Math.max(1, Math.round(long / wide)));

  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const local = box.getCenter(new THREE.Vector3());

    if (long === size.x) {
      local.x = box.min.x + long * t;
    } else if (long === size.y) {
      local.y = box.min.y + long * t;
    } else {
      local.z = box.min.z + long * t;
    }

    return { holder: mesh, local, radius: wide / 2 };
  });
};

/** Measures a jointed body once, then says where its bulk is in any pose. */
export class BodyBulk {
  private readonly parts: Part[] = [];

  constructor(root: THREE.Object3D) {
    root.traverse((o) => {
      if (isSkinned(o)) {
        this.parts.push(...partsOfSkin(o));
      } else if (isMesh(o)) {
        this.parts.push(...partsOfTool(o));
      }
    });
  }

  lumps() {
    return this.parts.map(({ holder, local, radius }) => {
      const at = holder.localToWorld(local.clone());

      return { at, radius: radius * holder.matrixWorld.getMaxScaleOnAxis() } satisfies Lump;
    });
  }
}
