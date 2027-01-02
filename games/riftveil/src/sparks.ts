import * as T from "three";
import { at } from "./sim.ts";
import { detailLayer } from "./silhouette.ts";

const capacity = 224;

/** Recycle debris across simultaneous impacts. Keep one draw and omit it from reflections. */
export const sparkPool = (scene: T.Scene, geometry: T.BufferGeometry) => {
  const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), capacity);
  mesh.layers.set(detailLayer);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const matrix = new T.Matrix4();
  const position = new T.Vector3();
  const size = new T.Vector3();

  const pool = Array.from({ length: capacity }, () => ({
    start: new T.Vector3(),
    velocity: new T.Vector3(),
    rotation: new T.Quaternion(),
    color: new T.Color(),
    length: 0,
    age: 0,
    duration: 0,
  }));

  let oldest = 0;
  const slot = (offset: number) => (oldest + offset) % capacity;
  const euler = new T.Euler();

  return {
    emit(x: number, y: number, z: number, tint: number, count: number, speed = 1) {
      for (let j = 0; j < count; j += 1) {
        const p = at(pool, slot(mesh.count));

        if (mesh.count === capacity) {
          oldest = slot(1);
        } else {
          mesh.count += 1;
        }

        const angle = Math.random() * 2 * Math.PI;
        const distance = Math.random() * speed * 3;
        p.start.set(x, y, z);
        p.color.setHex(j % 3 ? tint : 0xff_ff_ff);
        p.velocity.set(
          Math.cos(angle) * distance,
          Math.random() * speed * 3,
          Math.sin(angle) * distance,
        );
        p.rotation.setFromEuler(euler.set(Math.random() * 5, Math.random() * 5, Math.random() * 5));
        p.length = 0.045 + distance * 0.047;
        p.age = 0;
        p.duration = 0.22 + Math.random() * 0.46;
      }
    },
    update(dt: number) {
      let visible = 0;

      for (let i = 0; i < mesh.count; i += 1) {
        const p = at(pool, slot(i));
        p.age += dt;
        const k = p.age / p.duration;

        if (k >= 1) {
          continue;
        }

        if (i !== visible) {
          pool[slot(i)] = at(pool, slot(visible));
          pool[slot(visible)] = p;
        }

        position.copy(p.start).addScaledVector(p.velocity, k);
        position.y -= 2 * k * k;
        size.set(0.016, p.length, 0.016).multiplyScalar(1 - k);
        mesh.setMatrixAt(visible, matrix.compose(position, p.rotation, size));
        mesh.setColorAt(visible, p.color);
        visible += 1;
      }

      mesh.count = visible;
      mesh.visible = visible > 0;

      if (mesh.visible && mesh.instanceColor) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
    reset() {
      mesh.count = 0;
      oldest = 0;
    },
  };
};
