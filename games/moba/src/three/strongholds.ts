import * as THREE from "three";

import type { Vec2 } from "../sim/math.ts";
import type { Unit } from "../sim/types.ts";
import { createInk, GRAIN } from "./pixels.ts";
import type { Ramp, TeamRamp } from "./pixels.ts";
import { Sculpt } from "./sculpt.ts";

const TAU = Math.PI * 2;
const WALLS = 0;
const CRYSTAL = 1;
const FLAGS = [2, 3, 4, 5] as const;

const radiance = (color: number, size: number) => {
  const pixels = new Uint8Array(64 * 64 * 4);

  for (let p = 0; p < 4096; p += 1) {
    const distance = Math.hypot((p % 64) - 31.5, Math.floor(p / 64) - 31.5) / 32;
    pixels.set([255, 255, 255, 220 * Math.max(0, 1 - distance) ** 2], p * 4);
  }

  const map = new THREE.DataTexture(pixels, 64, 64);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  const light = new THREE.Sprite(
    new THREE.SpriteMaterial({
      blending: THREE.AdditiveBlending,
      color,
      depthWrite: false,
      map,
    }),
  );

  light.scale.setScalar(size);

  return light;
};

interface Ruin {
  drop: number;
  spell: number;
  tilt: number;
  wait: number;
}

const TOWER_RUIN: Ruin = { drop: 165, spell: 0.85, tilt: -0.42, wait: 0.06 };

const collapse = (standing: THREE.Object3D, rubble: THREE.Object3D, ruin: Ruin, age: number) => {
  const sunk = Math.min(1, Math.max(0, age - ruin.wait) / ruin.spell);
  const heap = Math.min(1, Math.max(0, (sunk - 0.3) / 0.6));
  standing.visible = sunk < 1;
  standing.position.set(sunk > 0 ? 3 * Math.sin(age * 71) : 0, -ruin.drop * sunk ** 2, 0);
  standing.rotation.z = ruin.tilt * sunk ** 2;
  rubble.visible = heap > 0;
  rubble.scale.y = Math.max(0.05, heap);
};

/** Seconds the keep stands after its Guardian falls, so both deaths are seen. */
export const KEEP_WAIT = 0.65;

const KEEP_RUIN: Ruin = { drop: 250, spell: 1.3, tilt: -0.2, wait: KEEP_WAIT };

interface Masonry {
  s: Sculpt;
  wall: Ramp;
  crown: Ramp;
  cloth: Ramp;
  magic: Ramp;
}

interface Drum {
  x: number;
  z: number;
  r: number;
  deck: number;
  merlons: number;
}

const drum = ({ s, wall, crown }: Masonry, { x, z, r, deck, merlons }: Drum) => {
  const wide = r * 1.34;
  s.with(WALLS, 1, GRAIN.plank).lathe(
    x,
    z,
    [
      [r * 1.16, -4],
      [r * 1.16, 30],
      [r * 1.02, 31],
    ],
    "timber",
    26,
  );
  s.with(WALLS, 2, GRAIN.brick).lathe(
    x,
    z,
    [
      [r, 28],
      [r * 0.97, deck - 24],
    ],
    wall,
    28,
  );
  s.with(WALLS, 3, GRAIN.brick).lathe(
    x,
    z,
    [
      [r * 0.97, deck - 26],
      [wide, deck - 8],
      [wide, deck + 14],
    ],
    crown,
    28,
  );
  s.with(WALLS, 4, GRAIN.brick).lathe(
    x,
    z,
    [
      [wide, deck + 14],
      [wide * 0.84, deck + 14],
      [wide * 0.84, deck],
    ],
    crown,
    28,
  );
  s.with(WALLS, 5, GRAIN.plank)
    .set(x, deck - 1, z)
    .sheet(
      (u, v) => {
        const a = v * Math.PI;
        const half = wide * 0.84 * Math.sin(a);

        return [(u - 0.5) * 2 * half, 0, wide * 0.84 * Math.cos(a)];
      },
      1,
      14,
      "plank",
      [wide * 1.7, wide * 1.7],
    );

  for (let i = 0; i < merlons; i += 1) {
    const a = ((i + 0.5) * TAU) / merlons;
    s.with(WALLS, 6)
      .set(x + Math.sin(a) * wide * 0.93, deck + 13, z + Math.cos(a) * wide * 0.93, 0, a)
      .box((TAU * wide * 0.56) / merlons, 13, wide * 0.2, crown);
  }
};

