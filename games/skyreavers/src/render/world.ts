/* oxlint-disable no-bitwise -- 32-cube value noise indexes a wrapped lattice */
import * as THREE from "three";

import { PI, TAU, mix, seeded, smooth } from "../core/math.ts";
import { Art, addGroup } from "./art.ts";
import { glow, ink, uniforms } from "./materials.ts";
import { C, checks, insignia } from "./parts.ts";
import { GUN_BASES } from "../sim/arena.ts";

interface Spinner {
  obj: THREE.Object3D;
  fn: (o: THREE.Object3D, t: number) => void;
}

const oceanMaterial = (hangar: boolean) =>
  new THREE.ShaderMaterial({
    fragmentShader: `
      varying vec3 wp;
      uniform float seconds;
      uniform float hangar;
      uniform vec4 wx;
      float hash(vec2 p) {
        vec3 h = fract(p.xyx * vec3(.1031, .103, .0973));
        h += dot(h, h.yxz + 33.33);
        return fract((h.x + h.y) * h.z);
      }
      float swell(vec2 p) {
        vec2 a = floor(p), d = fract(p);
        d = d * d * (3. - 2. * d);
        return mix(mix(hash(a), hash(a + vec2(1, 0)), d.x), mix(hash(a + vec2(0, 1)), hash(a + vec2(1, 1)), d.x), d.y);
      }
      vec2 cells(vec2 p, float t) {
        vec2 i = floor(p), f = fract(p);
        float a = 9., b = 9.;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            float k = hash(i + g);
            vec2 o = .5 + .38 * sin(t * (.6 + .5 * k) + 6.2831 * vec2(k, hash(i + g + 17.)));
            float e = length(g + o - f);
            if (e < a) { b = a; a = e; } else if (e < b) { b = e; }
          }
        }
        return vec2(a, b);
      }
      void main() {
        vec2 v = wp.xz * mix(1., 5., hangar);
        vec3 dir = normalize(wp - cameraPosition);
        float t = seconds;
        float d = length(wp - cameraPosition) * mix(1., 5., hangar);
        float h = swell(v * .0042 + vec2(.03 * t, .06 * t));
        float h2 = swell(v * .013 + vec2(-.05 * t, .02 * t));
        float body = .62 * h + .38 * h2;
        vec2 warp = vec2(swell(v * .021 + t * .12), swell(v * .021 - t * .1 + 7.)) - .5;
        vec2 e = cells(v * vec2(.05, .082) + vec2(.12 * t, -.2 * t) + .7 * warp, t);
        float edge = e.y - e.x;
        float aa = fwidth(edge) * 1.2 + .004;
        float near = (1. - smoothstep(320., 1400., d)) * (1. - smoothstep(.05, .14, aa));
        float lace = .085 + .05 * h2;
        float foam = (1. - smoothstep(lace - aa, lace + aa, edge)) * near * smoothstep(.12, .45, h2 + .25 * h);
        float crest = (1. - smoothstep(.2 - aa, .2 + aa, edge)) * near;
        float hz = smoothstep(380., 2400., d);
        vec2 sun = normalize(vec2(mix(-.49, .022, hangar), -1.));
        float lane = dot(normalize(dir.xz), sun);
        float glint = smoothstep(.955, 1., lane + .05 * (body - .5));
        float far = smoothstep(.8, .88, swell(v * vec2(.045, .07) + vec2(t * .3, -t * .2))) * smoothstep(500., 1400., d);
        float sparkle = glint * clamp(foam + .5 * crest + far + .35 * smoothstep(.68, .74, h2) * (1. - near), 0., 1.);
        vec3 c = mix(vec3(.03, .27, .46), vec3(.07, .5, .64), smoothstep(.2, .85, body));
        c = mix(c, vec3(.16, .62, .72), crest * .5);
        c = mix(c, vec3(.86, .97, .98), foam * .8);
        c = mix(c, vec3(.33, .43, .62), hz * .74);
        c = mix(c, vec3(1., .86, .55), sparkle * (.55 + .4 * hz));
        vec3 copper = mix(vec3(.09, .06, .19), vec3(.34, .2, .36), smoothstep(.15, .9, body));
        copper = mix(copper, vec3(.52, .3, .42), crest * .5);
        copper = mix(copper, vec3(1., .74, .56), foam * .75);
        copper = mix(copper, vec3(.56, .34, .46), smoothstep(150., 1900., d) * .45);
        copper = mix(copper, vec3(.46, .3, .42), hz * .4);
        float path = smoothstep(.93, 1., lane + .04 * (body - .5)) * (.35 + .65 * hz);
        copper = mix(copper, vec3(1., .66, .4), path * (.45 + .35 * crest + .2 * h2));
        copper = mix(copper, vec3(1., .8, .48), sparkle * (.4 + .3 * hz));
        c = mix(c, copper, wx.x);
        vec3 slate = mix(vec3(.07, .13, .16), vec3(.17, .25, .27), smoothstep(.2, .85, body));
        slate = mix(slate, vec3(.26, .34, .35), crest * .4);
        slate = mix(slate, vec3(.62, .68, .68), foam * .7);
        slate += vec3(.3, .34, .34) * hz * .6;
        c = mix(c, slate, wx.z * .85);
        vec3 edgeTint = mix(mix(vec3(.47, .56, .72), vec3(.52, .37, .52), wx.x), vec3(.3, .36, .37), wx.z);
        edgeTint = mix(edgeTint, vec3(.971, .616, .415), hangar);
        c = mix(c, edgeTint, smoothstep(mix(2500., 492., hangar), mix(3650., 1720., hangar), d));
        vec3 night = mix(vec3(.013, .045, .15), vec3(.015, .2, .36), smoothstep(.2, .85, body));
        night = mix(night, vec3(.05, .3, .45), crest * .4);
        night = mix(night, vec3(.3, .66, .82), foam * .6);
        night += vec3(.184, .627, .823) * sparkle * .7;
        night = mix(night, vec3(.189, .398, .548), hz * .78);
        night = mix(night, vec3(.2, .27, .28) * (.42 + .59 * body + hz * .32), wx.z * .76);
        c = mix(c, night, wx.y);
        c += wx.w * vec3(.27, .48, .737) * body * body;
        gl_FragColor = vec4(c, 1.);
      }`,
    uniforms: { hangar: { value: hangar ? 1 : 0 }, seconds: uniforms.clock, wx: uniforms.climate },
    vertexShader: `
      varying vec3 wp;
      void main() { vec4 v = modelMatrix * vec4(position, 1.); wp = v.xyz; gl_Position = projectionMatrix * viewMatrix * v; }`,
  });

