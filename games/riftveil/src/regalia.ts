import { tailored } from "./folds.ts";
import { drape, sway } from "./drape.ts";
import { legSolver } from "./footwork.ts";
import { movement } from "./motion.ts";
import { expression, strand } from "./features.ts";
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
  shader.vertexShader = `attribute float finish; varying float surfaceType; varying vec3 surfacePoint;\n${shader.vertexShader.replace(
    "#include <begin_vertex>",
    "#include <begin_vertex>\nsurfaceType=finish;surfacePoint=position;",
  )}`;
  shader.fragmentShader = `varying float surfaceType; varying vec3 surfacePoint;\n${shader.fragmentShader}`;
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
float band=smoothstep(-.04,.035,normal.y+.33*normal.x);
vec3 shade=mix(vec3(.72,.75,.95),vec3(1.09,1.05,1.),band);
float rim=pow(1.-facing,3.)*smoothstep(-.45,.35,normal.y);
vec3 paint=diffuseColor.rgb;
float lightBand=smoothstep(-.16,-.09,dot(normal,vec3(.48,.69,.41)));
vec3 cel=paint*mix(vec3(.37,.33,.55),vec3(1.04,.96,.97),lightBand);
outgoingLight=mix(outgoingLight*shade,cel,.69)+vec3(.21,.36,.59)*rim;
if(surfaceType>3.5){
 float facet=dot(normal,vec3(.62,.66,.39));
 outgoingLight=mix(vec3(.035,.126,.33),vec3(.66,.96,1.),smoothstep(-.65,.89,facet));
 outgoingLight+=vec3(.28,.47,.55)*step(.82,facet);
}else if(surfaceType>2.5){
 outgoingLight=paint*2.4+vec3(.13,.025,.004);
}else if(surfaceType>1.5){
 float a=atan(surfacePoint.z,surfacePoint.x);
 float stripe=abs(surfacePoint.y-.103+.019*sin(3.*a)+.006*sin(31.*a));
 float gloss=(1.-smoothstep(.009,.014,stripe))*smoothstep(.15,.68,sin(7.*a+.9)+.55*cos(17.*a+.5)+.26);
 float shadeBand=.55+.45*smoothstep(-.11,-.035,dot(normal,vec3(.28,.74,.49)));
 outgoingLight=paint*shadeBand*vec3(.86,.83,.98)+gloss*(.25*paint+vec3(.05,.052,.065))*facing+.032*rim;

}else if(surfaceType>.5){
 float shine=smoothstep(.54,.69,dot(normal,vec3(.4,.72,.51)));
 outgoingLight+=paint*shine*.48+vec3(.26,.22,.17)*pow(facing,10.);
}
float edge=1.-smoothstep(.013,.14,facing);
float closeup=1.-smoothstep(4.,9.,length(vViewPosition));
if(surfaceType<.5){
 outgoingLight*=mix(vec3(.77,.78,.89),vec3(1.),smoothstep(-.24,-.18,normal.y));
}
outgoingLight=mix(outgoingLight,vec3(.013,.009,.032),edge*(.49+.34*closeup));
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

const train = (d: number, from: number, to: number) => {
  const g = new T.PlaneGeometry(1, 1, Math.ceil((to - from) * 9), 12);
  const p = g.getAttribute("position");

  const tones = [];

  for (let j = 0; j < p.count; j += 1) {
    const v = 0.5 - p.getY(j);
    const u = from + (p.getX(j) + 0.5) * (to - from);
    const taper = 0.83 + 0.18 * sin(v * 3.14) - 0.52 * v ** 5;
    const hem = (d > 0 ? 0.627 : 0.704) - 0.12 * u - 0.068 * Math.abs(u);
    const trough = Math.max(0, -cos(u * 8 + v * 2.3) - 0.14 * v);
    const tone = 1 - 0.61 * trough * trough;
    tones.push(tone, tone, tone);
    p.setXYZ(
      j,
      d * (u * 0.077 * taper * (0.47 + 0.53 * sin(PI * v * 0.95)) + 0.078 * sin(v * PI)),
      -hem * v + 0.027 * v ** 4 * sin(7 * u + 2 * d),
      -0.012 -
        0.19 * v +
        (0.056 + 0.041 * sin(v * PI)) * u +
        (0.008 + 0.029 * v) * cos(u * 8 + v * 2.3) -
        0.101 * sin(v * 3),
    );
  }

  g.name = "fabric";
  g.setAttribute("color", new T.Float32BufferAttribute(tones, 3));
  g.computeVertexNormals();

  return g;
};

const ember = 0xff_67_1c;
const ruby = 0x97_18_2b;
const steel = 0x33_24_33;
const ice = 0x82_ea_ff;
const frost = 0xda_f5_ff;
const glacier = 0x48_8d_cc;

