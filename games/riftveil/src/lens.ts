import * as T from "three";
import { altitude, cover } from "./arena.ts";
import type { sight } from "./aim.ts";
import type { Fighter, Point } from "./state.ts";

const { damp } = T.MathUtils;

const margin = 0.22;

/** How much of the way from `a` to `b` is free of stone, 0 to 1. */
export const freeWay = (a: Point, b: Point, health: readonly number[]) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const long = dx * dx + dz * dz;
  let free = 1;

  for (const [i, c] of cover.entries()) {
    const ox = a.x - c.x;
    const oz = a.z - c.z;
    const r = c.radius + margin;
    const along = ox * dx + oz * dz;
    const inside = ox * ox + oz * oz - r * r;
    const root = along * along - long * inside;

    if (health[i] !== 0 && along < 0 && root > 0) {
      free = Math.min(free, Math.max(0, (-along - Math.sqrt(root)) / long));
    }
  }

  return free;
};

/** The camera behind the fighter it follows. */
export const follower = (camera: T.PerspectiveCamera, reduced: () => boolean) => {
  let range = 10;
  let raise = 0;
  let rush = 0;
  let lift = 0;
  let room = 1;
  const eye = new T.Vector3();
  let fresh = true;

  return {
    cut() {
      fresh = true;
    },
    place(
      a: Fighter,
      look: typeof sight | undefined,
      aiming: boolean,
      coverHp: readonly number[],
      dt: number,
    ) {
      const yaw = look ? look.yaw : Math.atan2(a.fx, -a.fz);
      const focus = look?.focus === true;
      const snap = fresh ? Infinity : 1;
      const still = reduced();
      fresh = false;
      range = damp(range, look ? look.range : 10, 16 * snap, dt);
      raise = damp(raise, Number(aiming), 11 * snap, dt);
      rush = damp(rush, a.dash > 0 || a.leap > 0 ? 1 : 0, a.dash > 0 ? 22 : 7, dt);
      lift = damp(lift, altitude(a), 15 * snap, dt);
      const X = Math.sin(yaw);
      const Z = -Math.cos(yaw);
      const fov = (focus ? 47 : 60) + (still ? 0 : rush * 5);

      if (Math.abs(camera.fov - fov) > 0.02) {
        camera.fov = damp(camera.fov, fov, 16, dt);
        camera.updateProjectionMatrix();
      }

      const far = Math.max(0, range - 13);
      const near = Math.max(0, 8 - range);

      const back =
        (camera.aspect < 1 ? 6.15 : 4.9) +
        lift * 0.38 +
        (60 - Math.min(60, camera.fov)) * 0.138 +
        far * 0.048 +
        raise * 0.9;

      const offset = Math.min(1.05, camera.aspect * 0.68) + lift * 0.11 + near * 0.11;
      eye.set(a.x - X * back - Z * offset, 0, a.z - Z * back + X * offset);
      const free = Math.max(0.56, freeWay(a, eye, coverHp));
      room = damp(room, free, (free < room ? 12 : 3.5) * snap, dt);
      const height = 2.1 + 0.95 * room + lift * (0.71 - far * 0.014) + near * 0.43 + raise * 2;

      camera.position.set(a.x + (eye.x - a.x) * room, height, a.z + (eye.z - a.z) * room);
      camera.lookAt(a.x + X * range, 1.12 - raise * 0.7, a.z + Z * range);
      camera.updateMatrixWorld();
    },
  };
};
