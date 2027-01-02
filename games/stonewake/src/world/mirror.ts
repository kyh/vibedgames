import * as T from "three";
import { silhouetteLayer } from "../silhouette.ts";

/** The world as the wet floor sees it, at low resolution: the camera turned over in the plane y = 0. */
export const mirror = (
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  hidden: readonly T.Object3D[],
) => {
  const target = new T.WebGLRenderTarget(512, 288, { type: T.HalfFloatType });
  const eye = new T.PerspectiveCamera();
  const direction = new T.Vector3();
  const plane = new T.Plane();
  const up = new T.Vector3(0, 1, 0);
  const normal = new T.Vector4();
  const corner = new T.Vector4();
  let ready = false;
  eye.layers.enable(silhouetteLayer);

  const render = () => {
    eye.position.copy(camera.position);
    eye.position.y *= -1;
    camera.getWorldDirection(direction);
    direction.y *= -1;
    eye.lookAt(direction.add(eye.position));
    eye.updateMatrixWorld();
    const projection = eye.projectionMatrix.copy(camera.projectionMatrix);
    plane.set(up, 0).applyMatrix4(eye.matrixWorldInverse);
    normal.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    corner
      .set(Math.sign(normal.x), Math.sign(normal.y), 1, 1)
      .applyMatrix4(camera.projectionMatrixInverse);
    normal.multiplyScalar(2 / normal.dot(corner));
    const e = projection.elements;
    e[2] = normal.x;
    e[6] = normal.y;
    e[10] = normal.z + 1;
    e[14] = normal.w;
    eye.projectionMatrixInverse.copy(projection).invert();
    const shadows = renderer.shadowMap.autoUpdate;
    const before = renderer.getRenderTarget();

    for (const object of hidden) {
      object.visible = false;
    }

    renderer.shadowMap.autoUpdate = shadows && !ready;
    renderer.setRenderTarget(target);

    try {
      renderer.render(scene, eye);
      ready = true;
    } finally {
      renderer.setRenderTarget(before);
      renderer.shadowMap.autoUpdate = shadows;

      for (const object of hidden) {
        object.visible = true;
      }
    }
  };

  return { texture: target.texture, render };
};