export const ocean = (parent: THREE.Object3D, y: number, hangar: boolean) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7420, 7420, 1, 1), oceanMaterial(hangar));
  mesh.position.y = y;
  mesh.rotation.x = -PI * 0.5;
  parent.add(mesh);

  return mesh;
};

const fortressUnderside = (b: Art, armed: boolean) => {
  for (const [y, r, c] of [
    [-0.23, 1.07, C.ink],
    [-0.34, 1.16, C.brass],
    [-0.45, 1.17, C.iron],
    [-0.84, 1.04, C.steel],
    [-1.05, 0.92, C.graphite],
    [-1.16, 0.71, C.iron],
  ] as const) {
    b.rod([0, y, 0], [0, y + 0.082, 0], r, c, 0, 12, r * 0.99);
  }

  for (let i = 0; i < 12; i += 1) {
    const a = (TAU * i) / 12;
    const pt = (r: number, y: number) => [r * Math.sin(a), y, r * Math.cos(a)] as const;
    b.box(pt(1.1, -0.2), [0.42, 0.13, 0.087], i % 2 ? C.steel : C.graphite, 0, [0, a, 0]);
    b.orb(
      pt(1.16, -0.2),
      [0.07, 0.07, 0.04],
      i % 3 ? C.brass : 0xff_d2_6a,
      i % 3 ? 0 : 4,
      [0, a, 0],
      6,
    );
    b.box(pt(1.15, -0.41), [0.38, 0.18, 0.047], i % 2 ? C.steel : 0xa5_39_22, 0, [0, a, 0]);
    b.box(pt(1.05, -0.71), [0.2, 0.64, 0.15], i % 3 ? C.graphite : C.steel, 0, [-0.27, a, 0]);
    b.rod(pt(0.56, -1.37), pt(1.04, -0.76), 0.045, C.ink, 0, 5);

    if (i % 4 === 0) {
      b.rod(pt(0.7, -0.86), pt(0.7, -1.3), 0.025, C.ink, 0, 4);
      b.orb(pt(0.7, -1.42), [0.2, 0.17, 0.2], C.iron, 0, undefined, 8);
      b.rod(pt(0.7, -1.42), pt(0.7, -1.47), 0.21, C.brass, 0, 8);
    }
  }

  if (armed) {
    for (const side of [-1, 1]) {
      const x = side * 0.52;
      b.box([x, -0.91, 0.77], [0.33, 0.68, 0.033], C.blood, 1, [0.12, 0, 0]);
      checks(b, x, -1.14, 0.76, 0.33, 0.11, 6, 2);
      insignia(b, [x, -0.87, 0.83], 0.27);
    }
  }
};

const fortRock = (y: number) => {
  if (y >= -1.3) {
    return mix(0.62, 0.85, (y + 1.3) / 0.32);
  }

  return y >= -1.75 ? mix(0.45, 0.62, (y + 1.75) / 0.45) : mix(0.18, 0.45, (y + 2.15) / 0.4);
};

const strongholdHull = (b: Art, x: number, z: number) => {
  let prev: THREE.Vector3[] | null = null;

  for (const [yy, r, k] of [
    [-0.98, 0.85, 0xc1_55_43],
    [-0.84, 0.95, 0xfb_88_53],
    [-0.72, 0.81, 0xc0_5c_48],
    [-0.41, 1.115, 0xfa_92_5d],
    [-0.16, 0.91, 0xcb_62_4c],
    [0, 0.963, 0xfd_b0_65],
  ] as const) {
    const row = Array.from({ length: 11 }, (_, i) => {
      const a = (i * TAU) / 11;
      const rr = r * (1 + 0.076 * Math.sin(i * 39 + z));

      return new THREE.Vector3(
        rr * Math.cos(a),
        yy + 0.055 * Math.cos(a * 5 + x),
        rr * Math.sin(a),
      );
    });

    if (prev) {
      for (let i = 0; i < 11; i += 1) {
        const j = (i + 1) % 11;
        const p0 = prev[i];
        const p1 = prev[j];
        const r0 = row[i];
        const r1 = row[j];

        if (p0 && p1 && r0 && r1) {
          b.face([p0, p1, r1, r0], k, 0, new THREE.Vector3(0, yy - 0.05, 0));
        }
      }
    }

    if (!prev) {
      craggy(b, seeded(Math.round(Math.abs(x * 3 + z * 5)) + 7), row, -2.15, fortRock);
    }

    prev = row;
  }
};

const deckBlock = (b: Art, raw: number, px: number, py: number, pz: number, j: number) => {
  const out = 0.206;
  const side = Math.abs(Math.sin(raw)) > Math.abs(Math.cos(raw));
  const ox = side ? Math.sign(Math.sin(raw)) : 0;
  const oz = side ? 0 : Math.sign(Math.cos(raw));
  const a = Math.atan2(ox, oz);
  const sx = oz;
  const sz = -ox;

  for (const k of [-1, 1]) {
    const lit = (j + k + 2) % 3 === 0;
    b.box(
      [px + ox * out + sx * k * 0.1, py - 0.035, pz + oz * out + sz * k * 0.1],
      [0.08, 0.07, 0.02],
      lit ? C.lemon : 0x2a_1d_33,
      lit ? 4 : 1,
      [0, a, 0],
    );
  }

  const top = py + 0.155;

  if (j % 3 === 0) {
    b.rod(
      [px - sx * 0.08, top, pz - sz * 0.08],
      [px - sx * 0.08, top + 0.1, pz - sz * 0.08],
      0.035,
      C.steel,
      0,
      8,
    );
    b.rod(
      [px - sx * 0.08, top + 0.1, pz - sz * 0.08],
      [px - sx * 0.08, top + 0.12, pz - sz * 0.08],
      0.045,
      C.ink,
      0,
      8,
    );
  } else if (j % 3 === 1) {
    b.box([px, top + 0.012, pz], [0.16, 0.025, 0.12], C.steel, 0, [0, a, 0]);
    b.box([px, top + 0.03, pz], [0.12, 0.012, 0.02], C.brass, 0, [0, a, 0]);
  } else {
    for (const k of [-1, 1]) {
      b.box(
        [px + sx * k * 0.09, top + 0.03, pz + sz * k * 0.09],
        [0.09, 0.06, 0.09],
        k > 0 ? 0x8a_5a_3a : 0x6e_44_2c,
        0,
        [0, a + 0.3 * k, 0],
      );
    }
  }

  for (const k of [-1, 0, 1]) {
    b.rod(
      [px + ox * 0.2 + sx * k * 0.19, top, pz + oz * 0.2 + sz * k * 0.19],
      [px + ox * 0.2 + sx * k * 0.19, top + 0.07, pz + oz * 0.2 + sz * k * 0.19],
      0.008,
      C.iron,
      0,
      4,
    );
  }

  b.rod(
    [px + ox * 0.2 - sx * 0.19, top + 0.07, pz + oz * 0.2 - sz * 0.19],
    [px + ox * 0.2 + sx * 0.19, top + 0.07, pz + oz * 0.2 + sz * 0.19],
    0.008,
    C.brass,
    0,
    4,
  );
};

