import * as T from "three";
import { altitude } from "./arena.ts";
import type { sight } from "./aim.ts";
import type { Fighter } from "./state.ts";

const { damp } = T.MathUtils;

/** The camera behind the fighter it follows. */
export const follower = (camera: T.PerspectiveCamera, reduced: () => boolean) => {
  let range = 10;
  let raise = 0;
  let rush = 0;
  let lift = 0;
  let fresh = true;

  return {
    cut() {
      fresh = true;
    },
    /** `aiming` lifts the camera so that the mark of a spell can be read from above. */
    place(a: Fighter, look: typeof sight | undefined, aiming: boolean, dt: number) {
      const yaw = look ? look.yaw : Math.atan2(a.fx, -a.fz);
      const focus = look?.focus === true;
      const snap = fresh ? Infinity : 1;
      const still = reduced();
      fresh = false;
      range = damp(range, look ? look.range : 10, 16 * snap, dt);
      raise = damp(raise, Number(aiming), 11 * snap, dt);
      rush = damp(rush, a.dash > 0 || a.leap > 0 ? 1 : 0, a.dash > 0 ? 22 : 7, dt);
      // A thrown or leaping body runs ahead of the camera, which catches up.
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
        (camera.aspect < 1 ? 6.15 : 5.2) +
        lift * 0.38 +
        (60 - Math.min(60, camera.fov)) * 0.138 +
        far * 0.048 +
        raise * 0.9;

      const offset = Math.min(1.05, camera.aspect * 0.68) + lift * 0.11 + near * 0.11;
      const height = 3.05 + lift * (0.71 - far * 0.014) + near * 0.43 + raise * 2;

      camera.position.set(a.x - X * back - Z * offset, height, a.z - Z * back + X * offset);
      camera.lookAt(a.x + X * range, 1.12 - raise * 0.7, a.z + Z * range);
      camera.updateMatrixWorld();
    },
  };
};
