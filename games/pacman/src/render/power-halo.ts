import * as THREE from "three";

import { COLORS, FLOOR_Y, SCARED_MS, SCARED_WARN_MS } from "../shared/constants.ts";

const SEGMENTS = 80;

/** Floor ring under Pacman that drains with the power clock (a track + a shrinking arc). */
export class PowerHalo {
  private readonly group = new THREE.Group();
  private readonly arcGeometry = new THREE.RingGeometry(0.6, 0.69, SEGMENTS, 1, Math.PI / 2);
  private readonly arcMaterial = new THREE.MeshBasicMaterial({
    color: COLORS.heartGlow,
    depthWrite: false,
    opacity: 0.95,
    side: THREE.DoubleSide,
    transparent: true,
  });

  constructor(scene: THREE.Scene) {
    const track = new THREE.Mesh(
      new THREE.RingGeometry(0.59, 0.7, SEGMENTS),
      new THREE.MeshBasicMaterial({
        color: COLORS.power,
        depthWrite: false,
        opacity: 0.35,
        side: THREE.DoubleSide,
        transparent: true,
      }),
    );

    const arc = new THREE.Mesh(this.arcGeometry, this.arcMaterial);
    arc.position.z = 0.002;
    track.renderOrder = 3;
    arc.renderOrder = 4;
    this.group.add(track, arc);
    this.group.rotation.x = -Math.PI / 2;
    this.group.visible = false;
    scene.add(this.group);
  }

  update(x: number, z: number, remainingMs: number) {
    this.group.visible = remainingMs > 0;

    if (!this.group.visible) {
      return;
    }

    this.group.position.set(x, FLOOR_Y + 0.025, z);
    const fraction = Math.min(1, remainingMs / SCARED_MS);
    this.arcGeometry.setDrawRange(0, Math.ceil(fraction * SEGMENTS) * 6);
    this.arcMaterial.color.setHex(
      remainingMs <= SCARED_WARN_MS ? COLORS.haloWarn : COLORS.heartGlow,
    );
  }
}