const deckFloor = (b: Art) => {
  for (let i = 0; i < 8; i += 1) {
    const a = (i * TAU) / 8 + 0.2;
    b.box([Math.sin(a) * 0.5, 0.183, Math.cos(a) * 0.5], [0.012, 0.006, 0.95], C.ink, 1, [0, a, 0]);
  }

  b.ring([0, 0.184, 0], 0.62, 0.008, C.brass, 0, [PI / 2, 0, 0], 32);
  b.ring([0, 0.184, 0], 0.3, 0.008, C.brass, 0, [PI / 2, 0, 0], 24);
};

export const stronghold = (
  parent: THREE.Object3D,
  spin: Spinner[],
  x: number,
  y: number,
  z: number,
  scale: number,
  armed: boolean,
) => {
  const node = addGroup(parent, x, y, z);
  const b = new Art();
  const c = armed ? 0xb4_41_2a : 0x8e_42_43;
  strongholdHull(b, x, z);
  fortressUnderside(b, armed);
  b.rod([0, -0.24, 0], [0, 0.12, 0], 1.1, C.iron, 0, 12);
  b.rod([0, -0.19, 0], [0, -0.09, 0], 1.14, C.brass, 0, 12);
  b.rod([0, 0.1, 0], [0, 0.18, 0], 1.02, C.steel, 0, 12);

  for (let j = 0; j < 10; j += 1) {
    const a = (j * TAU) / 10;
    const px = 0.795 * Math.sin(a);
    const pz = 0.795 * Math.cos(a);
    const py = 0.21 + (j % 3) * 0.053;
    b.box([px, py, pz], [0.4, 0.25, 0.41], j % 2 ? C.iron : c);
    b.box([px, py + 0.118, pz], [0.44, 0.067, 0.44], C.ink);
    b.box([px, py + 0.006, pz], [0.42, 0.065, 0.42], j % 2 ? C.brass : C.graphite);
    deckBlock(b, a, px, py, pz, j);
  }

  deckFloor(b);

  if (armed) {
    const legs = [
      [-0.16, -0.16],
      [0.16, -0.16],
      [0.16, 0.16],
      [-0.16, 0.16],
    ] as const;

    for (const [i, [lx, lz]] of legs.entries()) {
      const [nx, nz] = legs[(i + 1) % 4] ?? legs[0];
      b.rod(
        [0.55 + lx * 2, 0.22, -0.3 + lz * 2],
        [0.55 + lx * 0.5, 1.3, -0.3 + lz * 0.5],
        0.03,
        C.iron,
      );
      b.rod([0.55 + lx * 1.5, 0.5, -0.3 + lz * 1.5], [0.55 + nx, 0.85, -0.3 + nz], 0.018, C.iron);
    }

    b.box([0.55, 1.34, -0.3], [0.3, 0.06, 0.3], C.graphite);
    b.rod([0.55, 1.37, -0.3], [0.55, 1.52, -0.42], 0.13, C.steel, 0, 9);
    b.rod([0.55, 1.52, -0.42], [0.55, 1.54, -0.44], 0.11, 0xff_f0_b0, 4, 9);
    b.rod([-0.62, 0.22, -0.2], [-0.62, 0.95, -0.2], 0.07, C.iron, 0, 6);
    b.rod([-0.62, 0.95, -0.2], [-1.05, 1.1, 0.2], 0.05, C.blood, 0, 6);
    b.rod([-1.05, 1.1, 0.2], [-1.05, 0.7, 0.2], 0.012, C.ink, 0, 4);
    b.box([-1.05, 0.66, 0.2], [0.14, 0.1, 0.14], C.brass);
  } else {
    for (let j = -1; j <= 1; j += 1) {
      const sx = j * 0.225 - 0.276;
      const h = 0.905 + (j % 2) * 0.19;
      b.rod([sx, 0.133, -0.3], [sx, h, -0.3], 0.112, C.ink, 0, 8, 0.079);

      for (let l = 0; l < 3; l += 1) {
        b.rod([sx, h - 0.18 * l, -0.3], [sx, h - 0.18 * l - 0.08, -0.3], 0.094, l ? c : C.brass);
      }

      for (let k = 0; k < 4; k += 1) {
        b.orb(
          [sx + k * k * 0.033, h + 0.066 + k * 0.132, -0.307],
          [0.064 + k * 0.048, 0.082 + k * 0.035, 0.081 + k * 0.038],
          k > 2 ? 0x79_56_63 : C.steel,
          0,
          undefined,
          6,
        );
      }
    }
  }

  for (const s of [-1, 1]) {
    b.rod([s * 0.96, -0.16, 0], [s * 1.54, -0.34, 0], 0.103, C.iron);
    b.rod([s * 1.54, -0.58, 0], [s * 1.54, -0.18, 0], 0.158, c);
    b.ring([s * 1.54, -0.12, 0], 0.46, 0.043, C.steel, 0, [PI / 2, 0, 0], 16);
    const fan = new Art();

    for (let j = 0; j < 3; j += 1) {
      fan.box([0, 0, 0], [0.88, 0.024, 0.068], C.bone, 0, [0, (j * PI) / 3, 0]);
    }

    const rotor = fan.make(node, null);
    rotor.position.set(s * 1.54, -0.116, 0);
    spin.push({
      fn: (o, t) => {
        o.rotation.y = t * s * 7;
      },
      obj: rotor,
    });
  }

  if (armed) {
    const coil = new Art();

    for (const [dx, dz, len, w] of [
      [0, 0, 0.42, 0.13],
      [0.12, 0.05, 0.28, 0.08],
      [-0.1, 0.08, 0.24, 0.07],
      [0.02, -0.12, 0.3, 0.08],
      [-0.08, -0.07, 0.2, 0.06],
    ] as const) {
      coil.rod([dx, -2.08, dz], [dx * 2.2, -2.08 - len, dz * 2.2], w, 0xff_9a_2a, 4, 5, 0.01);
    }

    const fire = coil.make(node, null);
    glow(node, 0xff_62_18, 1.3, 0.7).position.y = -2.25;
    spin.push({
      fn: (o, t) => {
        o.scale.y = 1 + 0.04 * Math.sin(t * 23.4);
      },
      obj: fire,
    });
  }

  b.make(node, ink.line);
  node.scale.setScalar(scale);

  return node;
};

