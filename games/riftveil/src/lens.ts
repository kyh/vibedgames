import * as T from "three";
import { altitude } from "./arena.ts";
import type { sight } from "./aim.ts";
import type { Fighter } from "./state.ts";

const { damp, smoothstep } = T.MathUtils;

const glideSeconds = 0.13;

/**
 * The camera behind the fighter it follows. Stone in between opens up (`clearView`), so the camera
 * never has to move for it. A fighter that appears somewhere else draws the camera after it.
 */
export const follower = (camera: T.PerspectiveCamera, reduced: () => boolean) => {
  let range = 10;
  let raise = 0;
  let rush = 0;
  let lift = 0;
  let heading = 0;
  let glide = 0;
  const stood = new T.Vector2();
  const behind = new T.Vector2();
  let fresh = true;

  return {
    cut() {
      fresh = true;
    },
    place(a: Fighter, look: typeof sight | undefined, aiming: boolean, dt: number) {
      const facing = Math.atan2(a.fx, -a.fz) - heading;
      const turn = Math.atan2(Math.sin(facing), Math.cos(facing));
      const yaw = look ? look.yaw : heading + turn * (fresh ? 1 : 1 - Math.exp(-4 * dt));
      heading = yaw;
      const focus = look?.focus === true;
      const snap = fresh ? Infinity : 1;
      const still = reduced();

      if (fresh) {
        glide = 0;
      } else if (Math.hypot(a.x - stood.x, a.z - stood.y) > 1 + 45 * dt) {
        behind.set(stood.x - a.x, stood.y - a.z);
        glide = glideSeconds;
      }

      fresh = false;
      stood.set(a.x, a.z);
      glide = Math.max(0, glide - dt);
      const left = smoothstep(glide, 0, glideSeconds);
      const x = a.x + behind.x * left;
      const z = a.z + behind.y * left;
      range = damp(range, look ? look.range : 10, 16 * snap, dt);
      raise = damp(raise, Number(aiming), 11 * snap, dt);
      rush = damp(rush, a.dash > 0 || a.leap > 0 ? 1 : 0, a.dash > 0 ? 22 : 7, dt);
      const height = altitude(a);
      lift = damp(lift, height, (height < lift ? 24 : 15) * snap, dt);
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
      camera.position.set(
        x - X * back - Z * offset,
        3.05 + lift * (0.71 - far * 0.014) + near * 0.43 + raise * 2,
        z - Z * back + X * offset,
      );
      camera.lookAt(x + X * range, 1.12 - raise * 0.7, z + Z * range);
      camera.updateMatrixWorld();
    },
  };
};