const slot = ({ s }: Masonry, x: number, y: number, z: number) => {
  s.with(WALLS, 7).set(x, y, z).box(8, 21, 3, "ink");
  s.with(WALLS, 0, GRAIN.bright)
    .set(x, y + 4, z + 1)
    .box(3, 12, 3, "gold");
};

const gate = ({ s, cloth }: Masonry, z: number, wide: number, tall: number) => {
  for (let i = -4; i <= 4; i += 1) {
    const x = (i * wide) / 9;
    const h = tall - wide * 0.5 + Math.sqrt(Math.max(0, (wide * 0.5) ** 2 - x ** 2));
    s.with(WALLS, 8 + (Math.abs(i) % 2), GRAIN.none)
      .set(x, 0, z)
      .box(wide / 9 + 0.4, h, 6, cloth);
  }

  s.with(WALLS, 10, GRAIN.plank).rod(
    [
      [-wide * 0.58, 0, z + 2],
      [-wide * 0.58, tall - wide * 0.45, z + 2],
      [0, tall + 5, z + 2],
      [wide * 0.58, tall - wide * 0.45, z + 2],
      [wide * 0.58, 0, z + 2],
    ],
    [4.4, 4.4, 4.4, 4.4, 4.4],
    "timber",
    6,
    4,
  );

  for (const side of [-1, 1]) {
    s.with(WALLS, 11)
      .set(side * 5, tall * 0.42, z + 4)
      .ball(0, 0, 0, [2.6, 2.6, 2], "gold", 8);
  }
};

const banner = ({ s, cloth }: Masonry, x: number, y: number, z: number, long: number) => {
  s.with(WALLS, 12).set(x, y, z).box(17, long, 2, cloth);
  s.with(WALLS, 12)
    .set(x, y + long, z)
    .box(21, 4, 4, "timber");
  s.with(WALLS, 13)
    .set(x, y + long * 0.4, z + 1.2)
    .ball(0, 0, 0, [4.4, 6, 1.4], "gold", 6);
};

const pole = (
  { s, cloth }: Masonry,
  joint: number,
  [x, y, z]: readonly [number, number, number],
  tall: number,
) => {
  s.with(WALLS, 12)
    .set(x, y, z)
    .lathe(
      0,
      0,
      [
        [1.8, 0],
        [1.8, tall],
      ],
      "timber",
      6,
    );
  s.with(WALLS, 13)
    .set(x, y + tall, z)
    .ball(0, 2, 0, [3.4, 3.4, 3.4], "gold", 7);

  s.with(joint, 14, GRAIN.brush).sheet(
    (u, v) => {
      const taper = 1 - u * 0.62;

      return [u * 30, (v - 0.5) * 21 * taper, 2.6 * Math.sin(u * 6)];
    },
    8,
    4,
    (_u, v) => (v > 0.4 && v < 0.6 ? "pale" : cloth),
    [30, 20],
  );
};

const gem = ({ s, magic }: Masonry, size: number) => {
  s.with(CRYSTAL, 9).lathe(
    0,
    0,
    [
      [0, -29 * size],
      [16 * size, 0],
      [0, 34 * size],
    ],
    magic,
    6,
  );
};