const TERRACES = [
  [-3.34, 0.17, 0x7e_55_73],
  [-2.38, 0.56, 0xae_67_70],
  [-1.7, 0.81, 0xd7_7e_6c],
  [-1.48, 0.89, 0x94_48_62],
  [-1.43, 0.95, 0xff_ad_76],
  [-1.35, 0.99, C.iron],
  [-1.29, 0.98, 0xff_af_42],
  [-1.27, 0.77, 0xa2_51_55],
  [-0.93, 0.71, 0xe7_80_58],
  [-0.86, 0.82, 0xff_ab_71],
  [-0.82, 0.8, 0x67_2d_31],
  [-0.75, 0.82, 0xff_b3_45],
  [-0.74, 0.56, 0xb8_54_51],
  [-0.32, 0.53, 0xf3_92_61],
  [-0.23, 0.6, 0xc7_57_4b],
  [-0.16, 0.6, 0xff_c2_8a],
  [-0.115, 0.65, C.iron],
  [-0.048, 0.64, 0xdf_64_32],
  [0, 0.61, 0xf7_9e_45],
] as const;

const spireDressing = (b: Art, rand: () => number) => {
  for (const [ring, yy, rr] of [
    [0, -0.55, 0.62],
    [1, -1.12, 0.86],
  ] as const) {
    for (let i = 0; i < 9; i += 1) {
      const a = ((i + ring * 0.5) * TAU) / 9;
      const lit = (i + ring) % 3 === 0;
      b.box(
        [Math.sin(a) * rr, yy, Math.cos(a) * rr],
        [0.09, 0.12, 0.03],
        lit ? C.lemon : C.ink,
        lit ? 4 : 1,
        [0, a, 0],
      );
    }
  }

  const hang = rand() * TAU;

  for (const k of [0, 1]) {
    const a = hang + k * 0.5;
    const bx = Math.sin(a) * 0.64;
    const bz = Math.cos(a) * 0.64;
    b.box([bx, -0.3, bz], [0.2, 0.5, 0.02], k ? C.blood : 0x1f_2e_4a, 0, [0, a, 0]);
    checks(b, bx, -0.52, bz + 0.01, 0.2, 0.06, 4, 1);
  }

  b.rod([0.3, 0, 0.25], [0.3, 0.75, 0.25], 0.022, C.iron, 0, 5);
  b.face(
    [
      [0.3, 0.74, 0.25],
      [0.58, 0.69, 0.25],
      [0.3, 0.62, 0.25],
    ],
    rand() < 0.5 ? C.lemon : 0x2d_c4_c0,
    1,
  );
};

const spireFacade = (b: Art, rand: () => number) => {
  for (const [lo, hi, r, n] of [
    [-1.27, -0.76, 0.8, 12],
    [-0.73, -0.33, 0.55, 9],
  ] as const) {
    for (let i = 0; i < n; i += 1) {
      const a = ((i + 0.5) * TAU) / n;
      b.box(
        [Math.sin(a) * r, (lo + hi) / 2, Math.cos(a) * r],
        [0.045, hi - lo, 0.05],
        0x5a_2c_3a,
        0,
        [0, a, 0],
      );
    }
  }

  for (const [y, r, n, lit] of [
    [-0.96, 0.79, 12, 4],
    [-0.42, 0.56, 9, 3],
  ] as const) {
    for (let i = 0; i < n; i += 1) {
      const a = (i * TAU) / n;
      const on = i % lit === 1;
      b.box(
        [Math.sin(a) * r, y, Math.cos(a) * r],
        [0.085, 0.13, 0.03],
        on ? C.lemon : 0x2a_1d_33,
        on ? 4 : 1,
        [0, a, 0],
      );
      b.box(
        [Math.sin(a) * (r + 0.012), y + 0.085, Math.cos(a) * (r + 0.012)],
        [0.11, 0.03, 0.04],
        0xff_d0_8a,
        0,
        [0, a, 0],
      );
    }
  }

  b.ring([0, -0.745, 0], 0.835, 0.022, C.brass, 0, [PI / 2, 0, 0], 28);
  b.ring([0, -0.315, 0], 0.575, 0.018, C.brass, 0, [PI / 2, 0, 0], 24);

  for (let i = 0; i < 7; i += 1) {
    const a = rand() * TAU;
    const r = mix(0.2, 0.62, rand());
    const top = mix(-1.75, -1.45, rand());
    const len = mix(0.35, 0.9, rand());
    b.rod(
      [Math.sin(a) * r, top, Math.cos(a) * r],
      [Math.sin(a) * r * 0.8, top - len, Math.cos(a) * r * 0.8],
      mix(0.07, 0.13, rand()),
      i % 2 ? 0x7e_55_73 : 0x94_48_62,
      0,
      6,
      0.01,
    );
  }

  for (let i = 0; i < 4; i += 1) {
    const a = ((i + rand() * 0.5) * TAU) / 4;
    const r = 0.96;
    const drop = mix(0.25, 0.5, rand());
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    b.rod([x, -1.43, z], [x, -1.43 - drop, z], 0.006, C.iron, 0, 4);
    b.box([x, -1.47 - drop, z], [0.05, 0.07, 0.05], C.iron, 0, [0, a, 0]);
    b.orb([x, -1.47 - drop, z], [0.03, 0.04, 0.03], C.lemon, 4);
  }

  const hut = rand() * TAU;
  const hx = Math.sin(hut) * 0.3;
  const hz = Math.cos(hut) * 0.3;
  b.box([hx, 0.07, hz], [0.2, 0.14, 0.16], 0xff_d9_a8, 0, [0, hut, 0]);
  b.box([hx, 0.06, hz], [0.06, 0.07, 0.17], C.ink, 1, [0, hut, 0]);
  b.prism(
    [
      [hx - 0.13, 0.14, hz - 0.11],
      [hx + 0.13, 0.14, hz - 0.11],
      [hx + 0.13, 0.14, hz + 0.11],
      [hx - 0.13, 0.14, hz + 0.11],
    ],
    0.03,
    C.blood,
  );
  b.rod([hx, 0.14, hz], [hx, 0.26, hz], 0.09, C.blood, 0, 4, 0.01);
};

