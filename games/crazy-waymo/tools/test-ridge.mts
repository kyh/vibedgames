import * as THREE from "three";

import { RidgeCull } from "../src/world/ridge-cull.ts";

export const checkRidge = (check: (name: string, pass: boolean) => void) => {
  const group = new THREE.Group();
  const slope = new THREE.Mesh(new THREE.PlaneGeometry(128, 128, 16, 16));
  slope.rotation.x = -Math.PI / 2;
  slope.position.set(0, 42, 200);
  group.add(slope);
  const ridge = new RidgeCull(group);
  const eye = new THREE.Vector3(0, 8, 0);
  const target = new THREE.Box3(new THREE.Vector3(-32, 0, 380), new THREE.Vector3(32, 24, 420));
  check("A ridge conceals the entire low block", ridge.blocks(eye, target, 0.5));
  check("Unknown terrain keeps distant scenery", !ridge.blocks(eye, target, 0.25));
  target.max.y = 82;
  check("A visible rooftop retains the block", !ridge.blocks(eye, target, 0.5));
  target.max.y = 24;
  target.max.x = 220;
  check("A gap to one side retains the block", !ridge.blocks(eye, target, 0.5));
};
