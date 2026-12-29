import * as THREE from "three";

import type { PieceKind } from "../shared/constants.ts";
import type { Stamp } from "../render/models.ts";

const SIZE = 144;

/** Photograph each fort piece once, for its card. */
export const portraits = (renderer: THREE.WebGLRenderer, stamps: Map<PieceKind, Stamp>) => {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight("#fff3d6", 3);
  sun.position.set(-3, 6, 5);
  scene.add(sun, new THREE.HemisphereLight("#ffffff", "#e8c89a", 2.2));
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  const shots = new Map<PieceKind, string>();
  const clear = renderer.getClearAlpha();
  renderer.setClearAlpha(0);

  for (const [kind, stamp] of stamps) {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true });

    if (stamp.material instanceof THREE.MeshStandardMaterial) {
      material.map = stamp.material.map;
      material.vertexColors = stamp.material.vertexColors;
    }

    const mesh = new THREE.Mesh(stamp.geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(stamp.base);
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    const ballAt = new THREE.Box3().setFromObject(mesh).getBoundingSphere(new THREE.Sphere());
    const d = (ballAt.radius / Math.sin(THREE.MathUtils.degToRad(12))) * 0.9;
    camera.position
      .copy(ballAt.center)
      .add(new THREE.Vector3(0.55, 0.62, 0.9).normalize().multiplyScalar(d));
    camera.lookAt(ballAt.center);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const g = canvas.getContext("2d");
    const image = g?.createImageData(SIZE, SIZE);

    if (g && image) {
      for (let y = 0; y < SIZE; y += 1) {
        const from = (SIZE - 1 - y) * SIZE * 4;
        image.data.set(pixels.subarray(from, from + SIZE * 4), y * SIZE * 4);
      }

      g.putImageData(image, 0, 0);
      shots.set(kind, canvas.toDataURL());
    }

    scene.remove(mesh);
    material.dispose();
  }

  renderer.setRenderTarget(null);
  renderer.setClearAlpha(clear);
  target.dispose();

  return shots;
};
