import type { BufferGeometry, Object3D } from "three";
import type { Traversal } from "./traversal.ts";
import {
  CapsuleGeometry,
  Euler,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

interface BodyPose {
  traversal: Traversal | null;
  speed: number;
  alive: boolean;
  pitch: number;
  crouching: boolean;
}

const target = new Vector3();
const rotation = new Quaternion();
const angles = new Euler();

export const plantHand = (
  move: Traversal,
  side: number,
  wrist: Vector3,
  orientation: Quaternion,
  shoulder: Vector3,
) => {
  const t = move.time / move.duration;
  const { weight } = move;
  const reach = 0.47 - 0.16 * t;
  wrist.lerp(target.set(side * (0.22 + 0.07 * t), -0.09 - 0.17 * t, -reach), weight);
  shoulder.lerp(target.set(side * 0.19, -0.23, 0.03), weight);
  angles.set(-0.27 + 0.45 * t, side * 0.18, -side * 0.12);
  orientation.slerp(rotation.setFromEuler(angles), weight);
};

const part = (
  parent: Group,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  y: number,
  z: number,
) => {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(0, y, z);
  parent.add(mesh);
};

export const createLegs = (camera: Object3D, layer: number) => {
  const root = new Group();
  camera.add(root);
  root.name = "first-person-legs";
  const cloth = new MeshStandardMaterial({ color: 0x45_45_38, roughness: 0.95 });
  const rubber = new MeshStandardMaterial({ color: 0x19_1b_1b, roughness: 0.75 });
  const guard = new MeshStandardMaterial({ color: 0x30_34_2e, roughness: 0.56 });
  const boot = new MeshStandardMaterial({ color: 0x51_43_36, roughness: 0.82 });
  const thigh = new CapsuleGeometry(0.104, 0.27, 5, 12);
  const shin = new CapsuleGeometry(0.079, 0.32, 5, 12);
  const pad = new RoundedBoxGeometry(0.164, 0.19, 0.085, 3, 0.04);
  const shoe = new RoundedBoxGeometry(0.143, 0.15, 0.3, 3, 0.047);
  const sole = new RoundedBoxGeometry(0.15, 0.04, 0.31, 2, 0.018);
  const band = new RoundedBoxGeometry(0.179, 0.032, 0.18, 2, 0.015);

  const build = (side: number) => {
    const hip = new Group();
    const knee = new Group();
    const ankle = new Group();

    root.add(hip);
    hip.add(knee);
    knee.add(ankle);
    knee.position.y = -0.44;
    ankle.position.y = -0.44;
    part(hip, thigh, cloth, -0.21, 0);
    part(knee, shin, cloth, -0.21, 0);
    part(knee, pad, guard, -0.028, -0.077);
    part(knee, band, rubber, -0.113, 0);
    part(ankle, shoe, boot, -0.025, -0.061);
    part(ankle, sole, rubber, -0.1, -0.061);

    return { hip, knee, ankle, side };
  };

  const legs = [build(-1), build(1)];
  root.traverse((node) => {
    node.layers.set(layer);
  });
  root.visible = false;
  let phase = 0;

  return (player: BodyPose, dt: number, visible: boolean) => {
    const w = player.traversal?.weight ?? 0;
    const stride = Math.min(1, player.speed / 5);
    phase += dt * player.speed * 1.9;
    root.visible = visible && player.alive && (w > 0 || player.pitch < -0.62);

    if (!root.visible) {
      return;
    }

    root.rotation.x = -player.pitch * (1 - w);

    for (const { hip, knee, ankle, side } of legs) {
      const step = side * Math.sin(phase) * stride;
      const crouch = player.crouching ? 1 : 0;
      const lead = side < 0 ? 1 : 0.85;
      const move = player.traversal;

      const extend =
        move && move.landing < move.peak - 0.2 && side > 0
          ? w * Math.sin((Math.PI * move.time) / move.duration)
          : 0;

      hip.position.set(side * 0.132, -0.69 + 0.37 * crouch + 0.425 * w, 0.055 - 0.14 * w);
      hip.rotation.x = 0.13 + 0.43 * step + 0.92 * crouch + 1.48 * w * lead + 0.22 * extend;
      knee.rotation.x = -0.25 - 0.49 * Math.max(0, -step) - 1.64 * crouch - 1.19 * w + 1.1 * extend;
      ankle.rotation.x = -hip.rotation.x - knee.rotation.x + 0.32 * w + 0.9 * extend;
    }
  };
};
