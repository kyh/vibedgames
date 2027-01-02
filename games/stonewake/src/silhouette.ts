import * as T from "three";
import { simplifier } from "./simplify.ts";

export const detailLayer = 2;
export const silhouetteLayer = 1;

const strays = [0.003, 0.008, 0.016];
const height = 1.8;
const reach = 1.7;
const lighter = new WeakMap<T.BufferGeometry, T.BufferGeometry[]>();

const lighten = (geometry: T.BufferGeometry) => {
  geometry.computeBoundingBox();
  const tall = geometry.boundingBox?.getSize(new T.Vector3()).y ?? height;
  const simplify = simplifier(geometry, "uv", tall / height, 0.5);
  const bodies = [geometry];
  let indices: Uint32Array = Uint32Array.from(geometry.index?.array ?? []);

  for (const stray of strays) {
    indices = simplify(indices, stray, stray > 0.01);
    const body = new T.BufferGeometry();

    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      body.setAttribute(name, attribute);
    }

    body.setIndex(new T.BufferAttribute(Uint16Array.from(indices), 1));
    bodies.push(body);
  }

  lighter.set(geometry, bodies);

  return bodies;
};

/**
 * Gives a fighter lighter bodies for its shadow and for the distance, all in the same live pose, and
 * leaves it out when it is out of view. Call the result each frame after the pose, with the distance
 * to the camera. `constrained` is for opponents while the machine cannot keep up.
 */
export const projectSilhouette = (model: T.SkinnedMesh, low = false) => {
  const { geometry } = model;
  const bodies = lighter.get(geometry) ?? lighten(geometry);
  const pick = (level: number) => bodies[Math.min(level, strays.length)] ?? geometry;
  const proxy = new T.SkinnedMesh(pick(low ? 3 : 2), model.material);
  const around = new T.Sphere();
  const [hips] = model.skeleton.bones;

  for (const mesh of [model, proxy]) {
    mesh.boundingSphere = around;
    mesh.frustumCulled = true;
  }

  proxy.layers.set(silhouetteLayer);
  proxy.bind(model.skeleton, model.bindMatrix);
  proxy.castShadow = true;
  model.layers.set(detailLayer);
  model.add(proxy);

  return (distance: number, constrained: boolean) => {
    if (hips) {
      model.worldToLocal(around.center.setFromMatrixPosition(hips.matrixWorld));
      around.radius = reach / model.matrixWorld.getMaxScaleOnAxis();
    }

    const level = Number(distance > 6) + Number((low || constrained) && distance > 12);
    model.geometry = pick(level + Number(low));
  };
};
