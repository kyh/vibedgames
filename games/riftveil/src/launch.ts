import * as T from "three";
import type { Game } from "./sim.ts";

type Shot = Game["shots"][number];

/** Sample one posed hand per cast. Salvo's three shots share the same release. */
export const handCast = (id: number, count: number, release: number, tint: number) => {
  const origin = new T.Vector3();
  const contacts: T.Vector3[] = [];
  let posed = false;
  let fired = false;

  return {
    origin,
    contacts,
    id,
    tint,
    owns: (shot: number) => shot >= id && shot < id + count,
    get released() {
      return fired;
    },
    interrupt() {
      fired = posed;
    },
    sample(palm: T.Vector3, elapsed: number, dt: number) {
      if (fired) {
        return false;
      }

      origin.copy(palm);
      posed = true;
      fired = contacts.length > 0 || elapsed + Math.min(dt, 1 / 30) * 0.5 >= release;

      return fired;
    },
  };
};

export type HandCast = ReturnType<typeof handCast>;

/** Bridge the hand to the simulated path without moving the hitbox or replaying the windup on a reflection. */
export const boltFlight = (source: HandCast | undefined) => {
  const point = new T.Vector3();
  const direction = new T.Vector3();
  const ray = new T.Vector3();
  let departed: number | undefined;
  let form = 0;
  let extent = 0;

  return {
    point,
    direction,
    get form() {
      return form;
    },
    get extent() {
      return extent;
    },
    advance(shot: Shot, age: number) {
      const speed = Math.hypot(shot.vx, shot.vz);
      direction.set(shot.vx, 0, shot.vz).normalize();
      point.set(shot.x, 1.12, shot.z);

      if (!source) {
        form = 1;
        extent = Math.min(4.7, speed * age);

        return;
      }

      if (source.released && departed === undefined) {
        departed = age;
      }

      const t = departed === undefined ? 0 : Math.max(0, age - departed);
      const blend = Math.min(1, t / 0.105);
      form = T.MathUtils.smoothstep(t, 0, 0.058);
      point.lerp(source.origin, (1 - blend) ** 2);
      ray.subVectors(point, source.origin);
      const length = ray.length();
      extent = Math.min(4.7, length);

      if (length > 0.001) {
        const align = T.MathUtils.smoothstep(length, 3.6, 6.4);
        direction.lerp(ray.normalize(), 1 - align).normalize();
      }
    },
  };
};
