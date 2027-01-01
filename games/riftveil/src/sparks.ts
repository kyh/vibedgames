import * as T from "three";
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

  const point = new T.Object3D();

  const pool = Array.from({ length: capacity }, () => ({
    start: new T.Vector3(),
    velocity: new T.Vector3(),
    rotation: new T.Euler(),
    color: new T.Color(),
    length: 0,
    age: 0,
    duration: 0,
  }));

  let next = 0;

  return {
    emit(x: number, y: number, z: number, tint: number, count: number, speed = 1) {
      for (let j = 0; j < count; j += 1) {
        const p = pool[next];
        next = (next + 1) % capacity;

        if (!p) {
          continue;
        }

        const angle = Math.random() * 7;
        const distance = Math.random() * speed * 3;
        p.start.set(x, y, z);
        p.color.setHex(j % 3 ? tint : 0xff_ff_ff);
        p.velocity.set(
          Math.cos(angle) * distance,
          Math.random() * speed * 3,
          Math.sin(angle) * distance,
        );
        p.rotation.set(Math.random() * 5, Math.random() * 5, Math.random() * 5);
        p.length = 0.045 + distance * 0.047;
        p.age = 0;
        p.duration = 0.22 + Math.random() * 0.46;
      }
    },
    update(dt: number) {
      mesh.count = 0;

      for (const p of pool) {
        if (p.age >= p.duration) {
          continue;
        }

        p.age += dt;
        const k = p.age / p.duration;

        if (k >= 1) {
          continue;
        }

        point.position.copy(p.start).addScaledVector(p.velocity, k);
        point.position.y -= 2 * k * k;
        point.rotation.copy(p.rotation);
        point.scale.set(0.016, p.length, 0.016).multiplyScalar(1 - k);
        point.updateMatrix();
        mesh.setMatrixAt(mesh.count, point.matrix);
        mesh.setColorAt(mesh.count, p.color);
        mesh.count += 1;
      }

      mesh.visible = mesh.count > 0;

      if (mesh.visible && mesh.instanceColor) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
    reset() {
      for (const p of pool) {
        p.duration = 0;
      }

      mesh.count = 0;
      next = 0;
    },
  };
};