const skirt = (d: number, from: number, to: number) => {
  const panel = new T.PlaneGeometry(1, 1, 25, 10);
  const p = panel.getAttribute("position");

  const tones = [];

  for (let i = 0; i < p.count; i += 1) {
    const v = 0.5 - p.getY(i);
    const u = from + (to - from) * (0.5 + p.getX(i));
    const a = 0.32 + v * 0.53 + u * 2.26;
    const r = 0.185 + 0.153 * v + 0.036 * sin(u * 19 + v * 2) * v;
    const trough = Math.max(0, -cos(u * 19 + v * 2) - 0.14 * v);
    const tone = 1 - 0.61 * trough * trough;
    tones.push(tone, tone, tone);
    p.setXYZ(
      i,
      d * (sin(a) * r - 0.14),
      -0.02 - v * (0.28 + 0.29 * u + 0.055 * sin(6 * u)) + 0.034 * v ** 3 * cos(19 * u + 2 * d),
      0.04 + cos(a) * r * 0.84 - 0.096 * v,
    );
  }

  panel.name = "fabric";
  panel.setAttribute("color", new T.Float32BufferAttribute(tones, 3));
  panel.computeVertexNormals();

  return panel;
};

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
  const metals = new Set([gold, silver, bronze, steel, glacier]);
  const lights = new Set([ember, 0xff_d8_61]);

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
    const hair =
      (geometry.hasAttribute("color") && geometry.name !== "fabric") || geometry.name === "lock";

    let finish = Number(metals.has(c));

    if (hair) {
      finish = 2;
    }

    if (lights.has(c)) {
      finish = 3;
    }

    if (c === ice || c === frost) {
      finish = 4;
    }

    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateX(rx);
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    const col = new T.Color(fabrics[hero]?.get(c) ?? c);
    const { count } = g.getAttribute("position");
    const data = new Float32Array(3 * count);

    g.setAttribute("finish", new T.BufferAttribute(new Float32Array(count).fill(finish), 1));
    const painted = g.hasAttribute("color");
    const paint = g.getAttribute("color");
    const shade = new T.Color();

    for (let j = 0; j < count; j += 1) {
      shade
        .copy(col)
        .multiplyScalar(painted ? paint.getX(j) : 1)
        .toArray(data, 3 * j);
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
    add(new T.CylinderGeometry(top, base, h, 24, 1, true).scale(1, 1, depth), c, 0, y, 0);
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
    drape(geometry, name, hero);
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

const fringe = (add: SculptTools["add"], oracle: boolean, main: number, light: number) => {
  const count = oracle ? 8 : 10;

  for (let j = 0; j < count; j += 1) {
    const f = (j / (count - 1)) * 2 - 1;
    const part = oracle ? -0.016 : -0.067;

    const y = oracle
      ? 0.024 + 0.018 * sin(j * 4.71) - 0.084 * Math.abs(f) ** 3
      : 0.023 + 0.028 * sin(j * 4.95) - 0.041 * Math.abs(f) ** 5;

    const z = 0.153 - f * f * 0.062;
    const tip = oracle ? f * 0.168 : f * 0.145 + 0.028;
    add(
      strand(
        oracle ? 0.041 : 0.035,
        [part, 0.197, -0.018],
        [part * 0.55 + 0.059 * f, 0.198 - 0.031 * f * f, 0.087],
        [0.121 * f + part * 0.34, 0.122, z - 0.004],
        [0.135 * f, 0.071, z + 0.012],
        [tip, y, z + 0.018 - 0.013 * sin(j)],
      ),
      j % 3 === 1 ? light : main,
    );
  }
};

const hairstyle = ({ add }: SculptTools, oracle: boolean) => {
  const main = oracle ? 0xbf_d8_fa : 0xc8_be_e2;
  const shade = oracle ? 0x72_94_c7 : 0x83_77_aa;
  const light = oracle ? 0xe1_f4_ff : 0xed_e8_fa;
  const cap = new T.SphereGeometry(1, 40, 22, 0, 2 * PI, 0, 1.395);
  cap.scale(0.163, 0.18, 0.172);
  cap.name = "lock";
  add(cap, main, 0, 0.043, -0.016);

  const back = contour(
    [
      [0.168, 0.102, 0.094, -0.053],
      [0.088, 0.153, 0.14, -0.05],
      [0.002, 0.151, 0.116, -0.068],
      [-0.062, 0.116, 0.074, -0.077],
      [-0.093, 0.056, 0.032, -0.072],
      [-0.097, 0.01, 0.008, -0.068],
    ],
    0.01,
  );

  back.name = "lock";
  add(back, shade);

  for (const d of [-1, 1]) {
    for (let j = 0; j < 12; j += 1) {
      const a = 1.12 + (j / 11) * 2.04;

      const x = d * sin(a);
      const z = cos(a);

      const turn = oracle ? 0.033 : 0.031;

      const reach = oracle
        ? 0.126 + 0.037 * sin(a) + 0.041 * sin(j * 3.95)
        : 0.135 + 0.031 * sin(j * 2);

      add(
        strand(
          0.05,
          [0, 0.215, -0.033],
          [x * 0.123, 0.17, z * 0.133 - 0.023],
          [x * 0.164, 0.086, z * 0.175 - 0.024],
          [x * 0.16, 0.002, z * 0.161 - 0.028],
          [
            x * (0.152 + 0.01 * sin(j * 3.3)),
            -reach * 0.72,
            z * 0.157 - 0.037 + 0.023 * cos(j * 3.4),
          ],
          [x * (0.14 + turn * sin(j * 4.3)), -reach, z * 0.149 - 0.034 + turn * cos(j * 3.4)],
        ),
        j % 3 === 1 ? main : shade,
      );
    }

    for (let j = 0; j < 3; j += 1) {
      const x = 0.126 + j * 0.012;
      add(
        strand(
          0.022,
          [0, 0.214, 0.002],
          [d * 0.109, 0.154, 0.086],
          [d * x, 0.043, 0.092 - j * 0.028],
          [d * (x + 0.003), -0.068, 0.077 - j * 0.017],
          [
            d * (oracle ? 0.177 + 0.015 * j : 0.131 + j * 0.014),
            oracle ? -0.237 + 0.042 * j : -0.116 + 0.022 * j,
            (oracle ? 0.158 : 0.096) - 0.042 * j,
          ],
        ),
        j === 0 ? light : main,
      );
    }
  }

  fringe(add, oracle, main, light);

  if (!oracle) {
    for (let j = 0; j < 6; j += 1) {
      const x = (j - 2.5) * 0.023;
      add(
        strand(
          0.034,
          [x, 0.145, 0.054],
          [x - 0.012, 0.208, -0.021],
          [x - 0.017, 0.196, -0.088],
          [x - 0.039, 0.116 + 0.032 * sin(j * 9), -0.176],
        ),
        main,
      );
    }
  }
};

const mane = ({ add, oval }: SculptTools) => {
  const base = new T.SphereGeometry(1, 32, 18, 0, 2 * PI, 0, 1.59);
  base.name = "lock";
  add(base.scale(0.155, 0.165, 0.161), 0x42_19_26, 0, 0.075, -0.034);
  oval(0x2c_12_22, 0, 0.019, -0.077, 0.151, 0.174, 0.123);

  for (const d of [-1, 1]) {
    oval(0xb6_62_49, 0.125 * d, -0.034, -0.009, 0.025, 0.045, 0.025);
    oval(gold, 0.139 * d, -0.065, 0.004, 0.009, 0.012, 0.009);

    for (let i = 0; i < 11; i += 1) {
      const a = 1.08 + i * 0.196;
      const x = d * sin(a);
      const z = cos(a);
      add(
        strand(
          0.053,
          [0, 0.209, -0.012],
          [x * 0.13, 0.147, z * 0.143 - 0.033],
          [x * 0.152, 0.085, z * 0.176 - 0.03],
          [x * 0.147, 0.014, z * 0.173 - 0.051],
          [
            x * (0.142 + 0.025 * sin(i * 2)),
            -0.044 - (0.061 * i) / 10 + 0.024 * sin(i * 3.73),
            z * 0.19 - 0.07,
          ],
        ),
        i % 3 === 0 ? 0x76_25_24 : 0x42_19_26,
      );
    }
  }

  const crest = [-1, -0.79, -0.56, -0.27, 0.037, 0.36, 0.59, 0.81, 1];

  for (const [i, f] of crest.entries()) {
    const z = 0.156 - 0.071 * f * f;
    const lift = 0.01 * cos(i * 2.8);

    const lock = strand(
      0.052 + 0.007 * sin(i * 4.61),
      [
        0.161 * f - 0.023,
        0.232 - 0.086 * f * f + 0.017 * sin(i * 3.8),
        -0.123 + 0.038 * sin(i * 2),
      ],
      [0.154 * f - 0.024, 0.238 - 0.074 * f * f + lift, -0.019],
      [0.152 * f - 0.023, 0.214 - 0.063 * f * f + lift, 0.081 - 0.038 * f * f],
      [0.143 * f - 0.011, 0.161 - 0.042 * f * f, z - 0.003 + lift],
      [0.142 * f, 0.108 - 0.024 * f * f, z + 0.012 + lift],
      [0.125 * f + 0.017 * cos(8 * f), 0.055 - 0.08 * f * f + 0.027 * sin(9 * f), z - 0.005],
    );

    add(lock, 0x99_30_23);
  }

  add(
    strand(
      0.032,
      [-0.021, 0.18, 0.088],
      [-0.063, 0.127, 0.158],
      [-0.074, 0.085, 0.17],
      [-0.048, 0.027, 0.171],
      [-0.049, -0.006, 0.16],
    ),
    0xb9_36_21,
  );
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

const plait = ({ add }: SculptTools) => {
  for (let j = 0; j < 10; j += 1) {
    const t = j / 10;

    for (const d of [-1, 1]) {
      const w = 0.056 * (1 - t * 0.46);
      const y = -0.065 * j + 0.027 * d;
      const z = -0.046 * sin((PI * t) / 2);

      const arc = new T.CatmullRomCurve3([
        new V(0, y + 0.031, z),
        new V(d * w * 0.79, y, z - 0.024),
        new V(d * w * 0.68, y - 0.023, z - 0.043),
        new V(-d * w * 0.12, y - 0.045, z - 0.048),
        new V(-d * w * 0.48, y - 0.071, z - 0.025),
        new V(0, y - 0.09, z),
      ]);

      const tuck = new T.TubeGeometry(arc, 16, w * 0.51, 10, false);
      tuck.name = "lock";
      add(tuck, d > 0 ? 0xc9_db_f7 : 0x94_b8_e7);
    }
  }

  add(new T.OctahedronGeometry(1).scale(0.049, 0.054, 0.044), glacier, 0, -0.64, -0.048);
  add(new T.OctahedronGeometry(1).scale(0.046, 0.104, 0.043), ice, 0, -0.754, -0.063, -0.13);
};

const pennant = ({ add }: SculptTools, knight: boolean) => {
  for (const d of [-1, 1]) {
    const g = new T.PlaneGeometry(1, 1, 10, 14);
    const p = g.getAttribute("position");

    for (let j = 0; j < p.count; j += 1) {
      const t = 0.5 - p.getY(j);
      const x = p.getX(j);
      p.setXYZ(
        j,
        d * (0.075 + 0.176 * t + 0.047 * sin(t * 6)) + x * (0.137 - 0.112 * t * t),
        -0.48 * t + 0.072 * sin(t * 6) - 0.088 * d * x * t,
        -0.12 -
          0.422 * t +
          0.047 * sin(t * 9) +
          d * 0.025 * x +
          0.012 * sin(11 * x + 3 * t) * (1 - t),
      );
    }

    g.computeVertexNormals();

    if (knight) {
      add(g, d > 0 ? ember : 0xe7_34_0b);
    } else {
      g.scale(0.76, d > 0 ? 1.31 : 0.83, 1.07);
      add(g, d > 0 ? 0x05_83_a4 : 0x24_b9_c8);
    }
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

const plates = ({ add, band, curve }: SculptTools) => {
  for (let j = 0; j < 4; j += 1) {
    const width = 0.199 + j * 0.018;
    const y = 0.145 + j * 0.096;
    add(
      contour(
        [
          [y + 0.091, width - 0.014, (width - 0.014) * 0.81],
          [y + 0.01, width, width * 0.82],
          [y, width - 0.01, width * 0.78],
        ],
        0.008,
      ),
      j === 3 ? ruby : steel,
    );
    band(bronze, y + 0.007, 0.009, width + 0.001, width + 0.001, 0.82);

    for (const d of [-1, 1]) {
      curve(
        gold,
        0.005,
        [0, y + 0.012, width * 0.83],
        [0.094 * d, y + 0.068, width * 0.75],
        [0.183 * d, y + 0.078, width * 0.52],
      );
    }
  }

  add(new T.OctahedronGeometry(1).scale(0.061, 0.127, 0.035), steel, 0, 0.443, 0.196);
  add(new T.OctahedronGeometry(1).scale(0.024, 0.076, 0.039), ember, 0, 0.443, 0.202);
};

const winterDress = ({ add, curve, band }: SculptTools) => {
  add(
    tailored(
      [
        [0.546, 0.143, 0.128],
        [0.463, 0.238, 0.183],
        [0.365, 0.209, 0.161],
        [0.185, 0.159, 0.142],
        [0.087, 0.178, 0.143],
      ],
      "coat",
    ),
    0x34_4e_89,
  );

  for (const d of [-1, 1]) {
    curve(
      glacier,
      0.015,
      [d * 0.168, 0.52, 0.114],
      [d * 0.101, 0.419, 0.17],
      [0, 0.292, 0.16],
      [d * 0.141, 0.151, 0.091],
    );
    curve(
      frost,
      0.005,
      [d * 0.16, 0.52, 0.122],
      [d * 0.094, 0.419, 0.185],
      [0, 0.304, 0.167],
      [d * 0.132, 0.151, 0.102],
    );

    for (let j = 0; j < 3; j += 1) {
      add(
        new T.OctahedronGeometry(1).scale(0.028, 0.09, 0.017),
        ice,
        d * (0.046 + j * 0.048),
        0.475 + j * 0.011,
        0.189 - 0.016 * j,
        0,
        0,
        -d * (0.32 + 0.16 * j),
      );
    }
  }

  band(white, 0.167, 0.064, 0.168, 0.161, 0.9);
  add(new T.OctahedronGeometry(1).scale(0.056, 0.095, 0.032), glacier, 0, 0.186, 0.145);
};

const satchel = ({ add, curve }: SculptTools) => {
  add(new T.BoxGeometry(0.15, 0.18, 0.091), navy, -0.17, -0.044, 0.117, 0, -0.62, -0.14);
  add(new T.BoxGeometry(0.162, 0.07, 0.11), 0x53_34_29, -0.174, 0.011, 0.125, 0, -0.62, -0.14);
  add(new T.OctahedronGeometry(1).scale(0.023, 0.032, 0.019), gold, -0.208, -0.016, 0.176);
  curve(bronze, 0.009, [-0.235, -0.14, 0.08], [-0.182, -0.131, 0.145], [-0.138, -0.127, 0.176]);
};

const armor = ({ add, band, curve }: SculptTools, d: number) => {
  for (const j of [-1, 1]) {
    curve(
      bronze,
      0.009,
      [d * 0.047, -0.12, j * 0.159],
      [d * 0.111, 0.022, j * 0.113],
      [d * 0.177, 0.153, j * 0.044],
      [d * 0.218, 0.182, j * 0.013],
    );
    curve(
      ember,
      0.004,
      [d * 0.022, -0.08, j * 0.15],
      [d * 0.081, -0.059, j * 0.148],
      [d * 0.142, -0.01, j * 0.068],
    );
  }

  for (let j = 0; j < 3; j += 1) {
    const width = 0.139 + j * 0.013;
    add(
      new T.CylinderGeometry(width * 0.65, width, 0.108, 12, 1, true),
      steel,
      0,
      0.109 - j * 0.079,
      0,
    );
    band(j === 1 ? ember : gold, 0.058 - j * 0.079, 0.014, width, width + 0.002);
    band(black, 0.038 - j * 0.079, 0.035, width - 0.004, 0.104);
  }

  add(
    new T.CylinderGeometry(0.022, 0.085, 0.29, 7).scale(1, 1, 0.94),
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
  const scarfHue = [color, 0xd8_36_14, ice][hero] ?? color;
  const gemHue = [0x7d_f4_ff, ember, ice][hero] ?? ice;
  const root = new T.Group();
  scene.add(root);

  const hip = section("hips", root, 0, 1.01, 0, ({ oval, band, add, curve }) => {
    add(
      contour(
        [
          [0.085, 0.174, 0.137],
          [-0.024, 0.196, 0.148],
          [-0.087, 0.215, 0.158],
        ],
        0.023,
      ),
      navy,
    );

    for (const d of [-1, 1]) {
      curve(
        bronze,
        0.006,
        [0, -0.062, 0.161],
        [d * 0.137, -0.029, 0.126],
        [d * 0.2, -0.033, 0.035],
      );
    }

    for (const d of [-1, 1]) {
      curve(
        gold,
        0.005,
        [d * 0.206, -0.07, -0.069],
        [d * 0.115, -0.036, -0.142],
        [0, -0.016, -0.158],
      );
    }

    for (const d of [-1, 1]) {
      curve(
        gold,
        0.008,
        [0, 0.035, 0.159],
        [0.131 * d, 0.008, 0.121],
        [0.216 * d, -0.059, 0],
        [0.125 * d, 0.018, -0.128],
        [0, 0.041, -0.148],
      );

      for (let j = 0; j < 5; j += 1) {
        const u = j * 0.31;
        oval(bronze, 0.191 * d * sin(u), 0.056, 0.151 * cos(u), 0.011, 0.012, 0.008);
      }
    }

    add(new T.OctahedronGeometry(1).scale(0.055, 0.074, 0.025), gold, 0, 0.041, 0.147);
    add(new T.OctahedronGeometry(1).scale(0.027, 0.045, 0.026), gemHue, 0, 0.041, 0.158);

    if (hero === 0) {
      satchel({ add, curve, oval, band });
    }

    oval(black, 0, 0, 0, 0.178, 0.147, 0.132);
    band(gold, 0.09, 0.028, 0.171, 0.179, 0.79);
    band(navy, 0.05, 0.071, 0.176, 0.18, 0.78);
  });

  const body = section("coat", hip, 0, 0.06, 0, (tools) => {
    const { band, oval, curve, add } = tools;

    if (hero === 0) {
      for (const d of [-1, 1]) {
        curve(
          navy,
          0.025,
          [0, 0.192, 0.135],
          [0.12 * d, 0.393, 0.135],
          [0.182 * d, 0.475, 0.126],
          [0.11 * d, 0.553, 0.104],
        );
        curve(
          gold,
          0.007,
          [0, 0.184, 0.163],
          [0.12 * d, 0.389, 0.163],
          [0.18 * d, 0.474, 0.155],
          [0.11 * d, 0.537, 0.112],
        );
        curve(
          bronze,
          0.006,
          [0, 0.286, 0.152],
          [0.086 * d, 0.423, 0.167],
          [0.075 * d, 0.532, 0.147],
        );
        curve(gold, 0.007, [0, 0.377, 0.176], [0.11 * d, 0.468, 0.162], [0.082 * d, 0.53, 0.139]);
        curve(
          navy,
          0.019,
          [0, 0.217, -0.14],
          [0.144 * d, 0.415, -0.142],
          [0.21 * d, 0.497, -0.093],
        );
        curve(
          gold,
          0.006,
          [0, 0.204, -0.161],
          [0.144 * d, 0.415, -0.161],
          [0.208 * d, 0.509, -0.109],
        );

        for (let j = 0; j < 3; j += 1) {
          const h = 0.422 - 0.047 * j;
          curve(
            bronze,
            0.005,
            [0.008 * d, h, -0.174],
            [d * 0.067, h + 0.022, -0.156],
            [d * 0.108, h + 0.062, -0.151],
          );
          oval(gold, 0.067 * d, h + 0.022, -0.16, 0.009, 0.009, 0.009);
        }
      }
    }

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
      tailored(
        [
          [0.56, 0.12, 0.09],
          [0.5, 0.24, 0.14],
          [0.438, 0.23, 0.168],
          [0.35, 0.193, 0.142],
          [0.26, 0.162, 0.124],
          [0.23, 0.17, 0.127],
          [0.19, 0.164, 0.121],
        ],
        "coat",
      ).scale(oracle ? 0.83 : 1, 1, oracle ? 0.84 : 1),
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
    add(
      new T.CylinderGeometry(0.063, 0.068, 0.141, 32),
      knight ? 0x92_4a_34 : 0xd8_95_80,
      0,
      0.677,
      -0.009,
    );
    add(
      new T.CylinderGeometry(0.066, 0.065, 0.038, 32).rotateZ(-0.175),
      knight ? 0x66_2d_26 : 0xb3_67_62,
      0,
      0.698,
      -0.009,
    );
    band(navy, 0.607, 0.12, 0.082, 0.108);
    band(gold, 0.66, 0.007, 0.086, 0.087);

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

      if (hero === 0) {
        curve(gold, 0.008, [0, 0.19, 0.13], [0.14 * d, 0.38, 0.108], [0, 0.51, 0.088]);
      }

      oval(gold, 0.092 * d, 0.065, -0.108, 0.02, 0.02, 0.015);
    }

    if (knight) {
      plates(tools);
    } else if (oracle) {
      winterDress(tools);
    } else {
      for (const y of [0.267, 0.319, 0.371, 0.423]) {
        oval(gold, 0, y, 0.113 + y * 0.13, 0.014, 0.014, 0.01);
      }

      curve(
        navy,
        0.021,
        [-0.18, 0.506, -0.111],
        [-0.075, 0.398, -0.171],
        [0.116, 0.219, -0.124],
        [0.159, 0.076, -0.077],
      );
      curve(
        gold,
        0.005,
        [-0.18, 0.506, -0.133],
        [-0.075, 0.398, -0.193],
        [0.116, 0.219, -0.146],
        [0.159, 0.076, -0.098],
      );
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

  const head = section("head", body, 0, 0.803, 0.016, (tools) => {
    if (knight) {
      helm(tools);

      return;
    }

    if (oracle) {
      crown(tools);
    }

    const { oval, add, curve } = tools;

    for (const d of [-1, 1]) {
      oval(skin, 0.124 * d, -0.032, -0.002, 0.024, 0.04, 0.023);
      curve(
        gold,
        0.004,
        [0.134 * d, -0.051, 0.011],
        [0.148 * d, -0.086, 0.014],
        [0.152 * d, -0.104, 0.028],
      );
      add(
        new T.OctahedronGeometry(1).scale(0.012, 0.034, 0.013),
        oracle ? ice : gold,
        0.152 * d,
        -0.115,
        0.028,
      );
    }

    hairstyle(tools, oracle);
  });

  head.scale.setScalar(knight ? 0.87 : 0.846);
  let gaze = knight ? null : expression(head, oracle, false);
  let portrait: T.Group | undefined;

  const helmet = (visible: boolean) => {
    if (!knight) {
      return;
    }

    if (!visible && !portrait) {
      portrait = section("portrait", head, 0, 0, 0, mane);
      portrait.scale.x = 0.94;
      gaze = expression(portrait, false, true);
    }

    const [shell] = head.children;

    if (shell && portrait) {
      shell.visible = visible;
      portrait.visible = !visible;
    }
  };

  const braid = oracle ? section("plait", head, 0, -0.034, -0.194, plait) : null;

  const streamer = oracle
    ? null
    : section("streamer", body, 0, 0.6, 0, (tools) => {
        pennant(tools, knight);
      });

  if (knight) {
    body.scale.set(1.12, 1, 1.09);
  } else if (oracle) {
    body.scale.set(0.872, 1, 0.916);
  } else {
    body.scale.set(0.934, 1, 0.962);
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
      oval(black, 0, -0.44, 0, 0.066, 0.074, 0.067);

      if (knight) {
        for (let j = 0; j < 3; j += 1) {
          band(steel, -0.123 - j * 0.092, 0.087, 0.102 - j * 0.006, 0.114 - j * 0.006, 0.99);
          band(bronze, -0.161 - j * 0.092, 0.012, 0.115 - j * 0.006, 0.116 - j * 0.006);
        }
      }

      band(gold, -0.385, 0.012, 0.073, 0.074);
    });

    const shin = section("shin", thigh, 0, -0.448, 0, ({ band, oval, add, curve }) => {
      add(
        contour(
          [
            [0, 0.065, 0.069],
            [-0.04, 0.073, 0.072],
            [-0.127, 0.073, 0.083, -0.006],
            [-0.206, 0.067, 0.076, -0.006],
            [-0.322, 0.048, 0.056],
            [-0.406, 0.062, 0.067],
          ],
          0.014,
        ),
        black,
      );

      if (hero === 0) {
        for (const sign of [-1, 1]) {
          curve(
            gold,
            0.006,
            [0, -0.085, -0.101],
            [sign * 0.061, -0.036, -0.051],
            [sign * 0.077, -0.011, 0.009],
          );
          curve(
            bronze,
            0.005,
            [0, -0.09, -0.104],
            [sign * 0.048, -0.19, -0.077],
            [0, -0.31, -0.058],
          );
        }

        add(new T.OctahedronGeometry(1).scale(0.019, 0.04, 0.012), gold, 0, -0.095, -0.103);
      }

      band(gold, -0.037, 0.025, 0.078, 0.079);

      if (knight) {
        add(
          contour(
            [
              [0.027, 0.088, 0.098, 0.018],
              [-0.062, 0.108, 0.123, 0.012],
              [-0.156, 0.104, 0.119, 0.008],
              [-0.26, 0.084, 0.098, 0.006],
              [-0.338, 0.07, 0.072, 0.012],
            ],
            0.025,
          ),
          steel,
        );
        add(new T.OctahedronGeometry(1).scale(0.092, 0.124, 0.044), ruby, 0, -0.039, 0.115);
        curve(
          gold,
          0.009,
          [0, 0.046, 0.139],
          [0, -0.094, 0.143],
          [0, -0.221, 0.116],
          [0, -0.325, 0.09],
        );
      }

      if (oracle) {
        add(
          contour(
            [
              [0.054, 0.087, 0.096],
              [-0.026, 0.081, 0.086],
              [-0.114, 0.087, 0.101, -0.004],
              [-0.21, 0.078, 0.09],
              [-0.34, 0.055, 0.059],
            ],
            0.026,
          ),
          white,
        );
        band(glacier, 0.036, 0.023, 0.09, 0.088);
        add(new T.OctahedronGeometry(1).scale(0.048, 0.115, 0.028), glacier, 0, -0.074, 0.081);
      }

      band(gold, -0.36, 0.022, 0.062, 0.062);
      oval(navy, 0, -0.427, 0, 0.059, 0.069, 0.064);

      if (hero !== 0) {
        const layer = knight ? 0.114 : 0.106;

        for (const sign of [-1, 1]) {
          curve(
            bronze,
            0.005,
            [0, -0.247, -0.099],
            [sign * 0.061, -0.142, -layer * 0.9],
            [sign * 0.079, -0.069, -layer * 0.68],
          );
        }

        add(new T.OctahedronGeometry(1).scale(0.026, 0.059, 0.015), gold, 0, -0.166, -layer);

        return;
      }

      for (let i = 0; i < 5; i += 1) {
        const h = -0.32 + 0.037 * i;
        curve(bronze, 0.004, [-0.035, h, 0.05], [0, h + 0.012, 0.068], [0.035, h, 0.05]);
      }
    });

    const boot = section("shoe", shin, 0, -0.448, 0, ({ add, curve, band }) => {
      add(
        contour(
          [
            [0.081, 0.058, 0.061],
            [0.033, 0.061, 0.087, 0.016],
            [0.008, 0.069, 0.128, 0.048],
            [-0.026, 0.076, 0.151, 0.077],
            [-0.061, 0.073, 0.151, 0.077],
          ],
          0.006,
        ),
        black,
      );
      add(
        contour(
          [
            [-0.054, 0.077, 0.155, 0.077],
            [-0.065, 0.078, 0.156, 0.077],
            [-0.076, 0.075, 0.151, 0.077],
          ],
          0,
        ),
        bronze,
      );
      add(
        contour(
          [
            [-0.069, 0.079, 0.154, 0.077],
            [-0.088, 0.078, 0.151, 0.077],
            [-0.095, 0.072, 0.145, 0.077],
          ],
          0,
        ),
        navy,
      );
      band(gold, 0.025, 0.012, 0.067, 0.068, 1.26);

      for (const side of [-1, 1]) {
        curve(
          gold,
          0.004,
          [0, -0.04, 0.226],
          [side * 0.063, -0.021, 0.154],
          [side * 0.059, 0.035, 0.035],
        );
        curve(
          silver,
          0.005,
          [0, 0.004, 0.167],
          [0.048 * side, 0.003, 0.141],
          [0.068 * side, -0.011, 0.077],
        );
      }
    });

    const plant = legSolver(thigh, shin, boot, d);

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

      if (!knight) {
        add(new T.CylinderGeometry(0.089, 0.131, 0.101, 16), navy, 0, 0.037, 0);
        band(gold, -0.012, 0.015, 0.132, 0.134);
        band(silver, 0.023, 0.012, 0.119, 0.121);
        add(new T.OctahedronGeometry(1).scale(0.029, 0.061, 0.039), gold, d * 0.11, 0.02, 0);
      }

      oval(white, 0, 0, 0, 0.089, 0.116, 0.089);
      add(
        tailored(
          [
            [0, 0.101, 0.105],
            [-0.092, 0.104, 0.105],
            [-0.123, 0.089, 0.088],
            [-0.171, 0.092, 0.091],
            [-0.213, 0.076, 0.077],
            [-0.236, 0.091, 0.083],
            [-0.294, 0.072, 0.072],
          ],
          "sleeve",
          d,
        ),
        white,
      );

      if (!knight && !oracle && d === 1) {
        for (let j = 0; j < 3; j += 1) {
          const y = 0.076 - 0.049 * j;
          band(navy, y, 0.042, 0.121 + 0.013 * j, 0.133 + 0.013 * j);
          band(gold, y - 0.021, 0.009, 0.134 + 0.013 * j, 0.135 + 0.013 * j);
        }
      }

      band(gold, -0.067, 0.009, 0.114, 0.114);
      band(navy, -0.27, 0.062, 0.089, 0.087);
      band(gold, -0.235, 0.012, 0.091, 0.091);
      band(gold, 0.024, 0.014, 0.107, 0.111);
      add(new T.OctahedronGeometry(1).scale(0.032, 0.052, 0.019), gold, 0, 0.009, -0.107);
    });

    if (oracle) {
      arm.scale.set(0.83, 1, 0.83);
    } else if (hero === 0) {
      arm.scale.set(0.88, 1, 0.88);
    }

    const fore = section(`gauntlet${d}`, arm, 0, -0.306, 0, ({ band, oval, add, curve }) => {
      for (const j of [-1, 1]) {
        curve(
          bronze,
          0.006,
          [0, -0.181, 0.07],
          [0.044 * j, -0.109, 0.061],
          [0.068 * j, -0.017, 0.053],
        );
        curve(
          gold,
          0.005,
          [0, -0.176, -0.07],
          [0.044 * j, -0.109, -0.061],
          [0.068 * j, -0.017, -0.053],
        );
      }

      add(new T.OctahedronGeometry(1).scale(0.023, 0.091, 0.019), gold, 0, -0.074, -0.071);
      add(new T.OctahedronGeometry(1).scale(0.014, 0.048, 0.021), gemHue, 0, -0.074, -0.078);

      if (oracle) {
        add(
          tailored(
            [
              [0.017, 0.086, 0.092],
              [-0.115, 0.097, 0.101],
              [-0.22, 0.138, 0.13],
              [-0.28, 0.176, 0.162],
            ],
            "bell",
            d,
          ),
          navy,
        );

        band(black, -0.197, 0.04, 0.057, 0.099);
      }

      oval(navy, 0, 0, 0, 0.075, 0.072, 0.073);
      band(white, -0.097, 0.188, 0.081, 0.063);
      band(gold, -0.182, 0.026, 0.079, 0.078);
      band(black, -0.25, 0.129, 0.063, 0.049);
      band(gold, -0.282, 0.015, 0.057, 0.059);
      add(
        contour(
          [
            [-0.29, 0.046, 0.046],
            [-0.328, 0.052, 0.035],
            [-0.377, 0.052, 0.028],
            [-0.394, 0.044, 0.024],
          ],
          0.008,
        ),
        black,
      );
      curve(
        black,
        0.016,
        [-0.031 * d, -0.328, 0.014],
        [-0.061 * d, -0.358, 0.033],
        [-0.058 * d, -0.392, 0.053],
      );

      for (let j = -1.5; j <= 1.5; j += 1) {
        const tip = -0.476 + 0.016 * Math.abs(j);
        curve(
          black,
          0.0115,
          [j * 0.025, -0.377, 0.004],
          [j * 0.025, -0.408, 0.009],
          [j * 0.023, tip + 0.021, 0.024],
          [j * 0.022, tip, 0.049],
        );
        oval(bronze, j * 0.025, -0.38, -0.024, 0.008, 0.014, 0.006);
      }
    });

    const tail = section(`tail${d}`, hip, d * 0.14, 0.086, -0.04, ({ add, oval }) => {
      oval(gold, d * 0.016, -0.044, -0.058, 0.025, 0.028, 0.018);

      if (oracle) {
        add(skirt(d, 0.045, 0.72).scale(1.12, 1.33, 1.09), glacier);
        add(skirt(d, 0.045, 0.72).scale(1.13, 1.25, 1.1), 0x3d_5b_98);
      }

      add(skirt(d, 0, 0.028), gold);
      add(skirt(d, 0.028, 0.084), navy);
      add(skirt(d, 0.084, 0.098), bronze);
      add(skirt(d, 0.098, 0.44), white);
      add(skirt(d, 0.44, 0.47), gold);
      add(skirt(d, 0.47, 1), navy);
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

    if (hero === 0) {
      tail.scale.set(0.89, d === 1 ? 0.74 : 1.05, 0.95);
    }

    if (knight) {
      tail.scale.set(1.09, 0.69, 1.08);
      fore.scale.set(1.24, 1, 1.24);
    }

    if (oracle) {
      tail.scale.set(1.34, 1.22, 1.21);
    }

    const cuff = new T.Mesh(
      new T.CylinderGeometry(0.091, 0.091, 0.017, 18, 1, true),
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.3,
      }),
    );

    arm.add(cuff);
    cuff.position.y = -0.262;
    const orb = glow(color, 0.5, fore);
    orb.position.set(0, -0.39, 0.05);

    return { d, plant, arm, fore, tail, orb };
  });

  const wrap = tailored(
    [
      [0.046, 0.103, 0.098],
      [0.039, 0.128, 0.126],
      [0.028, 0.154, 0.149],
      [0.012, 0.158, 0.152],
      [-0.004, 0.158, 0.152],
      [-0.013, 0.155, 0.151],
      [-0.033, 0.155, 0.151],
      [-0.046, 0.132, 0.129],
      [-0.048, 0.093, 0.091],
    ],
    "wrap",
    oracle ? -1 : 1,
  );

  const scarf = new T.Mesh(
    wrap,
    new T.MeshStandardMaterial({
      color: scarfHue,
      vertexColors: true,
      roughness: 0.96,
      emissive: scarfHue,
      emissiveIntensity: 0.045,
    }),
  );

  body.add(scarf);
  scarf.position.y = 0.578;
  scarf.rotation.z = knight ? -0.153 : 0.112;
  let action = "";
  let life = 0;
  let duration = 0;
  const motion = movement(hero);
  const armLift = knight ? 0.44 : 0.31;
  const incline = oracle ? 0.135 : 0.266;
  const sweepAngle = oracle ? 1.39 : 1.03;
  const heightAngle = knight ? 2.31 : 2.73;

  return {
    root,
    helmet,
    play: (k: string, time: number) => {
      action = k;
      life = time;
      duration = time;
    },
    draw(a: Fighter, dt: number, t: number) {
      gaze?.(t);
      root.position.set(a.x, 0, a.z);
      root.rotation.y = Math.atan2(a.fx, a.fz);
      life = Math.max(0, life - dt);

      const strength =
        life > 0
          ? T.MathUtils.smoothstep(duration - life, 0, 0.085) *
            T.MathUtils.smoothstep(life, 0, duration * 0.65)
          : 0;

      const cast = ["flare", "storm", "nova"].includes(action) ? strength : 0;

      const {
        speed,
        recovery,
        lean,
        stride,
        wind,
        swing,
        phase,
        cycle,
        height,
        breath,
        weight,
        dash,
        duty,
        distance,
      } = motion(a, dt, t, cast);

      const recoil = action === "hit" ? strength : 0;
      const twist = cast * (action === "flare" ? 0.72 : 0.29);
      hip.position.y = height - 0.057 * recoil;
      hip.rotation.set(0, 0, 0);
      body.rotation.set(
        0.063 + incline * stride + 0.37 * dash - 0.39 * recoil + 0.019 * breath,
        -0.22 * cos(phase) * speed + twist - 0.28 * weight,
        -0.2 * lean + 0.09 * cast,
      );
      head.rotation.set(
        -0.09 * stride + 0.035 * breath,
        -body.rotation.y * 0.82 - hip.rotation.y * 0.74,
        -0.12 * lean + 0.027 * sin(t * 1.7),
      );

      sway(head, 0.33 * swing + 0.1 * sin(phase) * speed, 0.29 * wind + 0.12 * breath);
      const trail = 0.14 * sin(5 * t + 0.8) + 0.7 * swing + 0.19 * speed * sin(phase - 1);

      if (braid) {
        sway(braid, trail, wind * 0.66 + 0.18 * breath);
        braid.rotation.set(
          0.17 + Math.max(-0.115, wind * 0.47) + 0.05 * sin(5 * t),
          -head.rotation.y,
          swing,
        );
      }

      if (streamer) {
        sway(streamer, trail, wind + 0.25 * sin(5 * t));
        streamer.rotation.set(
          Math.max(-0.26, wind * 0.65) + 0.1 * sin(5 * t),
          -swing,
          0.12 * sin(5 * t) + 0.38 * cast,
        );
      }

      for (const { d, plant, arm, fore, tail, orb } of limbs) {
        plant(hip.position.y, cycle, duty, distance, stride, lean, speed, cast, dash, recovery);
        const swingLeg = -d * sin(phase);
        const reach = d < 0 || action !== "flare" ? cast : 0;
        const spread = action === "nova" ? sweepAngle : 0.07;
        const raise = action === "storm" ? heightAngle : 1.58;
        arm.rotation.set(
          -0.06 + 0.82 * swingLeg * stride - reach * raise + 0.58 * dash + 0.09 * d * weight,
          d * 0.13,
          d * (armLift + 0.035 * breath + reach * spread + 0.19 * recoil + 0.17 * speed),
        );
        fore.rotation.x =
          -0.48 -
          (0.86 + 0.43 * d * sin(phase - 0.4)) * speed +
          0.38 * reach +
          d * 0.23 * weight +
          0.09 * breath;
        sway(tail, trail * 0.65, 0.36 * wind + 0.2 * sin(6 * t + d));
        tail.rotation.set(
          0.05 + Math.max(-0.18, wind * 0.51) + 0.07 * sin(t * 5 + d) + 0.11 * swingLeg * speed,
          d * 0.045 - swing * 0.27,
          d * (0.08 + 0.12 * wind + 0.031 * sin(t * 4 + d)) + 0.24 * swing,
        );
        orb.scale.setScalar(0.3 + 0.13 * sin(t * 4) + reach * 0.94);
      }
    },
  };
};
