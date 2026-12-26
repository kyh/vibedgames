import type { Fighter } from "./sim.ts";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const { sin, cos, PI } = Math;
const V = T.Vector3;

const cloth = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.56,
  side: T.DoubleSide,
});

cloth.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
float band=smoothstep(-.04,.035,normal.y+.33*normal.x);
vec3 shade=mix(vec3(.72,.75,.95),vec3(1.09,1.05,1.),band);
float rim=pow(1.-facing,3.)*smoothstep(-.45,.35,normal.y);
outgoingLight=outgoingLight*shade+vec3(.40,.68,.98)*rim;
#include <opaque_fragment>
`,
  );
};

const black = 0x0d_0b_1a;
const silver = 0xc3_c3_dc;
const bronze = 0x91_59_2d;
const navy = 0x22_1f_37;
const gold = 0xf4_c5_78;
const white = 0xf7_ef_eb;
const skin = 0xe5_aa_95;
const cache = new Map<string, T.BufferGeometry>();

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

const locks = (layer: number, j: number) => {
  const angle = (j * 2 * PI) / 16 + layer * 0.23;
  const front = Math.max(0, cos(angle));
  const tip = -0.132 + layer * 0.038 + 0.024 * sin(15 * j) + 0.168 * front;
  const g = new T.CylinderGeometry(0.001, 0.036, 0.2, 6, 8, true);
  const p = g.getAttribute("position");

  for (let k = 0; k < p.count; k += 1) {
    const u = p.getY(k) * 5 + 0.5;
    const t = layer * 0.05 + u * (1 - layer * 0.05);
    const theta = angle + 0.73 * t + 0.24 * sin(23 * j + layer) * t * t;

    const rad =
      0.004 + 0.16 * sin(2.23 * t) + 0.009 * layer + 0.007 * sin(j * 4) + p.getX(k) * 0.83;

    const h =
      0.231 -
      (0.231 - tip) * (1 - cos(1.58 * t)) +
      0.014 * sin(j + t * 4) +
      0.012 * sin(theta) * sin(t * PI);

    const width = p.getZ(k) * (1.25 + 2.1 * sin(t * 2.1));
    p.setXYZ(
      k,
      rad * sin(theta) + width * cos(theta),
      h,
      rad * cos(theta) - width * sin(theta) - 0.02,
    );
  }

  g.computeVertexNormals();

  return g;
};

const train = (d: number, from: number, to: number) => {
  const g = new T.PlaneGeometry(1, 1, Math.ceil((to - from) * 4), 12);
  const p = g.getAttribute("position");

  for (let j = 0; j < p.count; j += 1) {
    const v = 0.5 - p.getY(j);
    const u = from + (p.getX(j) + 0.5) * (to - from);
    const taper = 0.83 + 0.18 * sin(v * 3.14) - 0.52 * v ** 5;
    const hem = (d > 0 ? 0.627 : 0.704) - 0.12 * u - 0.068 * Math.abs(u);
    p.setXYZ(
      j,
      d * (u * 0.077 * taper * (0.47 + 0.53 * sin(PI * v * 0.95)) + 0.078 * sin(v * PI)),
      -hem * v,
      -0.012 -
        0.19 * v +
        (0.056 + 0.041 * sin(v * PI)) * u +
        0.01 * cos(u * 7 + v * 3) -
        0.101 * sin(v * 3),
    );
  }

  g.computeVertexNormals();

  return g;
};

const ember = 0xff_67_1c;
const ruby = 0x97_18_2b;
const steel = 0x33_24_33;
const ice = 0x82_ea_ff;
const frost = 0xda_f5_ff;
const glacier = 0x48_8d_cc;

const fabrics = [
  new Map<number, number>(),
  new Map([
    [white, ruby],
    [navy, 0x39_15_21],
    [silver, steel],
    [gold, 0xff_a9_41],
    [bronze, 0xd0_4a_12],
  ]),
  new Map([
    [white, 0x9c_d9_f8],
    [navy, 0x21_3e_79],
    [silver, frost],
    [gold, 0xde_fc_ff],
    [bronze, 0x55_ac_dc],
    [black, 0x1e_2f_54],
  ]),
];

const sculpt = (hero: number) => {
  const parts: T.BufferGeometry[] = [];

  const add = (
    geometry: T.BufferGeometry,
    c: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateX(rx);
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    const col = new T.Color(fabrics[hero]?.get(c) ?? c);
    const { count } = g.getAttribute("position");
    const data = new Float32Array(3 * count);

    for (let j = 0; j < count; j += 1) {
      col.toArray(data, 3 * j);
    }

    g.setAttribute("color", new T.BufferAttribute(data, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  };

  const oval = (
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot = 0,
  ) => {
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z, 0, 0, rot);
  };

  const band = (c: number, y: number, h: number, top: number, base: number, depth = 1) => {
    add(new T.CylinderGeometry(top, base, h, 16).scale(1, 1, depth), c, 0, y, 0);
  };

  const curve = (c: number, width: number, ...points: [number, number, number][]) => {
    add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new V(...p))), 10, width, 5),
      c,
    );
  };

  return { tools: { add, oval, band, curve }, parts };
};

const buildSection = (
  hero: number,
  name: string,
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  build: (tools: ReturnType<typeof sculpt>["tools"]) => void,
) => {
  const group = new T.Group();
  group.position.set(x, y, z);
  parent.add(group);
  const key = `${hero}:${name}`;
  let geometry = cache.get(key);

  if (!geometry) {
    const { tools, parts } = sculpt(hero);
    build(tools);
    geometry = mergeGeometries(parts);
    cache.set(key, geometry);
  }

  group.add(new T.Mesh(geometry, cloth));

  return group;
};

type SculptTools = ReturnType<typeof sculpt>["tools"];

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

const helm = ({ add, curve, oval }: SculptTools) => {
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
    add(new T.ConeGeometry(0.021, 0.124, 9), gold, d * 0.247, 0.342, -0.118, -0.31, 0, d * 0.46);
    oval(ruby, d * 0.168, 0.042, 0, 0.054, 0.095, 0.09);
    curve(gold, 0.012, [0, 0.025, 0.204], [d * 0.117, 0.075, 0.159], [d * 0.174, 0.115, 0.061]);
    curve(
      0xff_d8_61,
      0.012,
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
      new T.OctahedronGeometry(1).scale(0.064, 0.152, 0.046),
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

const crown = ({ add, curve }: SculptTools) => {
  for (const d of [-1, 1]) {
    curve(glacier, 0.022, [0, 0.066, 0.162], [d * 0.184, 0.128, 0], [0, 0.056, -0.223]);
    curve(frost, 0.01, [0, 0.058, 0.18], [d * 0.195, 0.102, 0], [0, 0.044, -0.227]);

    for (let j = 0; j < 3; j += 1) {
      add(
        new T.OctahedronGeometry(1).scale(0.036, 0.117 + j * 0.027, 0.035),
        j === 1 ? frost : ice,
        d * (0.191 - j * 0.021),
        0.182 + j * 0.032,
        0.056 - j * 0.089,
        -0.16 * j,
        0,
        -d * (0.49 - j * 0.14),
      );
    }
  }

  add(new T.OctahedronGeometry(1).scale(0.04, 0.107, 0.028), ice, 0, 0.118, 0.184);
};

const plait = ({ oval, add }: SculptTools) => {
  for (let j = 0; j < 10; j += 1) {
    const t = j / 10;

    for (const d of [-1, 1]) {
      oval(
        d > 0 ? frost : 0xbe_d2_ee,
        d * 0.024 * (1 - t * 0.61),
        -0.068 * j + d * 0.014,
        -0.048 * sin((PI * t) / 2),
        0.043 * (1 - t * 0.5),
        0.061 * (1 - t * 0.45),
        0.043 * (1 - t * 0.51),
        d * 0.63,
      );
    }
  }

  add(new T.OctahedronGeometry(1).scale(0.049, 0.054, 0.044), glacier, 0, -0.64, -0.048);
  add(new T.OctahedronGeometry(1).scale(0.046, 0.104, 0.043), ice, 0, -0.754, -0.063, -0.13);
};

const pennant = ({ add }: SculptTools) => {
  for (const d of [-1, 1]) {
    const g = new T.PlaneGeometry(1, 1, 4, 14);
    const p = g.getAttribute("position");

    for (let j = 0; j < p.count; j += 1) {
      const t = 0.5 - p.getY(j);
      const x = p.getX(j);
      p.setXYZ(
        j,
        d * (0.075 + 0.176 * t + 0.047 * sin(t * 6)) + x * (0.137 - 0.112 * t * t),
        -0.48 * t + 0.072 * sin(t * 6) - 0.088 * d * x * t,
        -0.12 - 0.422 * t + 0.047 * sin(t * 9) + d * 0.025 * x,
      );
    }

    g.computeVertexNormals();
    add(g, d > 0 ? ember : 0xe7_34_0b);
  }
};

const mantle = ({ add, curve }: SculptTools) => {
  for (const d of [-1, 1]) {
    for (let j = 0; j < 5; j += 1) {
      const side = 0.086 + j * 0.028;
      add(
        new T.OctahedronGeometry(1).scale(0.087, 0.32 - j * 0.031, 0.024),
        j % 2 === 0 ? glacier : ice,
        d * side,
        0.307 + j * 0.031,
        -0.157 + j * 0.009,
        0.22,
        0,
        d * 0.31,
      );
    }

    curve(frost, 0.014, [0, 0.421, -0.181], [d * 0.143, 0.47, -0.176], [d * 0.268, 0.54, -0.097]);
  }
};

const armor = ({ add, band }: SculptTools, d: number) => {
  for (let j = 0; j < 3; j += 1) {
    const width = 0.139 + j * 0.013;
    add(new T.CylinderGeometry(width * 0.65, width, 0.108, 7), steel, 0, 0.109 - j * 0.079, 0);
    band(j === 1 ? ember : gold, 0.058 - j * 0.079, 0.014, width, width + 0.002);
  }

  add(
    new T.OctahedronGeometry(1).scale(0.079, 0.19, 0.082),
    ruby,
    0.112 * d,
    0.068,
    0,
    0,
    0,
    -0.71 * d,
  );
};

export const palette = [
  0x38_ea_ff, 0xff_68_38, 0xbb_84_ff, 0xff_c7_40, 0x56_f4_9f, 0xff_5e_a6, 0x60_8f_ff, 0xeb_ff_76,
];

export const fighter = (
  scene: T.Scene,
  color: number,
  glow: (c: number, size: number, parent: T.Object3D) => T.Sprite,
  hero = 0,
) => {
  const section = buildSection.bind(null, hero);
  const knight = hero === 1;
  const oracle = hero === 2;
  const scarfHue = [color, ember, ice][hero] ?? color;
  const root = new T.Group();
  scene.add(root);

  const hip = section("hips", root, 0, 1.01, 0, ({ oval, band }) => {
    oval(black, 0, 0, 0, 0.178, 0.147, 0.132);
    band(gold, 0.09, 0.028, 0.171, 0.179, 0.79);
    band(navy, 0.05, 0.071, 0.176, 0.18, 0.78);
  });

  const body = section("coat", hip, 0, 0.06, 0, (tools) => {
    const { band, oval, curve, add } = tools;

    if (oracle) {
      mantle(tools);
    }

    add(
      contour(
        [
          [0.22, 0.152, 0.11],
          [0.145, 0.146, 0.108],
          [0.02, 0.17, 0.13],
        ],
        0.013,
      ),
      black,
    );
    add(
      contour(
        [
          [0.56, 0.12, 0.09],
          [0.5, 0.24, 0.14],
          [0.438, 0.23, 0.168],
          [0.35, 0.193, 0.142],
          [0.26, 0.162, 0.124],
          [0.23, 0.17, 0.127],
          [0.19, 0.164, 0.121],
        ],
        0.033,
      ),
      white,
    );
    band(gold, 0.19, 0.022, 0.172, 0.172, 0.72);
    add(
      contour(
        [
          [0.59, 0.106, 0.084],
          [0.551, 0.165, 0.119],
          [0.517, 0.247, 0.143],
          [0.467, 0.254, 0.167],
        ],
        0.015,
      ),
      silver,
    );
    band(gold, 0.467, 0.012, 0.254, 0.257, 0.68);
    band(navy, 0.607, 0.108, 0.093, 0.119);
    band(gold, 0.635, 0.011, 0.104, 0.105);

    for (const d of [-1, 1]) {
      curve(
        gold,
        0.008,
        [0, 0.55, -0.102],
        [0.16 * d, 0.49, -0.12],
        [0.113 * d, 0.37, -0.119],
        [0, 0.176, -0.127],
      );
      curve(gold, 0.009, [0, 0.47, -0.17], [0.14 * d, 0.435, -0.132], [0.205 * d, 0.486, -0.079]);
      curve(navy, 0.008, [0, 0.2, -0.124], [0.084 * d, 0.3, -0.125], [0, 0.49, -0.165]);
      curve(
        bronze,
        0.009,
        [0.072 * d, 0.175, -0.113],
        [0.054 * d, 0.112, -0.106],
        [0.048 * d, 0.03, -0.133],
      );
      curve(
        gold,
        0.006,
        [0.14 * d, 0.18, -0.07],
        [0.102 * d, 0.089, -0.09],
        [0.122 * d, 0, -0.101],
      );
      curve(gold, 0.008, [0, 0.19, 0.13], [0.14 * d, 0.38, 0.108], [0, 0.57, 0.126]);
      oval(gold, 0.092 * d, 0.065, -0.108, 0.02, 0.02, 0.015);
    }

    for (const y of [0.267, 0.319, 0.371, 0.423]) {
      oval(gold, 0, y, 0.113 + y * 0.13, 0.014, 0.014, 0.01);
    }

    add(new T.OctahedronGeometry(1).scale(0.066, 0.116, 0.043), gold, 0, 0.44, -0.155);
  });

  const gem = new T.Mesh(
    new T.OctahedronGeometry(1).scale(0.031, 0.062, 0.026),
    new T.MeshBasicMaterial({ color }),
  );

  gem.position.set(0, 0.44, -0.182);
  body.add(gem);
  glow(color, 0.3, gem);

  const head = section("head", body, 0, 0.766, 0, (tools) => {
    if (knight) {
      helm(tools);

      return;
    }

    if (oracle) {
      crown(tools);
    }

    const { oval, add } = tools;
    oval(skin, 0, 0.002, 0.008, 0.129, 0.161, 0.13);
    oval(skin, 0, -0.046, 0.124, 0.015, 0.023, 0.019);

    for (const d of [-1, 1]) {
      oval(black, 0.052 * d, -0.009, 0.127, 0.033, 0.01, 0.007, d * 0.14);
      oval(0xfa_fa_ff, 0.049 * d, -0.021, 0.128, 0.023, 0.009, 0.007, d * 0.14);
      oval(0x4d_d9_fa, 0.047 * d, -0.021, 0.134, 0.009, 0.01, 0.006);
      oval(skin, 0.127 * d, -0.017, 0, 0.023, 0.045, 0.02);
    }

    oval(0x8f_52_4a, 0, -0.087, 0.115, 0.028, 0.003, 0.003);
    oval(0x78_76_a1, 0, 0.048, -0.025, 0.161, 0.159, 0.163);

    const hair = oracle
      ? [0x8d_af_d8, 0xd0_e6_f9, 0xff_ff_ff]
      : [0x76_76_a6, 0xb2_af_d6, 0xe1_dc_f5];

    for (const [layer, tint] of hair.entries()) {
      for (let j = 0; j < 16; j += 1) {
        add(locks(layer, j), tint);
      }
    }
  });

  head.scale.setScalar(knight ? 0.93 : 0.87);
  const braid = oracle ? section("plait", head, 0, -0.034, -0.194, plait) : null;
  const streamer = knight ? section("streamer", body, 0, 0.6, 0, pennant) : null;

  if (knight) {
    body.scale.set(1.12, 1, 1.09);
  }

  const limbs = [-1, 1].map((d) => {
    const thigh = section(`thigh${d}`, hip, 0.094 * d, -0.014, 0, ({ band, oval, add, curve }) => {
      add(
        contour(
          [
            [0, 0.099, 0.105],
            [-0.071, 0.105, 0.117],
            [-0.17, 0.098, 0.107, 0.008],
            [-0.32, 0.073, 0.083, 0.007],
            [-0.4, 0.066, 0.068],
            [-0.435, 0.063, 0.066],
          ],
          0.011,
        ),
        navy,
      );
      curve(
        gold,
        0.006,
        [d * 0.089, -0.01, -0.067],
        [d * 0.083, -0.147, -0.068],
        [d * 0.06, -0.323, -0.045],
        [0, -0.402, -0.071],
      );
      curve(
        bronze,
        0.004,
        [d * 0.101, -0.05, -0.038],
        [d * 0.083, -0.23, -0.035],
        [d * 0.073, -0.356, -0.013],
      );
      oval(black, 0, -0.44, 0, 0.072, 0.076, 0.073);
      band(gold, -0.385, 0.012, 0.073, 0.074);
    });

    const shin = section("boots", thigh, 0, -0.448, 0, ({ band, oval, add, curve }) => {
      add(
        contour(
          [
            [0, 0.065, 0.069],
            [-0.04, 0.076, 0.076],
            [-0.127, 0.08, 0.094, -0.012],
            [-0.206, 0.071, 0.084, -0.012],
            [-0.322, 0.048, 0.056],
            [-0.406, 0.062, 0.067],
          ],
          0.014,
        ),
        black,
      );

      for (const sign of [-1, 1]) {
        curve(
          gold,
          0.006,
          [0, -0.085, -0.101],
          [sign * 0.061, -0.036, -0.051],
          [sign * 0.077, -0.011, 0.009],
        );
        curve(bronze, 0.005, [0, -0.09, -0.104], [sign * 0.048, -0.19, -0.077], [0, -0.31, -0.058]);
      }

      add(new T.OctahedronGeometry(1).scale(0.019, 0.04, 0.012), gold, 0, -0.095, -0.103);
      band(gold, -0.037, 0.025, 0.078, 0.079);
      band(gold, -0.36, 0.022, 0.062, 0.062);
      oval(black, 0, -0.438, 0.049, 0.074, 0.062, 0.141);
      oval(gold, 0, -0.442, 0.165, 0.055, 0.028, 0.026);
    });

    const arm = section(`sleeve${d}`, body, 0.219 * d, 0.461, 0, (tools) => {
      const { band, oval, add } = tools;

      if (knight) {
        armor(tools, d);
      }

      if (oracle) {
        for (let j = 0; j < 3; j += 1) {
          add(
            new T.OctahedronGeometry(1).scale(0.046, 0.173 - j * 0.02, 0.064),
            j === 1 ? frost : ice,
            d * (0.075 + j * 0.02),
            0.086 - j * 0.045,
            -0.041,
            -0.18,
            0,
            -d * (0.45 + j * 0.31),
          );
        }
      }

      oval(white, 0, 0, 0, 0.108, 0.117, 0.111);
      add(
        contour(
          [
            [0, 0.101, 0.105],
            [-0.092, 0.104, 0.105],
            [-0.123, 0.089, 0.088],
            [-0.171, 0.092, 0.091],
            [-0.213, 0.076, 0.077],
            [-0.236, 0.091, 0.083],
            [-0.294, 0.072, 0.072],
          ],
          0.04,
        ),
        white,
      );
      band(gold, -0.095, 0.016, 0.105, 0.105);
      band(navy, -0.27, 0.062, 0.089, 0.087);
      band(gold, -0.235, 0.012, 0.091, 0.091);
      band(gold, 0.024, 0.014, 0.107, 0.111);
      add(new T.OctahedronGeometry(1).scale(0.032, 0.052, 0.019), gold, 0, 0.009, -0.107);
    });

    const fore = section("gauntlet", arm, 0, -0.306, 0, ({ band, oval }) => {
      oval(navy, 0, 0, 0, 0.075, 0.072, 0.073);
      band(white, -0.097, 0.188, 0.081, 0.063);
      band(gold, -0.182, 0.026, 0.079, 0.078);
      band(black, -0.25, 0.129, 0.063, 0.049);
      band(gold, -0.282, 0.015, 0.057, 0.059);
      oval(black, 0, -0.344, 0.018, 0.052, 0.08, 0.058);

      for (let j = -2; j <= 2; j += 1) {
        oval(black, j * 0.018, -0.4, 0.036, 0.012, 0.05 - 0.004 * Math.abs(j), 0.016);
      }
    });

    const tail = section(`tail${d}`, hip, d * 0.14, 0.086, -0.04, ({ add, oval }) => {
      oval(gold, d * 0.016, -0.044, -0.058, 0.025, 0.028, 0.018);
      add(train(d, -1, -0.94), navy);
      add(train(d, -0.94, -0.82), gold);
      add(train(d, -0.82, -0.57), white);
      add(train(d, -0.57, -0.5), silver);
      add(train(d, -0.5, -0.4), white);
      add(train(d, -0.4, -0.34), bronze);
      add(train(d, -0.34, 0.86), white);
      add(train(d, 0.86, 0.95), gold);
      add(train(d, 0.95, 1), navy);
    });

    if (knight) {
      tail.scale.set(1.42, 0.7, 1.08);
      fore.scale.set(1.24, 1, 1.24);
    }

    if (oracle) {
      tail.scale.set(1.41, 1.22, 1.17);
    }

    const cuff = new T.Mesh(
      new T.CylinderGeometry(0.095, 0.089, 0.043, 14),
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.3,
      }),
    );

    arm.add(cuff);
    cuff.position.y = -0.183;
    const orb = glow(color, 0.5, fore);
    orb.position.set(0, -0.39, 0.05);

    return { d, thigh, shin, arm, fore, tail, orb };
  });

  const scarf = new T.Mesh(
    contour(
      [
        [0.034, 0.119, 0.113],
        [0.021, 0.136, 0.128],
        [-0.002, 0.143, 0.146],
        [-0.014, 0.131, 0.14],
        [-0.032, 0.14, 0.139],
      ],
      0.04,
    ),
    new T.MeshStandardMaterial({
      color: scarfHue,
      emissive: scarfHue,
      emissiveIntensity: knight ? 0.7 : 0.19,
    }),
  );

  body.add(scarf);
  scarf.position.y = 0.589;
  scarf.rotation.z = 0.13;
  let action = "";
  let life = 0;
  let duration = 0;
  let walk = 0;

  return {
    root,
    play: (k: string, time: number) => {
      action = k;
      life = time;
      duration = time;
    },
    draw(a: Fighter, dt: number, t: number) {
      root.position.set(a.x, 0, a.z);
      root.rotation.y = Math.atan2(a.fx, a.fz);
      life = Math.max(0, life - dt);

      const strength =
        life > 0
          ? T.MathUtils.smoothstep(duration - life, 0, 0.085) *
            T.MathUtils.smoothstep(life, 0, duration * 0.65)
          : 0;

      const speed = Math.min(1, Math.hypot(a.dx, a.dz) / 5.6);
      const dash = a.dash > 0;
      const cast = ["flare", "storm", "nova"].includes(action) ? strength : 0;
      walk += dt * (4 + speed * 9);
      const lean = (a.dx * a.fz - a.dz * a.fx) / 6;
      hip.position.y =
        0.983 - 0.08 * cast + Math.abs(sin(walk)) * 0.051 * speed + 0.008 * sin(t * 3);
      hip.rotation.y = 0.24 * cos(walk) * speed;
      body.rotation.set(
        0.058 + 0.23 * speed + (dash ? 0.42 : 0) - (action === "hit" ? strength * 0.41 : 0),
        -0.26 * cos(walk) * speed + 0.6 * cast,
        -0.16 * lean,
      );
      head.rotation.y = -body.rotation.y * 0.75;

      if (braid) {
        braid.rotation.set(
          0.17 + speed * 0.47 + 0.05 * sin(5 * t),
          -head.rotation.y,
          0.11 * sin(3 * t) + lean * 0.26,
        );
      }

      if (streamer) {
        streamer.rotation.set(
          speed * 0.61 + 0.12 * sin(7 * t),
          0.17 * sin(t * 4) - lean * 0.37,
          0.12 * sin(5 * t),
        );
      }

      for (const { d, thigh, shin, arm, fore, tail, orb } of limbs) {
        const stride = d * sin(walk) * speed;
        thigh.rotation.set(
          -0.24 - 0.68 * stride - 0.23 * cast,
          0.14 * d,
          (0.12 + cast * 0.19) * d + lean * 0.22 * stride,
        );
        shin.rotation.x = 0.42 + 0.24 * cast + Math.max(0, -stride) * 0.88;
        const reach = d < 0 || action !== "flare" ? cast : 0;
        arm.rotation.set(
          -0.07 + 0.64 * stride - reach * (action === "storm" ? 2.68 : 1.5),
          d * 0.13,
          d * (0.48 + 0.044 * sin(t * 3) + reach * (action === "nova" ? 1 : 0.08)),
        );
        fore.rotation.x = -0.48 - 0.55 * speed + 0.36 * reach;
        tail.rotation.set(
          0.07 + speed * 0.59 + 0.08 * sin(t * 5 + d) + 0.12 * stride,
          d * 0.08,
          d * (0.28 + 0.1 * speed + 0.039 * sin(t * 4 + d)),
        );
        orb.scale.setScalar(0.3 + 0.13 * sin(t * 4) + reach * 0.94);
      }
    },
  };
};
