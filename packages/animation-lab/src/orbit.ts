import type { Point } from "./analysis.ts";

interface Vector {
  x: number;
  y: number;
  z: number;
  set: (x: number, y: number, z: number) => void;
}

interface Matrix {
  elements: ArrayLike<number>;
}

interface Camera {
  position: Vector;
  matrixWorldInverse: Matrix;
  projectionMatrix: Matrix;
  updateMatrixWorld: () => void;
}

interface Orbit {
  target: Vector;
  update: () => void;
}

const FOLLOW_BACK = 2;

const FOLLOW_UP = 0.5;

const transform = ({ elements: e }: Matrix, [x, y, z]: Point) => {
  const row = (i: number) =>
    (e[i] ?? 0) * x + (e[i + 4] ?? 0) * y + (e[i + 8] ?? 0) * z + (e[i + 12] ?? 0);

  const w = row(3);

  return [row(0) / w, row(1) / w, row(2) / w] satisfies Point;
};

/**
 * Camera presets, view restore and overlay projection for a Three.js camera with OrbitControls.
 * Spread the result into the adapter. `facing` is the heading of the character's front in radians,
 * 0 along +Z.
 */
export const threeViews = (
  camera: Camera,
  orbit: Orbit,
  {
    target = [0, 0.9, 0],
    distance = 4,
    facing = 0,
    pitch = 0.12,
  }: { target?: Point; distance?: number; facing?: number; pitch?: number } = {},
) => {
  const look = (offset: number) => () => {
    const [x, y, z] = target;
    const flat = Math.cos(pitch) * distance;
    orbit.target.set(x, y, z);
    camera.position.set(
      x + Math.sin(facing + offset) * flat,
      y + Math.sin(pitch) * distance,
      z + Math.cos(facing + offset) * flat,
    );
    orbit.update();
    camera.updateMatrixWorld();
  };

  return {
    views: {
      "Three-quarter": look(0.65),
      Front: look(0),
      Side: look(Math.PI / 2),
      Rear: look(Math.PI),
    },
    saveView: () => {
      const { x, y, z } = camera.position;
      const { x: tx, y: ty, z: tz } = orbit.target;

      return () => {
        orbit.target.set(tx, ty, tz);
        camera.position.set(x, y, z);
        orbit.update();
        camera.updateMatrixWorld();
      };
    },
    project: (point: Point) => {
      const [x, y] = transform(
        camera.projectionMatrix,
        transform(camera.matrixWorldInverse, point),
      );

      return [(x + 1) / 2, (1 - y) / 2] as const;
    },
    follow: (height: number) => {
      const { x, y, z } = camera.position;
      const { x: tx, y: ty, z: tz } = orbit.target;
      const back = Math.max(0, height) * FOLLOW_BACK;
      const range = Math.hypot(x - tx, y - ty, z - tz) || 1;
      camera.position.set(
        x + ((x - tx) / range) * back,
        y + ((y - ty) / range) * back + Math.max(0, height) * FOLLOW_UP,
        z + ((z - tz) / range) * back,
      );

      return () => {
        camera.position.set(x, y, z);
      };
    },
  };
};
