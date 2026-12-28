import * as THREE from "three";
import { LOCAL_COLOR } from "./palette.ts";
import { isMesh } from "./mesh.ts";

const SEEN = 1;
const TRACED = 2;
const HERO_ORDER = 5;
const RING_ORDER = 21;
const GHOST_ORDER = 22;

const tint = new THREE.MeshBasicMaterial({
  color: LOCAL_COLOR,
  depthFunc: THREE.GreaterDepth,
  depthWrite: false,
  fog: false,
  opacity: 0,
  stencilFunc: THREE.NotEqualStencilFunc,
  stencilRef: SEEN,
  stencilWrite: true,
  stencilZPass: THREE.ReplaceStencilOp,
  toneMapped: false,
  transparent: true,
  visible: false,
});

const GHOST_OPACITY = 0.76;

/** How strongly the hero's shape shows through whatever hides them, 0 to 1.
 *  `drownedOut`: an effect was drawn over the body after the body itself. */
export const revealThrough = (amount: number, drownedOut = false) => {
  tint.stencilRef = drownedOut ? TRACED : SEEN;
  tint.visible = amount > 0;
  tint.opacity = GHOST_OPACITY * amount;
};

const marks = (mat: THREE.Material) => {
  mat.stencilWrite = true;
  mat.stencilRef = SEEN;
  mat.stencilZPass = THREE.ReplaceStencilOp;
};

const ghostOf = (mesh: THREE.Mesh) => {
  if (!(mesh instanceof THREE.SkinnedMesh)) {
    return new THREE.Mesh(mesh.geometry, tint);
  }

  const ghost = new THREE.SkinnedMesh(mesh.geometry, tint);
  ghost.bind(mesh.skeleton, mesh.bindMatrix);

  return ghost;
};

/** Keep a body findable: when something solid hides it, its flat shape in the
 *  player's colour shows through (`revealThrough` says how strongly). The body draws after everything solid, so
 *  the stencil knows exactly which of its pixels made it to the screen. */
export const showThrough = (root: THREE.Object3D) => {
  const meshes: THREE.Mesh[] = [];

  root.traverse((o) => {
    if (isMesh(o)) {
      meshes.push(o);
    }
  });

  for (const mesh of meshes) {
    mesh.renderOrder = HERO_ORDER;

    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      marks(mat);
    }

    const ghost = ghostOf(mesh);
    ghost.position.copy(mesh.position);
    ghost.quaternion.copy(mesh.quaternion);
    ghost.scale.copy(mesh.scale);
    ghost.renderOrder = GHOST_ORDER;
    ghost.frustumCulled = false;
    mesh.parent?.add(ghost);
  }
};

/** Draw a hero's ground ring over whatever lies on it, but never over the hero. */
export const ringOnTop = (ring: THREE.Mesh, mat: THREE.Material) => {
  ring.renderOrder = RING_ORDER;
  mat.depthTest = false;
  mat.stencilWrite = true;
  mat.stencilRef = SEEN;
  mat.stencilFunc = THREE.NotEqualStencilFunc;
};