const coneRadius = (y: number) => {
  if (y < -2.38) {
    return mix(0.17, 0.56, (y + 3.34) / 0.96);
  }

  return y < -1.7 ? mix(0.56, 0.81, (y + 2.38) / 0.68) : mix(0.81, 0.95, (y + 1.7) / 0.27);
};

const ROCK = [0x5c_3b_57, 0x7e_55_73, 0x9a_63_72, 0xbc_7f_77] as const;

const ROCK_TOP = -1.43;
const STRATA = [0x5a_34_50, 0x9c_64_74, 0x48_2c_46, 0xb8_7c_7a, 0x6e_44_62, 0xcc_90_80] as const;

const rockChunks = (
  b: Art,
  rand: () => number,
  topY: number,
  bottom: number,
  radius: (y: number) => number,
) => {
  const span = topY - bottom;

  for (let i = 0; i < 12; i += 1) {
    const a = ((i + mix(-0.3, 0.3, rand())) * TAU) / 12;
    const y = topY - span * mix(0.06, 0.3, rand());
    const r = radius(y) * 0.96;
    const size = span * mix(0.07, 0.13, rand());
    b.box(
      [Math.sin(a) * r, y, Math.cos(a) * r],
      [size * mix(1.2, 1.8, rand()), size * mix(0.8, 1.4, rand()), size],
      STRATA[(i * 5) % STRATA.length] ?? C.iron,
      0,
      [mix(-0.6, 0.6, rand()), a + mix(-0.5, 0.5, rand()), mix(-0.6, 0.6, rand())],
    );
  }

  for (let i = 0; i < 9; i += 1) {
    const y = mix(bottom + span * 0.05, bottom + span * 0.55, rand());
    const a = rand() * TAU;
    const r = radius(y) * 0.85;
    const size = mix(0.05, 0.11, rand()) * span;
    b.box(
      [Math.sin(a) * r, y - size * 0.4, Math.cos(a) * r],
      [size * 0.7, size * mix(1.4, 2.4, rand()), size * 0.6],
      STRATA[i % STRATA.length] ?? C.iron,
      0,
      [mix(-0.35, 0.35, rand()), a, mix(-0.35, 0.35, rand())],
    );
  }
};

const craggy = (
  b: Art,
  rand: () => number,
  top: THREE.Vector3[],
  bottom: number,
  radius: (y: number) => number,
) => {
  const rows = 8;
  const topY = top[0]?.y ?? 0;
  const twist = mix(-0.12, 0.12, rand());
  const span = topY - bottom;
  let prev: THREE.Vector3[] | null = null;

  for (let k = 0; k < rows; k += 1) {
    const t = k / (rows - 1);
    const y = mix(bottom, topY, t ** 0.8);
    const r = radius(y);
    const ledge = k % 2 === 1 && k < rows - 1 ? 1.08 : 1;

    const row =
      k === rows - 1
        ? top
        : top.map((v) => {
            const crag = r * ledge * mix(0.62, 1.32, rand());
            const a = Math.atan2(v.x, v.z) + twist * (1 - t) + mix(-0.1, 0.1, rand());

            return new THREE.Vector3(
              Math.sin(a) * crag,
              y + mix(-0.045, 0.045, rand()) * span * (1 - t),
              Math.cos(a) * crag,
            );
          });

    if (prev) {
      const band = STRATA[(k + (rand() < 0.3 ? 1 : 0)) % STRATA.length] ?? C.iron;

      for (let j = 0; j < row.length; j += 1) {
        const j2 = (j + 1) % row.length;
        const p0 = prev[j];
        const p1 = prev[j2];
        const r0 = row[j];
        const r1 = row[j2];

        if (p0 && p1 && r0 && r1) {
          const tone = j % 3 === 0 ? (STRATA[(k + 2) % STRATA.length] ?? band) : band;
          b.face([p0, p1, r1, r0], tone, 0, new THREE.Vector3(0, y - span * 0.06, 0));
        }
      }
    } else {
      b.face(row, STRATA[0], 0, new THREE.Vector3(0, y + 1, 0));
    }

    prev = row;
  }

  rockChunks(b, rand, topY, bottom, radius);
};

const spireUnderside = (b: Art, rand: () => number, edges: THREE.Vector3[]) => {
  const top = edges.map((v) => new THREE.Vector3(v.x * 0.95, ROCK_TOP, v.z * 0.95));
  craggy(b, rand, top, -3.34, coneRadius);

  return top;
};

const spireRock = (b: Art, rand: () => number) => {
  for (const [y, n] of [
    [-1.98, 11],
    [-2.42, 9],
    [-2.86, 6],
  ] as const) {
    const r = coneRadius(y);

    for (let i = 0; i < n; i += 1) {
      const a = ((i + rand() * 0.6) * TAU) / n;
      const w = mix(0.16, 0.3, rand()) * (r + 0.2);
      b.box(
        [Math.sin(a) * r * 0.97, y, Math.cos(a) * r * 0.97],
        [w, mix(0.05, 0.09, rand()), mix(0.1, 0.16, rand())],
        ROCK[i % 2 ? 0 : 3],
        0,
        [rand() * 0.3, a, rand() * 0.3],
      );
    }
  }

  for (let i = 0; i < 26; i += 1) {
    const y = mix(-3.15, -1.78, rand() ** 0.8);
    const r = coneRadius(y);
    const a = rand() * TAU;
    const size = mix(0.07, 0.16, rand()) * (0.6 + r);
    b.box(
      [Math.sin(a) * r * 0.92, y, Math.cos(a) * r * 0.92],
      [size * mix(1, 1.6, rand()), size * mix(0.9, 1.5, rand()), size * mix(0.8, 1.2, rand())],
      STRATA[Math.floor(rand() * STRATA.length)] ?? C.iron,
      0,
      [mix(-0.5, 0.5, rand()), a + PI / 4, mix(0.3, 0.9, rand())],
    );
  }

  for (let i = 0; i < 9; i += 1) {
    const a = rand() * TAU;
    const y = mix(-1.95, -1.72, rand());
    const r = coneRadius(y) * 0.92;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const len = mix(0.25, 0.7, rand());
    b.rod([x, y, z], [x * 0.96, y - len, z * 0.96], 0.012, 0x2f_6b_4a, 0, 4, 0.004);
    b.orb([x * 0.96, y - len, z * 0.96], [0.03, 0.03, 0.03], 0x4f_a0_5e, 0, undefined, 5);
  }

  for (let i = 0; i < 6; i += 1) {
    const a = ((i + rand() * 0.5) * TAU) / 6;
    const r = mix(0.05, 0.16, rand());
    const top = mix(-3.3, -3.05, rand());

    const tip = [
      Math.sin(a) * r * 1.6,
      top - mix(0.25, 0.45, rand()),
      Math.cos(a) * r * 1.6,
    ] as const;

    b.rod([Math.sin(a) * r, top, Math.cos(a) * r], tip, 0.035, 0x6f_f0_dc, 4, 5, 0.006);
  }

  b.orb([0, -3.36, 0], [0.12, 0.1, 0.12], 0x9b_ff_ea, 4, undefined, 6);
};

