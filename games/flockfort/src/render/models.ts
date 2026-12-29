import * as THREE from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

const loader = new GLTFLoader();

loader.setMeshoptDecoder(MeshoptDecoder);

export const isMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh;

/** One still model, ready to stamp many times: its shape, its paint, and how to stand it up. */
export interface Stamp {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  base: THREE.Matrix4;
}

const matte = (o: THREE.Object3D) => {
  o.traverse((node) => {
    if (!isMesh(node)) {
      return;
    }

    node.castShadow = true;
    node.receiveShadow = true;
    node.frustumCulled = false;

    if (node.material instanceof THREE.MeshStandardMaterial) {
      node.material.metalness = 0;
      node.material.roughness = 0.82;
    }
  });
};

const stampOf = (gltf: GLTF, foot: number, lift = 1) => {
  matte(gltf.scene);
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  const scale = foot / Math.max(size.x, size.z);
  const mid = box.getCenter(new THREE.Vector3());
  const meshes: THREE.Mesh[] = [];

  gltf.scene.traverse((node) => {
    if (isMesh(node)) {
      meshes.push(node);
    }
  });

  const [mesh] = meshes;

  if (!mesh || !(mesh.material instanceof THREE.Material)) {
    return null;
  }

  const base = new THREE.Matrix4()
    .makeScale(scale, scale * lift, scale)
    .multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z))
    .multiply(mesh.matrixWorld);

  return { base, geometry: mesh.geometry, material: mesh.material } satisfies Stamp;
};

const load = async (name: string) => {
  try {
    return await loader.loadAsync(`./models/${name}.glb`);
  } catch {
    return null;
  }
};

/** Load the cast and the built props. One that fails leaves its code-made stand-in. */
export const loadModels = async () => {
  const [sheep, wolf, barn, cobble, timber, honey, tree] = await Promise.all(
    ["sheep", "wolf", "barn", "cobble", "timber", "honey", "tree"].map(load),
  );

  for (const actor of [sheep, wolf]) {
    if (actor) {
      matte(actor.scene);
    }
  }

  return {
    actors: { sheep: sheep ?? null, wolf: wolf ?? null },
    stamps: {
      barn: barn ? stampOf(barn, 3.9, 0.8) : null,
      cobble: cobble ? stampOf(cobble, 1.96, 0.86) : null,
      honey: honey ? stampOf(honey, 1.85, 0.8) : null,
      timber: timber ? stampOf(timber, 1.98, 0.86) : null,
      tree: tree ? stampOf(tree, 2.3) : null,
    },
  };
};

export type Models = Awaited<ReturnType<typeof loadModels>>;
