import * as THREE from "three";

import { ARROW, RING } from "./palette.ts";
import { FLAT, toon } from "./stage.ts";
import { ringTexture } from "./textures.ts";

/** The local player's markers: a red ring at the feet and a yellow arrow over the head. */
export class Marker {
  readonly root = new THREE.Group();
  private readonly arrow: THREE.Mesh;

  constructor() {
    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 1.35).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ depthWrite: false, map: ringTexture(RING), transparent: true }),
    );

    ring.position.y = 0.01;
    ring.layers.set(FLAT);
    const pointer = new THREE.Shape();
    pointer.moveTo(-0.1, 0.32);
    pointer.lineTo(0.1, 0.32);
    pointer.lineTo(0.1, 0.12);
    pointer.lineTo(0.22, 0.12);
    pointer.lineTo(0, -0.14);
    pointer.lineTo(-0.22, 0.12);
    pointer.lineTo(-0.1, 0.12);
    pointer.closePath();

    const geo = new THREE.ExtrudeGeometry(pointer, {
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      depth: 0.1,
    });

    geo.translate(0, 0, -0.05);
    this.arrow = new THREE.Mesh(geo, toon({ color: ARROW }));
    this.arrow.scale.setScalar(0.65);
    this.root.add(ring, this.arrow);
  }

  place(x: number, y: number, t: number, cameraYaw: number, visible: boolean) {
    this.root.visible = visible;
    this.root.position.set(x, 0, y);
    this.arrow.position.y = 2.25 + Math.sin(t * 5) * 0.08;
    this.arrow.rotation.y = cameraYaw;
  }
}
