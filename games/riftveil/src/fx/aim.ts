import * as T from "three";
import type { Range } from "./noise.ts";

export interface Burst {
  at: T.Vector3;
  /** Where it is thrown. Left out: up. */
  way?: T.Vector3 | undefined;
  /** 0 straight along `way`, 1 a wide cone, 3 and more every way. */
  spread?: number;
  count: number;
  /** Metres per second as it leaves. */
  speed: Range;
  /** Seconds one lives. */
  life: Range;
  /** Metres around `at` it starts in. */
  radius?: number;
  /** Seconds before the first leaves. */
  delay?: number;
  /** Seconds over which they leave. */
  over?: number;
}

const point = new T.Vector3();

/** A random point in a ball one metre in radius. The vector is reused. */
export const scatter = () => {
  do {
    point.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
  } while (point.lengthSq() > 1);

  return point;
};

/** A random direction in a burst, as a unit vector. */
export const throwAlong = (out: T.Vector3, way: T.Vector3 | undefined, spread: number) => {
  scatter();

  if (way) {
    out.copy(way).addScaledVector(point, spread);
  } else {
    out.set(0, 1, 0).addScaledVector(point, spread);
  }

  return out.normalize();
};
