import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import * as T from "three";

export const detailLayer = 2;
export const silhouetteLayer = 1;

const silhouettes = new WeakMap<T.BufferGeometry, T.BufferGeometry>();

if (MeshoptSimplifier.supported) {
  await MeshoptSimplifier.ready;
}

const simplify = (geometry: T.BufferGeometry, indices: Uint16Array) => {
  const silhouette = new T.BufferGeometry();
  const position = geometry.getAttribute("position");
  const points = new Float32Array(position.count * 3);

  for (let i = 0; i < position.count; i += 1) {
    points[i * 3] = position.getX(i);
    points[i * 3 + 1] = position.getY(i);
    points[i * 3 + 2] = position.getZ(i);
  }

  const [triangles] = MeshoptSimplifier.simplify(
    indices,
    points,
    3,
    3 * Math.floor(indices.length / 18),
    0.009,
    ["Permissive", "Regularize"],
  );

  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    silhouette.setAttribute(name, attribute);
  }

  silhouette.setIndex(new T.BufferAttribute(triangles, 1));
  silhouettes.set(geometry, silhouette);

  return silhouette;
};

/** Share the live pose and vertex buffers. Reuse the shadow mesh for distant opponents under load. */
export const projectSilhouette = (model: T.SkinnedMesh) => {
  const { geometry } = model;
  const indices = geometry.index?.array;

  if (
    !MeshoptSimplifier.supported ||
    !(indices instanceof Uint16Array) ||
    indices.length < 12_000
  ) {
    model.castShadow = true;

    return null;
  }

  const silhouette = silhouettes.get(geometry) ?? simplify(geometry, indices);
  const proxy = new T.SkinnedMesh(silhouette, model.material);
  proxy.layers.set(silhouetteLayer);
  proxy.bind(model.skeleton, model.bindMatrix);
  proxy.frustumCulled = false;
  proxy.castShadow = true;
  model.layers.set(detailLayer);
  model.add(proxy);

  return (distance: number, constrained: boolean) => {
    const threshold = model.geometry === geometry ? 13 : 11;
    model.geometry = constrained && distance > threshold ? silhouette : geometry;
  };
};
