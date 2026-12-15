import * as THREE from "three";
import type { CrystalKind } from "../data/siege.ts";

export const createCrystal = (kind: CrystalKind) => {
  const root = new THREE.Group();
  const storm = kind === "storm";
  const color = storm ? 0x94_a0_ff : 0xff_be_32;

  const core = new THREE.MeshStandardMaterial({
    color,
    emissive: storm ? 0x35_22_b8 : 0xdf_41_05,
    roughness: 0.21,
    flatShading: true,
  });

  const rim = new THREE.MeshStandardMaterial({ color: 0xf3_bd_64, metalness: 0.3 });
  const socket = new THREE.MeshStandardMaterial({ color: 0x37_40_5b, flatShading: true });
  const crystal = new THREE.Group();
  root.add(crystal);
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(24, 36, 14, 8), socket);
  stone.position.y = 7;
  stone.receiveShadow = true;
  root.add(stone);

  for (const s of [-1, 0, 1]) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1), core);
    const size = s === 0 ? 1 : 0.53;
    gem.scale.set(22 * size, 39 * size, 22 * size);
    gem.position.set(s * 22, 52 * size, 0);
    gem.rotation.z = -s * 0.35;
    gem.castShadow = true;
    crystal.add(gem);
  }

  for (const h of [6, 14, 51]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(h === 51 ? 24 : 37 - h, 1.9, 5, 8), rim);
    hoop.position.y = h;
    hoop.rotation.x = Math.PI / 2;
    (h === 51 ? crystal : root).add(hoop);
  }

  if (storm) {
    root.scale.setScalar(1.3);
  }

  return {
    root,
    pose(t: number) {
      crystal.rotation.y = t * 0.64;
      crystal.position.y = 4 + Math.sin(t * 2.5) * 4;
    },
  };
};