const dais = ({ s, magic }: Masonry, y: number, size: number) => {
  s.with(WALLS, 8).lathe(
    0,
    0,
    [
      [24 * size, y],
      [24 * size, y + 6],
      [19 * size, y + 7],
      [0, y + 7],
    ],
    "timber",
    18,
  );
  s.with(WALLS, 0, GRAIN.bright).lathe(
    0,
    0,
    [
      [17 * size, y + 7.6],
      [12 * size, y + 7.6],
    ],
    magic,
    18,
  );

  for (let i = 0; i < 4; i += 1) {
    const a = ((i + 0.5) * TAU) / 4;
    const [x, z] = [Math.sin(a) * 23 * size, Math.cos(a) * 23 * size];
    s.with(WALLS, 9).rod(
      [
        [x, y, z],
        [x * 1.24, y + 13 * size, z * 1.24],
        [x * 0.92, y + 28 * size, z * 0.92],
      ],
      [4.6, 4, 0.8],
      "gold",
      6,
    );
  }
};

const poles = {
  keep: [
    [-104, 168, -62],
    [104, 168, -62],
    [-104, 132, 66],
    [104, 132, 66],
  ],
  tower: [[-40, 122, -22]],
} as const;

const buildTower = (m: Masonry) => {
  drum(m, { deck: 112, merlons: 8, r: 34, x: 0, z: 0 });
  gate(m, 38, 26, 40);
  slot(m, -21, 62, 25);
  slot(m, 21, 62, 25);
  banner(m, 0, 52, 34, 30);
  dais(m, 111, 0.95);
  pole(m, FLAGS[0], [-40, 122, -22], 44);
  gem(m, 1);
};

const buildKeep = (m: Masonry) => {
  const { s, wall, crown } = m;
  s.with(WALLS, 1, GRAIN.plank).set(0, -6, 0).box(212, 34, 150, "timber");
  s.with(WALLS, 2, GRAIN.brick).set(0, 26, 0).box(204, 56, 142, wall);
  s.with(WALLS, 3, GRAIN.brick).set(0, 80, 0).box(218, 24, 156, crown);
  s.with(WALLS, 5, GRAIN.plank).set(0, 98.5, 0).box(202, 6, 140, "plank");

  for (let i = -3; i <= 3; i += 1) {
    for (const side of [-1, 1]) {
      s.with(WALLS, 6)
        .set(i * 24, 103, side * 72)
        .box(14, 13, 11, crown);
    }
  }

  for (const side of [-1, 1]) {
    drum(m, { deck: 150, merlons: 8, r: 31, x: side * 104, z: -62 });
    drum(m, { deck: 114, merlons: 8, r: 34, x: side * 104, z: 66 });
    slot(m, side * 104, 58, 98);
    banner(m, side * 58, 34, 72, 42);
    slot(m, side * 104, 84, -30);
  }

  drum(m, { deck: 184, merlons: 10, r: 50, x: 0, z: -14 });
  slot(m, -24, 118, 33);
  slot(m, 24, 118, 33);
  banner(m, 0, 112, 37, 38);
  gate(m, 76, 58, 66);

  for (let i = 0; i < 4; i += 1) {
    s.with(WALLS, 4 + (i % 2), GRAIN.brick)
      .set(0, 0, 112 - i * 9)
      .box(78, (i + 1) * 4, 10, "rock");
  }

  for (const [i, at] of poles.keep.entries()) {
    pole(m, FLAGS[i] ?? FLAGS[0], at, 46);
  }

  s.set(0, 0, -14);
  dais(m, 183, 1.5);
  gem(m, 1.6);
};

const buildRubble = (s: Sculpt, wall: Ramp, crown: Ramp, size: number) => {
  s.with(0, 1, GRAIN.brick).lathe(
    0,
    0,
    [
      [size, -4],
      [size * 0.94, 7],
      [0, 9],
    ],
    "rock",
    22,
  );

  for (let i = 0; i < 32; i += 1) {
    const a = i * 2.4;
    const r = size * Math.sqrt(i / 33);
    s.with(0, 2 + (i % 12), i % 5 === 1 ? GRAIN.plank : GRAIN.brick)
      .set(r * Math.cos(a), 2, r * Math.sin(a), 0.2 * Math.sin(i), a, 0.25 * Math.cos(i * 3))
      .box(
        size * 0.35,
        (0.6 - (r / size) * 0.4) * size,
        size * 0.3,
        ([wall, "timber", "rock", crown, wall] as const)[i % 5] ?? wall,
      );
  }
};

