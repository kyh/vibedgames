import { InstancedMesh, Mesh } from "three";
import type { Object3D } from "three";

const isMesh = (object: Object3D): object is Mesh => object instanceof Mesh;

export const batchProps = (items: { mesh: Object3D }[]) => {
  const groups = new Map<string, Mesh[]>();

  for (const { mesh } of items) {
    for (const child of mesh.children) {
      if (!isMesh(child) || Array.isArray(child.material)) {
        continue;
      }

      const key = child.geometry.uuid + child.material.uuid;
      const group = groups.get(key) ?? [];
      group.push(child);
      groups.set(key, group);
    }
  }

  const batches: { meshes: Mesh[]; batch: InstancedMesh }[] = [];

  for (const meshes of groups.values()) {
    const [first] = meshes;
    const root = first?.parent?.parent;

    if (!root || meshes.length < 2) {
      continue;
    }

    const batch = new InstancedMesh(first.geometry, first.material, meshes.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = true;
    batch.frustumCulled = false;
    root.add(batch);

    for (const mesh of meshes) {
      mesh.visible = false;
    }

    batches.push({ meshes, batch });
  }

  const sync = () => {
    for (const { mesh } of items) {
      mesh.updateMatrix();
    }

    for (const { meshes, batch } of batches) {
      for (const [i, part] of meshes.entries()) {
        if (part.parent) {
          batch.setMatrixAt(i, part.parent.matrix);
        }
      }

      batch.instanceMatrix.needsUpdate = true;
    }
  };

  sync();

  return sync;
};
