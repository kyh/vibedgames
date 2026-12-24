import * as THREE from "three";

import { TAU } from "../core/math.ts";
import { Art } from "./art.ts";
import type { P3 } from "./art.ts";
import { ink } from "./materials.ts";

export const C = {
  blood: 0xe5_26_16,
  bone: 0xff_e8_b3,
  brass: 0xe9_95_26,
  coral: 0xf3_41_1c,
  glass: 0x19_35_5a,
  graphite: 0x2c_26_36,
  ice: 0x97_ff_f8,
  ink: 0x20_1a_25,
  iron: 0x39_32_3c,
  ivory: 0xff_f3_d1,
  lemon: 0xff_be_19,
  panel: 0x90_81_82,
  rust: 0x9f_41_29,
  sea: 0x10_c6_bf,
  snow: 0xff_eb_bf,
  steel: 0x47_40_4b,
} as const;

const v3 = (p: P3) =>
  p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2]);

export const spike = (b: Art, from: P3, to: P3, r: number, tip: number = C.bone) => {
  const a = v3(from);
  const end = v3(to);
  const joint = a.clone().lerp(end, 0.22);
  b.rod(a, joint, r * 1.09, C.iron, 0, 7, r);
  b.rod(joint, end, r * 0.84, tip, 0, 6, 0.009);
};

export const checks = (
  b: Art,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  cols: number,
  rows: number,
  plane: "front" | "side" | "top" = "front",
) => {
  const cw = w / cols;
  const ch = h / rows;

  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const u = (i + 0.5) * cw - w * 0.5;
      const v = (j + 0.5) * ch - h * 0.5;
      const c = (i + j) % 2 ? C.ink : C.bone;

      if (plane === "front") {
        b.box([x + u, y + v, z], [cw, ch, 0.021], c, 1);
      } else if (plane === "side") {
        b.box([x, y + v, z + u], [0.021, ch, cw], c, 1);
      } else {
        b.box([x + u, y, z + v], [cw, 0.021, ch], c, 1);
      }
    }
  }
};

export const rivet = (b: Art, x: number, y: number, z: number, r = 0.05) => {
  b.rod([x, y, z - r * 0.5], [x, y, z + r * 0.5], r, C.panel, 0, 6);
};

export const insignia = (b: Art, at: readonly [number, number, number], w: number, face = 1) => {
  const pt = (x: number, y: number, z: number) =>
    new THREE.Vector3(at[0] + w * x, at[1] + w * y, at[2] + z * face * w);

  const star = (r: number, z: number, c: number) => {
    const tip = (k: number, rr: number) => {
      const a = Math.PI / 2 + (k * Math.PI) / 5;

      return pt(rr * Math.cos(a), rr * Math.sin(a), z);
    };

    for (let k = 0; k < 10; k += 2) {
      b.face([tip(k, r), tip(k + 1, r * 0.42), tip(k - 1, r * 0.42)], c, 1);
      b.face([pt(0, 0, z), tip(k - 1, r * 0.42), tip(k + 1, r * 0.42)], c, 1);
    }
  };

  for (const s of [-1, 1]) {
    b.box(pt(s * 0.36, 0.02, 0), [w * 0.32, w * 0.07, w * 0.05], C.ivory, 1, [0, 0, s * 0.18]);
    b.box(pt(s * 0.33, -0.08, 0), [w * 0.24, w * 0.06, w * 0.05], C.ivory, 1, [0, 0, s * 0.3]);
  }

  star(0.3, 0.03, C.ink);
  star(0.24, 0.05, C.lemon);
};