const spireCrown = (b: Art, pick: number) => {
  if (pick < 0.3) {
    b.rod([0.05, 0, 0.04], [0.05, 0.78, 0.04], 0.21, 0x94_48_62, 0, 10, 0.15);
    b.rod([0.05, 0.78, 0.04], [0.05, 0.84, 0.04], 0.19, C.iron, 0, 10);
    b.rod([0.05, 0.84, 0.04], [0.05, 1.18, 0.04], 0.18, C.blood, 0, 10, 0.01);
    b.orb([0.05, 0.62, 0.04], [0.07, 0.07, 0.07], C.lemon, 4);
  } else if (pick < 0.55) {
    b.orb([0, 0.03, 0], [0.42, 0.36, 0.42], 0xe7_80_58, 0, undefined, 14);
    b.rod([0, 0.36, 0], [0, 0.62, 0], 0.025, C.iron, 0, 6);
    b.orb([0, 0.64, 0], [0.045, 0.045, 0.045], C.lemon, 4);
  } else if (pick < 0.8) {
    for (const [dx, h] of [
      [-0.22, 0.52],
      [0.2, 0.34],
    ] as const) {
      b.rod([dx, 0, 0.12], [dx, h, 0.12], 0.1, C.rust, 0, 8, 0.085);
      b.rod([dx, h, 0.12], [dx, h + 0.04, 0.12], 0.12, C.ink, 0, 8);
    }
  }
};

export const spire = (
  parent: THREE.Object3D,
  rand: () => number,
  x: number,
  y: number,
  z: number,
  s: number,
) => {
  const b = new Art();
  const count = 10;

  const edges = Array.from({ length: count }, (_, i) => {
    const a = ((i + mix(-0.22, 0.22, rand())) * TAU) / count;

    return new THREE.Vector3(
      Math.sin(a) * mix(0.88, 1.12, rand()),
      0,
      Math.cos(a) * mix(0.92, 1.08, rand()),
    );
  });

  let prev = spireUnderside(b, rand, edges);
  let prevColor = 0xff_ad_76;

  for (const [h, r, c] of TERRACES) {
    if (h < ROCK_TOP + 0.01) {
      continue;
    }

    const row = edges.map((v) => new THREE.Vector3(v.x * r, h, v.z * r));

    for (let j = 0; j < count; j += 1) {
      const j2 = (j + 1) % count;
      const p0 = prev[j];
      const p1 = prev[j2];
      const r0 = row[j];
      const r1 = row[j2];

      if (p0 && p1 && r0 && r1) {
        b.face([p0, p1, r1, r0], prevColor, 0, new THREE.Vector3(0, h - 0.035, 0));
      }
    }

    prev = row;
    prevColor = c;
  }

  b.face(prev, 0xe1_81_3d, 1);

  for (let i = 0; i < 13; i += 1) {
    const phase = (TAU * i) / 13;
    const dist = i % 2 ? 0.487 : 0.331;
    const px = dist * Math.cos(phase);
    const pz = dist * Math.sin(phase);
    const h = 0.08 + 0.044 * (i % 4);
    b.box([px, h * 0.5 - 0.03, pz], [0.15, h, 0.14], i % 2 ? C.iron : C.rust);
    b.box([px, h - 0.017, pz], [0.166, 0.036, 0.151], C.steel);
    b.box([px, h - 0.07, pz + 0.073], [0.102, 0.026, 0.021], i % 3 ? C.lemon : C.blood, 4);
  }

  spireDressing(b, rand);
  spireFacade(b, rand);
  spireRock(b, rand);

  for (const j of [-1, 0, 1]) {
    const h = j === 0 ? 0.427 : 0.289;
    const at = (yy: number) => [j * 0.233 - 0.062, yy, -0.19] as const;
    b.rod(at(0.01), at(h), 0.077, C.iron, 0, 9, 0.048);

    for (let k = 0; k < 3; k += 1) {
      b.rod(
        at(h - 0.079 * k),
        at(h - 0.079 * k - 0.033),
        0.058 + 0.005 * k,
        k % 2 ? C.brass : C.blood,
        0,
        9,
      );
    }
  }

  const vary = seeded(Math.round(Math.abs(x * 7 + z * 13)) + 1);
  spireCrown(b, vary());

  const obj = b.make(parent, ink.line);
  const tall = mix(0.78, 1.42, vary());
  const wide = mix(0.86, 1.14, vary());
  obj.scale.set(s * wide, s * tall, s * wide);
  obj.rotation.y = vary() * TAU;
  obj.position.set(x, y, z);

  return obj;
};

const polar = (phi: number, t: number, zz = 0.02) =>
  [t * Math.cos(phi), t * Math.sin(phi), zz] as const;

