import * as T from "three";
import type { sculpt } from "./features.ts";

type SculptTools = ReturnType<typeof sculpt>;

const { sin, cos, PI } = Math;
const steel = 0x33_24_33;
const gold = 0xf4_c5_78;
const bronze = 0x91_59_2d;
const ember = 0xff_67_1c;
const black = 0x0d_0b_1a;
const ruby = 0x97_18_2b;

const contour = (rows: [number, number, number, number?][], folds: number) => {
  const segments = 24;
  const surface = new T.PlaneGeometry(1, 1, segments, rows.length - 1);
  const p = surface.getAttribute("position");

  for (const [index, [y, w, d, z = 0]] of rows.entries()) {
    for (let j = 0; j <= segments; j += 1) {
      const theta = (2 * PI * j) / segments;
      const r = 1 + folds * sin(theta * 6 + index * 0.73) * cos(theta * 2 - index * 0.28);
      p.setXYZ(index * (segments + 1) + j, w * r * sin(theta), y, d * r * cos(theta) + z);
    }
  }

  surface.computeVertexNormals();

  return surface;
};

const horn = (d: number) => {
  const spike = new T.CylinderGeometry(0.002, 0.082, 1, 9, 10, true);
  const p = spike.getAttribute("position");

  for (let j = 0; j < p.count; j += 1) {
    const t = p.getY(j) + 0.5;
    const x = p.getX(j);
    const z = p.getZ(j);
    const theta = 2.38 * t - 1.17;
    p.setXYZ(
      j,
      d * (0.145 + 0.138 * sin(2.55 * t)) + x * cos(theta),
      0.067 + 0.329 * t - 0.056 * sin(PI * t) + d * x * sin(theta),
      -0.009 - 0.119 * t + z,
    );
  }

  spike.computeVertexNormals();

  return spike;
};

export const helm = ({ add, curve, oval }: SculptTools) => {
  add(
    contour(
      [
        [0.259, 0.002, 0.002],
        [0.193, 0.141, 0.142],
        [0.068, 0.186, 0.188],
        [-0.079, 0.17, 0.16],
        [-0.155, 0.123, 0.115],
      ],
      0,
    ),
    steel,
  );
  add(new T.OctahedronGeometry(1).scale(0.047, 0.227, 0.219), ruby, 0, 0.061, 0);
  add(new T.OctahedronGeometry(1).scale(0.132, 0.119, 0.074), black, 0, -0.038, 0.114);

  for (const d of [-1, 1]) {
    add(horn(d), 0xba_43_1e);
    curve(
      gold,
      0.006,
      [d * 0.008, 0.044, 0.213],
      [d * 0.052, 0.116, 0.171],
      [d * 0.084, 0.163, 0.128],
      [d * 0.042, 0.205, 0.075],
      [0, 0.27, 0],
    );
    curve(bronze, 0.011, [0, 0.073, 0.21], [d * 0.097, 0.145, 0.136], [d * 0.155, 0.163, 0.055]);
    curve(
      gold,
      0.006,
      [d * 0.018, -0.012, 0.19],
      [d * 0.087, 0.006, 0.172],
      [d * 0.15, 0.047, 0.131],
      [d * 0.187, 0.13, 0.056],
    );
    curve(ember, 0.006, [0, 0.095, 0.209], [d * 0.021, 0.135, 0.183], [0, 0.208, 0.097]);
    curve(
      gold,
      0.007,
      [d * 0.166, 0.068, -0.091],
      [d * 0.123, 0.163, -0.112],
      [d * 0.035, 0.212, -0.079],
      [0, 0.267, 0],
    );
    add(
      new T.OctahedronGeometry(1).scale(0.026, 0.176, 0.038),
      gold,
      d * 0.036,
      -0.015,
      0.16,
      0,
      d * 0.35,
      -0.21 * d,
    );

    for (let j = 0; j < 4; j += 1) {
      const x = d * (0.063 + 0.017 * j);
      curve(
        bronze,
        0.004,
        [x, -0.042 + j * 0.011, 0.181 - j * 0.011],
        [x * 0.92, -0.075 + j * 0.006, 0.164 - j * 0.006],
        [x * 0.8, -0.119, 0.133],
      );
    }

    add(new T.ConeGeometry(0.021, 0.124, 9), gold, d * 0.247, 0.342, -0.118, -0.31, 0, d * 0.46);
    oval(ruby, d * 0.168, 0.042, 0, 0.054, 0.095, 0.09);
    curve(gold, 0.012, [0, 0.025, 0.204], [d * 0.117, 0.075, 0.159], [d * 0.174, 0.115, 0.061]);
    curve(
      0xff_d8_61,
      0.007,
      [d * 0.025, 0.004, 0.19],
      [d * 0.077, 0.024, 0.174],
      [d * 0.127, 0.043, 0.135],
    );
    curve(
      ember,
      0.009,
      [0, -0.108, -0.159],
      [d * 0.103, 0.016, -0.156],
      [d * 0.163, 0.144, -0.057],
    );
    add(
      new T.CylinderGeometry(0.055, 0.016, 0.249, 6).scale(1, 1, 0.84),
      ruby,
      0.129 * d,
      -0.043,
      0.106,
      0,
      d * 0.52,
      -0.14 * d,
    );
  }
};