export const propeller = (
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  reverse = false,
  count = 3,
) => {
  const blade = new Art();
  const dir = reverse ? 1 : -1;

  for (let j = 0; j < count; j += 1) {
    const a = (j * TAU) / count;

    const pt = (d: number, w = 0, h = 0) =>
      [d * Math.cos(a) - w * Math.sin(a), d * Math.sin(a) + w * Math.cos(a), h * dir] as const;

    blade.rod(pt(0.08), pt(0.95, 0.067), 0.056, C.ink, 0, 6, 0.035);
    blade.face(
      [
        pt(0.11, 0.027),
        pt(0.67, 0.108, 0.012),
        pt(0.98, 0.083),
        pt(0.98, -0.012),
        pt(0.53, -0.042),
        pt(0.18, -0.03),
      ],
      C.iron,
      1,
    );
    blade.face(
      [
        pt(0.83, 0.115, 0.029),
        pt(1.01, 0.084, 0.029),
        pt(0.98, -0.026, 0.029),
        pt(0.83, -0.036, 0.029),
      ],
      C.lemon,
      1,
    );
    blade.face(
      [
        pt(0.72, 0.113, 0.022),
        pt(0.77, 0.102, 0.022),
        pt(0.79, -0.033, 0.022),
        pt(0.71, -0.041, 0.022),
      ],
      C.bone,
      1,
    );
  }

  blade.rod([0, 0, 0], [0, 0, dir * 0.19], 0.153, C.iron, 0, 9, 0.091);
  blade.rod([0, 0, dir * 0.147], [0, 0, dir * 0.24], 0.102, C.brass, 0, 8, 0.01);
  const rotor = blade.make(parent, ink.fine);
  rotor.position.set(x, y, z);
  rotor.scale.setScalar(r);

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.998, 64),
    new THREE.ShaderMaterial({
      depthWrite: false,
      fragmentShader: `
        varying vec2 at;
        varying float depth;
        uniform float blades;
        void main() {
          float radius = length(at);
          float t = fract(-atan(at.y, at.x) * blades * .15915494);
          float v = (1. - smoothstep(0., .62, t)) * smoothstep(.095, .35, radius);
          float edge = smoothstep(.876, .966, radius) * v;
          float band = smoothstep(.725, .735, radius) * (1. - smoothstep(.781, .786, radius));
          vec3 tone = mix(vec3(.28, .247, .277), vec3(1., .85, .53), band + .874 * edge);
          float alpha = .062 + v * .34 + .25 * edge;
          if (radius > .967 && t < .314) { tone = vec3(1., .953, .793); alpha = .9 * (1. - smoothstep(.104, .32, t)); }
          if (radius > .837 && radius < .847 && t < .163) { tone = vec3(1., .812, .41); alpha = .717; }
          gl_FragColor = vec4(tone, alpha * smoothstep(14., 34., depth));
        }`,
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: { blades: { value: count } },
      vertexShader: `
        varying vec2 at;
        varying float depth;
        void main() {
          at = position.xy;
          vec4 view = modelViewMatrix * vec4(position, 1.);
          depth = -view.z;
          gl_Position = projectionMatrix * view;
        }`,
    }),
  );

  disc.position.z = 0.035 * dir;
  rotor.add(disc);

  return rotor;
};

export const tail = (b: Art, x: number, y: number, z: number, s: number, c: number) => {
  const p = (u: number, w: number, v: number) => [x + u * s, y + w * s, z + v * s] as const;

  const side = (u: number) => [
    p(u, 0, -1.38),
    p(u, 1.55, -0.35),
    p(u, 1.75, 0.52),
    p(u, 0.04, 0.65),
  ];

  b.face(side(0.117), c);
  b.face(side(-0.117), c);

  for (let i = 1; i < 4; i += 1) {
    const a0 = side(0.117)[i - 1];
    const a1 = side(-0.117)[i - 1];
    const b1 = side(-0.117)[i];
    const b0 = side(0.117)[i];

    if (a0 && a1 && b0 && b1) {
      b.face([a0, a1, b1, b0], i === 1 ? C.ivory : C.ink);
    }
  }

  for (const u of [-1, 1]) {
    b.face(
      [
        p(u * 0.12, 1.18, -0.58),
        p(u * 0.12, 1.31, 0.54),
        p(u * 0.12, 1.54, 0.53),
        p(u * 0.12, 1.42, -0.4),
      ],
      C.bone,
      1,
    );
    b.rod(p(u * 0.12, 0.8, -0.02), p(u * 0.156, 0.8, -0.02), 0.355, C.ink, 1, 9);
    b.rod(p(u * 0.158, 0.8, -0.02), p(u * 0.164, 0.8, -0.02), 0.22, C.lemon, 1, 8);
  }
};
