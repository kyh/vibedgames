import * as THREE from "three";
import { join, paint, place } from "./forest/shapes.ts";
import { createCrystalGeometry } from "./fx-geometry.ts";
import { flameGeometry, vineGeometry } from "./fx-spikes.ts";
import { createToonMaterial } from "./fx-toon.ts";

const POP = 11;

const around = (n: number, r: number, make: (k: number, a: number) => THREE.BufferGeometry) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2 + 0.4;

    return place(make(k, a), [Math.cos(a) * r, 0, Math.sin(a) * r], [0, Math.PI - a, 0]);
  });

const cuffs = () =>
  join([
    ...around(5, 0.72, (k) => vineGeometry().scale(1.05, 1.25 + (k % 2) * 0.35, 1.05)),
    ...[0.24, 0.52].map((y, k) =>
      paint(
        new THREE.TorusGeometry(0.62 - k * 0.05, 0.085, 7, 22)
          .rotateX(Math.PI / 2 + 0.16 * (k * 2 - 1))
          .translate(0, y, 0),
        0x8c_c8_4c,
      ),
    ),
  ]);

const iceFeet = () =>
  join(
    around(9, 0.56, (k) =>
      paint(
        createCrystalGeometry({ seed: k + 2, sides: 5, taper: 0.2 })
          .scale(0.42, 0.44 + (k % 3) * 0.17, 0.42)
          .rotateZ(0.3),
        0x8a_d0_f8,
        0xf4_fc_ff,
      ),
    ),
  );

const fire = () =>
  join([
    place(flameGeometry(), [0.42, 0.62, 0.12], [0, 0.4, -0.2], [0.62, 0.86, 0.62]),
    place(flameGeometry(), [-0.4, 0.5, 0.2], [0, 2.1, 0.2], [0.54, 0.74, 0.54]),
    place(flameGeometry(), [0, 0.7, -0.44], [0, 4, 0], [0.62, 1, 0.62]),
  ]);

const jaws = () =>
  join([
    ...[-1, 1].map((side) =>
      paint(
        new THREE.TorusGeometry(0.66, 0.1, 7, 14, Math.PI)
          .rotateX(side * 0.62)
          .translate(0, 0.12, side * 0.2),
        0x5e_66_78,
        0x9a_a6_ba,
      ),
    ),
    ...around(12, 0.62, (k) =>
      paint(
        new THREE.ConeGeometry(0.13, 0.62, 5).rotateZ(0.5).translate(0, 0.42 + (k % 2) * 0.1, 0),
        0xa8_b2_c4,
        0xff_ff_ff,
      ),
    ),
    paint(
      new THREE.TorusGeometry(0.72, 0.1, 7, 22).rotateX(Math.PI / 2).translate(0, 0.12, 0),
      0x5e_66_78,
    ),
  ]);

const looks = {
  fire: { make: fire, shade: 0.86, tint: 0xff_ff_ff },
  ice: { make: iceFeet, shade: 0.7, tint: 0xff_ff_ff },
  jaws: { make: jaws, shade: 0.6, tint: 0xff_ff_ff },
  vines: { make: cuffs, shade: 0.6, tint: 0x7c_c0_48 },
} as const;

type PropKind = keyof typeof looks;

const shared = new Map<PropKind, { geo: THREE.BufferGeometry; mat: THREE.Material }>();

const partsOf = (kind: PropKind) => {
  const known = shared.get(kind);

  if (known) {
    return known;
  }

  const look = looks[kind];
  const mat = createToonMaterial({ rim: 0.22, shade: look.shade, step: 0.5 });
  mat.vertexColors = true;
  mat.color.setHex(look.tint);
  const parts = { geo: look.make(), mat };
  shared.set(kind, parts);

  return parts;
};

/** What a status puts on a body: vines round a rooted hero's legs, ice on a
 *  slowed one's feet, flames on a burning one. */
export class StatusProps {
  private readonly worn = new Map<PropKind, { mesh: THREE.Mesh; size: number }>();
  private readonly group: THREE.Object3D;

  constructor(group: THREE.Object3D) {
    this.group = group;
  }

  wear(kind: PropKind, on: boolean, dt: number, now: number) {
    let prop = this.worn.get(kind);

    if (!prop) {
      if (!on) {
        return;
      }

      const { geo, mat } = partsOf(kind);
      prop = { mesh: new THREE.Mesh(geo, mat), size: 0 };
      prop.mesh.castShadow = kind !== "fire";
      this.group.add(prop.mesh);
      this.worn.set(kind, prop);
    }

    prop.size += ((on ? 1 : 0) - prop.size) * Math.min(1, dt * POP);
    prop.mesh.visible = prop.size > 0.04;

    const lick =
      kind === "fire" ? 1 + 0.16 * Math.sin(now * 0.021) + 0.08 * Math.sin(now * 0.047) : 1;

    prop.mesh.scale.set(prop.size, prop.size * lick, prop.size);
  }

  hide() {
    for (const prop of this.worn.values()) {
      prop.size = 0;
      prop.mesh.visible = false;
    }
  }

  dispose() {
    for (const { mesh } of this.worn.values()) {
      mesh.removeFromParent();
    }

    this.worn.clear();
  }
}
