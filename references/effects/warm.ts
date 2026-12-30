import type * as THREE from "three";

export interface WarmOptions {
  camera: THREE.Camera;
  renderer: THREE.WebGLRenderer;
  /** The game's scene, for its lights. */
  scene: THREE.Scene;
  /** What the game draws into first, when it has post-processing: the composer's or pass's target. */
  target?: THREE.WebGLRenderTarget;
}

/** Compiles an effect's shaders during loading, so its first play does not stutter. */
export const warm = async (object: THREE.Object3D, options: WarmOptions) => {
  const { camera, renderer, scene, target = null } = options;
  const bound = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const ready = renderer.compileAsync(object, camera, scene);
  renderer.setRenderTarget(bound);
  await ready;
};