export const waterWheel = (
  parent: THREE.Object3D,
  spin: Spinner[],
  x: number,
  y: number,
  z: number,
  r: number,
  rotation: number,
) => {
  const axis = addGroup(parent, x, y, z);
  axis.rotation.y = rotation;
  const b = new Art();
  const blade = new Art();

  for (const s of [-1, 1]) {
    b.rod([s * 0.74, -1.53, -0.19], [s * 0.14, 0, -0.2], 0.085, C.iron, 0, 6);
    b.rod([s * 0.084, 0, -0.2], [s * 0.75, -1.34, -0.2], 0.048, C.brass, 0, 5);
  }

  b.ring([0, 0, 0], 0.8, 0.076, C.iron, 0, undefined, 24);
  b.ring([0, 0, 0], 0.69, 0.032, C.brass, 0, undefined, 24);
  b.rod([0, 0, -0.26], [0, 0, 0.17], 0.33, C.blood, 0, 12);
  b.rod([0, 0, 0.167], [0, 0, 0.192], 0.28, C.ink, 1, 12);
  insignia(b, [0, 0, 0.233], 0.48);

  for (let i = 0; i < 18; i += 1) {
    const a = (TAU * i) / 18;
    blade.face(
      [polar(a, 0.805), polar(a + 0.203, 1.095), polar(a + 0.35, 0.811)],
      i % 2 ? C.bone : C.panel,
      0,
    );

    if (i % 3 === 0) {
      blade.face(
        [
          polar(a, 0.173),
          polar(a + 0.349, 0.179),
          polar(a + 0.846, 0.789),
          polar(a + 0.233, 0.792),
        ],
        i % 2 ? C.blood : C.lemon,
        1,
      );
      blade.rod(polar(a, 0.12, 0.035), polar(a + 0.38, 0.79, 0.035), 0.034, C.iron);
    }
  }

  b.make(axis, ink.fine);
  const rotor = blade.make(axis, ink.fine);
  axis.scale.setScalar(r);
  spin.push({
    fn: (o, t) => {
      o.rotation.z = t * 0.63;
    },
    obj: rotor,
  });
};

const cloudVolume = () => {
  const w = 72;
  const h = 38;
  const d = 48;
  const n = w * h * d;
  const R = seeded(62_345);
  const src = new Float32Array(n);
  const out = new Uint8Array(n * 2);
  const noise = Float32Array.from({ length: 32_768 }, () => R() - 0.5);

  const value = (x: number, y: number, z: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const a = x - ix;
    const bb = y - iy;
    const c = z - iz;

    const slice = (k: number) => {
      const i = (k & 31) << 10;
      const m = i + ((iy & 31) << 5);
      const p = i + (((iy + 1) & 31) << 5);
      const l = ix & 31;
      const r = (ix + 1) & 31;

      return mix(
        mix(noise[m + l] ?? 0, noise[m + r] ?? 0, a),
        mix(noise[p + l] ?? 0, noise[p + r] ?? 0, a),
        bb,
      );
    };

    return mix(slice(iz), slice(iz + 1), c);
  };

  const mass = (x: number, y: number, z: number, r: number, tall = 1) => {
    const u = 1.29 * r;
    const v = r * tall;

    for (let k = Math.max(0, Math.floor(z - r)); k < Math.min(d, z + r); k += 1) {
      for (let j = Math.max(0, Math.floor(y - v)); j < Math.min(h, y + v); j += 1) {
        const q = 1 - ((k - z) / r) ** 2 - ((j - y) / v) ** 2;

        if (q <= 0) {
          continue;
        }

        const base = w * (j + h * k);

        for (let i = Math.max(0, Math.floor(x - u)); i < Math.min(w, x + u); i += 1) {
          src[base + i] = Math.max(src[base + i] ?? 0, q - ((i - x) / u) ** 2);
        }
      }
    }
  };

  for (const [x, y, z, r] of [
    [37, 13, 23, 14],
    [21, 12, 21, 10],
    [26, 19, 25, 9],
    [46, 17, 21, 10],
    [36, 23, 21, 10],
    [52, 11, 27, 9],
    [13, 10, 23, 6.5],
    [61, 10, 26, 5],
  ] as const) {
    mass(x, y, z, r, 0.85);

    for (let j = 0; j < 24; j += 1) {
      const a = j * 2.39;
      const dy = R() - 0.36;
      const sz = r * (0.233 + R() * 0.36);
      const q = (1 - dy * dy) ** 0.5;
      mass(x + 1.138 * q * r * Math.cos(a), y + r * dy, z + 0.956 * r * q * Math.sin(a), sz);
    }
  }

  for (let i = 0; i < n; i += 1) {
    const s = src[i] ?? 0;

    if (!s) {
      continue;
    }

    const x = i % w;
    const y = Math.floor(i / w) % h;
    const z = Math.floor(i / (w * h));

    const warp =
      0.44 * value(x * 0.29, y * 0.29, z * 0.29) +
      0.26 * value(x * 0.6, y * 0.6, z * 0.6) +
      0.14 * (noise[i & 32_767] ?? 0);

    src[i] =
      smooth(0, 0.64, s + warp - 0.039) *
      smooth(0, 4, Math.min(x, w - 1 - x, y, h - 1 - y, z, d - 1 - z));
  }

  for (let i = 0; i < n; i += 1) {
    const x = i % w;
    const y = Math.floor(i / w) % h;
    const z = Math.floor(i / (w * h));
    let shadow = 0;

    for (let k = 1; k < 18; k += 1) {
      const xx = x - (k >> 1);
      const yy = y + k;
      const zz = z - Math.floor(0.33 * k);

      if (xx < 0 || yy >= h || zz < 0) {
        break;
      }

      shadow += src[xx + w * (yy + h * zz)] ?? 0;
    }

    out[i * 2] = (src[i] ?? 0) * 255;
    out[i * 2 + 1] = 255 * (0.68 * Math.exp(-0.2 * shadow) + 0.32 * smooth(6, 28, y));
  }

  const tex = new THREE.Data3DTexture(out, w, h, d);
  tex.format = THREE.RGFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;

  return tex;
};

const BANKS = [
  [-368, 119, -36, 142, 44, 76],
  [346, 147, 45, 167, 57, 94],
  [163, 304, -498, 242, 81, 101],
  [78, 123, 574, 171, 48, 97],
  [-359, 75, 373, 113, 33, 79],
  [447, 54, -366, 187, 61, 98],
  [-413, -38, -337, 196, 62, 98],
  [293, -71, 206, 146, 32, 76],
  [-167, -51, 247, 94, 28, 72],
  [46, 166, 233, 89, 34, 69],
  [-615, 63, -49, 159, 76, 106],
  [590, 161, 411, 167, 61, 79],
  [-188, 294, 392, 251, 79, 144],
] as const;