const cache = new Map<string, { standing: THREE.BufferGeometry; rubble: THREE.BufferGeometry }>();

const modelOf = (castle: boolean, side: "blue" | "red") => {
  const key = `${side}${String(castle)}`;
  const known = cache.get(key);

  if (known) {
    return known;
  }

  const ramp = (part: TeamRamp) => `${side}${part}` satisfies Ramp;
  const s = new Sculpt();

  const parts = {
    cloth: ramp("Cloth"),
    crown: ramp("Crown"),
    magic: ramp("Magic"),
    wall: ramp("Wall"),
  };

  (castle ? buildKeep : buildTower)({ ...parts, s });
  const heap = new Sculpt();
  buildRubble(heap, parts.wall, parts.crown, castle ? 138 : 54);
  const model = { rubble: heap.finish(), standing: s.finish() };
  cache.set(key, model);

  return model;
};

let seeds = 0;

export const createStronghold = (unit: Unit) => {
  const castle = unit.structure?.tier === "ancient";
  const blue = unit.team === "radiant";
  const model = modelOf(castle, blue ? "blue" : "red");
  const scale = castle ? 1.6 : 1;
  const crystalY = castle ? 278 : 178;
  const crystalZ = castle ? -14 : 0;
  const root = new THREE.Group();
  const ink = createInk((seeds += 1));
  const rubbleInk = createInk(seeds);
  const standing = new THREE.Mesh(model.standing, ink.material);
  const rubble = new THREE.Mesh(model.rubble, rubbleInk.material);
  standing.frustumCulled = false;
  root.add(standing, rubble);
  const glow = radiance(blue ? 0x25_e9_ff : 0xff_52_25, scale * 126);
  const joints = ink.uniforms.joints.value;
  const flags = castle ? poles.keep : poles.tower;

  const fade = (player?: Vec2) => {
    if (!player) {
      return 1;
    }

    const dx = Math.abs(player.x - root.position.x);
    const dz = root.position.z - player.y;
    const gap = Math.max(dx - (castle ? 160 : 62), dz - (castle ? 480 : 235), -dz);

    return THREE.MathUtils.lerp(0.32, 1, THREE.MathUtils.smoothstep(gap, -10, 23));
  };

  let seen = 0;
  const ruin = castle ? KEEP_RUIN : TOWER_RUIN;

  const update = (timeSeconds: number, current: Unit, player?: Vec2) => {
    if (current.alive) {
      seen = timeSeconds;
    }

    const age = seen === 0 ? 99 : timeSeconds - seen;
    collapse(standing, rubble, ruin, current.alive ? 0 : age);
    glow.visible = current.alive;

    if (!current.alive) {
      return;
    }

    const t = timeSeconds + unit.x * 0.01;
    const y = crystalY + Math.sin(t * 2.2) * 4;
    joints[CRYSTAL]?.makeRotationY(t).setPosition(0, y, crystalZ);
    glow.position.copy(root.position).add(new THREE.Vector3(0, y + 8, crystalZ + 18 * scale));
    const opacity = fade(player);
    ink.uniforms.fade.value = opacity;

    glow.material.opacity =
      opacity * ((current.structure?.attackable === true ? 0.6 : 0.36) + Math.sin(3 * t) * 0.1);

    for (const [i, [x, py, z]] of flags.entries()) {
      joints[FLAGS[i] ?? FLAGS[0]]
        ?.makeRotationY(0.34 * Math.sin(t * 2.6 + i * 1.7) + 0.2)
        .setPosition(x + 2, py + (castle ? 34 : 32), z);
    }
  };

  update(0, unit);

  return {
    glow,
    root,
    update,
    dispose() {
      root.removeFromParent();
      glow.removeFromParent();
      glow.material.map?.dispose();
      glow.material.dispose();
      ink.material.dispose();
      rubbleInk.material.dispose();
    },
  };
};
