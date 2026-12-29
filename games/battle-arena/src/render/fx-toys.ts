import * as THREE from "three";
import { createCrystalGeometry } from "./fx-geometry.ts";
import { createToonMaterial } from "./fx-toon.ts";
import { join, paint, place, softBox } from "./forest/shapes.ts";

/** Painted, lit clay shared by everything small that flies or waits on the ground. */
export const toyMaterial = (() => {
  const mat = createToonMaterial({ rim: 0.3, shade: 0.58, step: 0.6 });
  mat.vertexColors = true;

  return mat;
})();

const GOLD = [0xe8_8a_14, 0xff_d8_3c] as const;
const TAU = Math.PI * 2;

const crown = () => [
  paint(place(softBox(2, 6), [0, -0.1, 0], [0, 0, 0], [0.42, 0.12, 0.1]), ...GOLD),
  ...[-0.15, 0, 0.15].map((x) =>
    paint(
      place(new THREE.ConeGeometry(0.085, 0.26, 4), [x, 0.06, 0], [0, 0, 0], [1, 1, 0.6]),
      ...GOLD,
    ),
  ),
];

/** A fat gold coin on its edge: raised rim, a crown stamped on both faces. */
export const coinGeometry = () =>
  join([
    paint(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 26).rotateX(Math.PI / 2), ...GOLD),
    paint(new THREE.TorusGeometry(0.44, 0.085, 10, 30), 0xf0_9a_1c, 0xff_ee_7a),
    ...[1, -1].flatMap((side) => crown().map((g) => g.translate(0, 0.02, side * 0.06))),
  ]);

/** The courier's parcel: a teal box, cream ribbon, a bow on top. */
export const parcelGeometry = () =>
  join([
    paint(place(softBox(4, 8), [0, 0, 0], [0, 0, 0], [1.05, 0.95, 1.05]), 0x16_9a_8a, 0x4c_e4_c4),
    paint(place(softBox(4, 8), [0, 0, 0], [0, 0, 0], [0.26, 0.99, 1.1]), 0xe0_a8_4c, 0xff_f0_c0),
    paint(place(softBox(4, 8), [0, 0, 0], [0, 0, 0], [1.1, 0.99, 0.26]), 0xe0_a8_4c, 0xff_f0_c0),
    ...[1, -1].map((side) =>
      paint(
        place(
          new THREE.TorusGeometry(0.17, 0.065, 8, 16),
          [side * 0.2, 0.62, 0],
          [0, 0, side * 0.5],
          [1.2, 0.85, 1.5],
        ),
        0xe0_a8_4c,
        0xff_f0_c0,
      ),
    ),
    paint(place(softBox(2, 4), [0, 0.54, 0], [0, 0, 0], [0.2, 0.18, 0.22]), 0xff_f0_c0),
  ]);

/** A bouncing "here it is" arrow, point down at the origin. */
export const pointerGeometry = () =>
  join([
    paint(new THREE.ConeGeometry(0.5, 0.62, 4).rotateX(Math.PI).translate(0, 0.31, 0), ...GOLD),
    paint(place(softBox(2, 8), [0, 0.86, 0], [0, 0.785, 0], [0.32, 0.6, 0.32]), ...GOLD),
  ]);

const ball = (r: number, low: number, top: number) =>
  paint(new THREE.IcosahedronGeometry(r, 3), low, top);

/** What each kind of shot looks like in flight, nose along +z. */
export const shotGeometry = {
  bolt: () =>
    paint(
      createCrystalGeometry({ bend: 0.1, roughness: 0.3, seed: 3, sides: 6, taper: 0.1 })
        .scale(0.5, 1.25, 0.5)
        .rotateX(Math.PI / 2)
        .translate(0, 0, -0.5),
      0x7a_2c_e0,
      0xe4_b8_ff,
    ),
  ember: () =>
    join([
      ball(0.24, 0xff_7a_10, 0xff_f0_8a),
      paint(
        new THREE.ConeGeometry(0.2, 0.8, 9).rotateX(-Math.PI / 2).translate(0, 0, -0.46),
        0xf0_3c_14,
        0xff_9a_2c,
      ),
    ]),
  fireball: () => ball(0.56, 0xff_6a_10, 0xff_f4_9a),
  hexbolt: () =>
    join([
      ball(0.36, 0x3c_b0_2c, 0xd8_ff_6a),
      ...[0, 1, 2].map((k) =>
        ball(0.13, 0x3c_b0_2c, 0xf0_ff_a0).translate(
          Math.cos((k / 3) * TAU) * 0.42,
          Math.sin((k / 3) * TAU) * 0.42,
          -0.1,
        ),
      ),
    ]),
};
