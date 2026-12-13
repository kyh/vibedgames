import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { HEAD_Y, bodyMaterial, coatOf, faceFor, faceGeometry, upperFor } from "./characters.ts";
import { FLAT, toon } from "./stage.ts";

/** A grave: a box in the fallen kid's colour with its head poking out, labelled. */
export class Grave {
  readonly root = new THREE.Group();

  constructor(skin: number, label: THREE.Texture, rotate: number) {
    const [main] = coatOf(skin);

    const boxMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.72, 0.5, 0.72, 2, 0.06),
      toon({ color: main }),
    );

    boxMesh.position.y = 0.25;
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    const head = new THREE.Mesh(upperFor(skin), bodyMaterial);
    head.position.y = -0.12;
    head.scale.setScalar(0.9);
    const face = new THREE.Mesh(faceGeometry, faceFor(skin));
    face.position.y = HEAD_Y * 0.9 - 0.12;
    face.scale.setScalar(0.9);
    face.layers.set(FLAT);

    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.23),
      new THREE.MeshBasicMaterial({ alphaTest: 0.3, map: label }),
    );

    tag.position.set(0, 0.22, 0.365);
    tag.layers.set(FLAT);
    this.root.add(boxMesh, head, face, tag);
    this.root.rotation.y = rotate;
  }
}