const cloudBanks = (parent: THREE.Object3D) => {
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D field;
      uniform vec4 wx;
      uniform vec2 res;
      varying vec3 origin;
      varying vec3 edge;
      varying float dist;
      void main() {
        vec3 dir = edge - origin;
        vec3 inv = sign(dir) / max(abs(dir), vec3(.00001));
        vec3 nearPlane = min((-1. - origin) * inv, (1. - origin) * inv);
        float entry = clamp(max(nearPlane.x, max(nearPlane.y, nearPlane.z)), 0., 1.);
        float l = (1. - entry) * length(dir);
        if (l < .031) discard;
        float count = 12.;
        vec3 p = .5 + .5 * (origin + dir * entry);
        vec3 stepDir = dir * (1. - entry) * .5 / count;
        p += stepDir * .36;
        float energy = 0., massSum = 0.;
        for (int i = 0; i < 12; i++) {
          if (massSum > .98) break;
          vec2 s = texture(field, p).rg;
          float opacity = min(1., s.r * l * 4.55 / count) * (1. - massSum);
          energy += opacity * s.g;
          massSum += opacity;
          p += stepDir;
        }
        if (massSum < .015) discard;
        float value = clamp(energy / massSum, 0., 1.);
        vec3 shade = mix(vec3(.5, .52, .7), vec3(.34, .24, .42), wx.x);
        vec3 lit = mix(vec3(1., 1., .97), vec3(1., .8, .55), wx.x);
        vec3 mid = mix(vec3(.88, .88, .94), vec3(.88, .52, .47), wx.x);
        shade = mix(shade, vec3(.043, .078, .19), wx.y);
        mid = mix(mid, vec3(.204, .293, .491), wx.y);
        lit = mix(lit, vec3(.437, .714, .908), wx.y);
        shade = mix(shade, vec3(.18, .21, .23), wx.z);
        mid = mix(mid, vec3(.32, .36, .37), wx.z);
        lit = mix(lit, vec3(.5, .56, .56), wx.z);
        vec3 c = mix(shade, mid, smoothstep(.11, .614, value));
        c = mix(c, lit, smoothstep(.43, .927, value));
        c += .234 * wx.w * vec3(.69, .81, 1.);
        float off = length((gl_FragCoord.xy / res - .5) * vec2(res.x / res.y, 1.));
        float close = smoothstep(35., 196., dist * entry);
        float alpha = mix(.274, 1., close) * mix(mix(.44, 1., smoothstep(.063, .294, off)), 1., close);
        gl_FragColor = vec4(c, alpha * smoothstep(.1, .3, massSum));
      }`,
    side: THREE.BackSide,
    transparent: true,
    uniforms: { field: { value: cloudVolume() }, res: uniforms.screen, wx: uniforms.climate },
    vertexShader: `
      varying vec3 origin;
      varying vec3 edge;
      varying float dist;
      void main() {
        edge = position;
        origin = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        vec4 view = modelViewMatrix * vec4(position, 1.);
        dist = length(view.xyz);
        gl_Position = projectionMatrix * view;
      }`,
  });

  const box = new THREE.BoxGeometry(2, 2, 2);

  return BANKS.map(([x, y, z, a, b, h], i) => {
    const m = new THREE.Mesh(box, material);
    m.scale.set(a, b, h);
    m.position.set(x, y, z);
    m.rotation.y = Math.sin(i * 18) * 0.86;
    m.renderOrder = -7;
    parent.add(m);

    return { home: new THREE.Vector3(x, y, z), m };
  });
};

export interface World {
  group: THREE.Group;
  solids: THREE.Object3D[];
  update: (t: number) => void;
}

export const buildWorld = (parent: THREE.Object3D) => {
  const group = addGroup(parent);
  const spin: Spinner[] = [];
  const rand = seeded(613);
  const range = (lo: number, hi: number) => mix(lo, hi, rand());
  ocean(group, -307, false);
  const solids: THREE.Object3D[] = [];

  for (const [j, [x, y, z]] of GUN_BASES.entries()) {
    const fort = stronghold(group, spin, x, y - 35, z, 48, true);
    fort.rotation.y = (TAU * j) / 3;
    solids.push(fort);
  }

  for (let i = 0; i < 10; i += 1) {
    const a = ((i + 0.32) * TAU) / 10;
    const r = 733 + range(72, 294);
    const x = r * Math.cos(a);
    const z = r * Math.sin(a);
    const y = range(-146, 113);
    const s = range(54, 123);

    if (i % 3 === 1) {
      solids.push(stronghold(group, spin, x, y, z, s, false));
      waterWheel(group, spin, x, y + s * 0.55, z, s * 0.62, PI / 2 - a);
    } else {
      solids.push(spire(group, rand, x, y, z, s));
    }
  }

  for (let i = 0; i < 14; i += 1) {
    const a = ((i + range(-0.3, 0.3)) * TAU) / 14;
    const r = range(1350, 2000);
    const s = range(48, 105);
    const x = r * Math.cos(a);
    const z = r * Math.sin(a);

    if (i % 4 === 2) {
      stronghold(group, spin, x, range(-120, 40), z, s * 0.8, false);
    } else {
      spire(group, rand, x, range(-200, 60), z, s);
    }
  }

  for (let i = 0; i < 5; i += 1) {
    const a = ((i + 0.392) * TAU) / 5;
    const h = range(-211, -164);
    const r = i % 3 ? 622 : 457;
    const s = range(27, 53);
    const x = r * Math.cos(a);
    const z = r * Math.sin(a);
    solids.push(stronghold(group, spin, x, h, z, s, false));

    if (i % 2) {
      waterWheel(group, spin, x, h + 0.43 * s, z, s * 0.74, PI * 0.5 - a);
    }
  }

  const wisps = new Art();

  for (let j = 0; j < 178; j += 1) {
    const p = new THREE.Vector3(range(-1281, 1281), range(-180, 308), range(-1281, 1281));
    const d = range(4, 70);

    if (p.length() < 673 && p.y > -111) {
      continue;
    }

    wisps.face(
      [
        p,
        p.clone().add(new THREE.Vector3(d * 0.34, d * 0.033, 0)),
        p.clone().add(new THREE.Vector3(d, 0, 0)),
      ],
      C.ivory,
      1,
    );
  }

  wisps.make(group, null);
  const banks = cloudBanks(group);

  return {
    group,
    solids,
    update: (t: number) => {
      for (const s of spin) {
        s.fn(s.obj, t);
      }

      for (const [i, bank] of banks.entries()) {
        bank.m.position.set(
          bank.home.x + 41 * Math.sin(t * 0.047 + i),
          bank.home.y + 7 * Math.sin(t * 0.085 + i),
          bank.home.z + 23 * Math.cos(t * 0.052 + i),
        );
      }
    },
  } satisfies World;
};
