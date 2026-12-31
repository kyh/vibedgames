import * as THREE from "three";

import { GRID } from "../shared/constants.ts";
import { MID } from "../sim/map.ts";
import type { World } from "../sim/world.ts";
import type { Brow } from "./brows.ts";
import { season } from "./seasons.ts";

const SIDE = 384;
const REACH = 3;

const glsl = (hex: string) => {
  const c = new THREE.Color(hex);

  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

const data = new Uint8Array(SIDE * SIDE * 4);
const masks = new THREE.DataTexture(data, SIDE, SIDE);

masks.magFilter = THREE.LinearFilter;

masks.minFilter = THREE.LinearFilter;

const cliffs = new Uint8Array(SIDE * SIDE * 4);
const ledges = new THREE.DataTexture(cliffs, SIDE, SIDE);

ledges.magFilter = THREE.LinearFilter;

ledges.minFilter = THREE.LinearFilter;

const HELPERS = `
  uniform sampler2D uMasks;
  uniform sampler2D uLedges;
  uniform vec3 uLawn;
  float cut(float at, float x) {
    float w = fwidth(x) * 0.8 + 0.002;
    return smoothstep(at - w, at + w, x);
  }
  vec3 lawn(vec2 p) {
    float wide = texture2D(uGrain, p * 0.021).r;
    float mid = texture2D(uGrain, p * 0.067 + 0.4).r;
    float blades = texture2D(uGrain, p * vec2(0.085, 0.1)).b - 0.5;
    float dabs = texture2D(uGrain, p * 0.21).g - 0.5;
    float tone = wide * 0.62 + mid * 0.38 + blades * 0.06 + dabs * 0.13;
    vec3 c = ${glsl("#93d047")};
    c = mix(c, ${glsl("#8acb45")}, cut(0.52, 1.0 - tone + dabs * 0.12));
    c = mix(c, ${glsl("#82c646")}, cut(0.6, 1.0 - tone));
    c = mix(c, ${glsl("#9dd54a")}, cut(0.55, tone));
    c = mix(c, ${glsl("#abdb52")}, cut(0.63, tone + dabs * 0.12));
    return c * uLawn;
  }
  vec2 spin(vec2 c) {
    return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453);
  }
  vec3 slabs(vec2 p) {
    vec2 cell = floor(p);
    vec2 at = fract(p);
    float near = 9.0;
    float next = 9.0;
    vec2 id = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j));
        vec2 h = spin(cell + o);
        float d = length(o + 0.5 + (h - 0.5) * 0.62 - at);
        if (d < near) { next = near; near = d; id = h; }
        else if (d < next) { next = d; }
      }
    }
    return vec3(next - near, id);
  }`;

const PAINT = `
  {
    vec2 p = vAt.xz;
    vec4 m = (texture2D(uMasks, clamp(p / ${GRID}.0, 0.0, 1.0)) - 0.5) * ${(REACH * 2).toFixed(1)};
    float blades = texture2D(uGrain, p * vec2(0.085, 0.1)).b - 0.5;
    float dabs = texture2D(uGrain, p * 0.16).g - 0.5;
    float tooth = texture2D(uGrain, p * 0.33).a - 0.5;
    vec3 c = lawn(p);

    float track = m.r + blades * 0.4 + dabs * 0.5;
    float worn = texture2D(uGrain, p * 0.075 + 0.3).g - 0.5;
    vec3 dirt = mix(${glsl("#ecd79a")}, ${glsl("#f4e3ad")}, cut(0.07, worn));
    dirt = mix(dirt, ${glsl("#e2c98c")}, cut(0.11, -worn));
    c = mix(c, ${glsl("#6db046")} * uLawn, cut(0.02, track));
    c = mix(c, dirt, cut(0.1, track));

    float trod = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 off = vec2(i < 2 ? -0.55 : 0.55, i % 2 == 0 ? -0.55 : 0.55);
      trod += texture2D(uMist, (p + off) / ${GRID}.0).g * 0.25;
    }
    trod += blades * 0.22 + dabs * 0.5;
    vec3 earth = mix(${glsl("#b4d45c")}, ${glsl("#c3df6b")}, cut(0.06, worn + blades * 0.2));
    c = mix(c, ${glsl("#98c74c")} * uLawn, cut(0.32, trod));
    c = mix(c, earth * uLawn, cut(0.46, trod));

    float yard = m.a + dabs * 0.7 + blades * 0.4;
    vec3 slab = slabs(p * 0.72 + dabs * 0.13);
    float seam = slab.x + tooth * 0.03;
    float lay = cut(0.1, seam) * step(0.13, slab.y + step(1.6, m.a));
    vec3 pave = mix(${glsl("#c1ad8a")}, ${glsl("#d3c09a")}, slab.z);
    pave = mix(pave, ${glsl("#e2d1ac")}, cut(0.36, seam + worn * 0.5) * 0.55);
    pave = mix(${glsl("#957f66")}, pave, cut(0.15, seam));
    vec3 bed = mix(c, ${glsl("#c9b27c")}, cut(1.2, m.a + dabs));
    c = mix(c, mix(bed, pave, lay), cut(0.0, yard));

    float lair = m.b + dabs * 1.1 + blades * 0.6;
    vec3 heath = mix(${glsl("#9a7fb4")}, ${glsl("#ad94c4")}, cut(0.02, blades + dabs * 0.4));
    vec3 mud = mix(${glsl("#b08d8a")}, ${glsl("#c4a398")}, cut(0.04, worn + blades * 0.25));
    mud = mix(mud, ${glsl("#a5827f")}, cut(0.13, -worn - blades * 0.2));
    c = mix(c, ${glsl("#6a9a5a")} * uLawn, cut(-0.35, lair));
    c = mix(c, heath, cut(0.0, lair));
    c = mix(c, mud, cut(0.95, m.b + dabs * 0.7 + blades * 0.6));

    float shore = m.g + dabs * 0.35;
    float lap = sin(uClock * 1.1 + p.x * 0.7 + p.y * 0.5) * 0.06;
    vec3 sand = mix(${glsl("#e9d9a4")}, ${glsl("#f7ecc4")}, cut(0.05, dabs));
    c = mix(c, ${glsl("#6cae4c")} * uLawn, cut(-0.8, shore + blades * 0.8));
    c = mix(c, sand, cut(-0.66, shore + blades * 0.8));
    vec2 flow = p * vec2(0.1, 0.24) + vec2(uClock * 0.012, sin(uClock * 0.25) * 0.02);
    float ripple = texture2D(uGrain, flow).g;
    vec3 pond = mix(${glsl("#45bfd8")}, ${glsl("#2f9fc6")}, cut(1.15, m.g + dabs * 0.8));
    pond = mix(pond, ${glsl("#2788b4")}, cut(2.0, m.g + dabs * 0.9));
    pond = mix(pond, ${glsl("#8fe3ea")}, cut(0.7, ripple));
    pond = mix(pond, ${glsl("#f4fff6")}, cut(0.765, ripple));
    float wade = m.r + dabs * 0.5;
    vec3 ford = mix(${glsl("#8fdcd6")}, ${glsl("#b5e8d6")}, cut(0.06, worn));
    ford = mix(ford, ${glsl("#f4fff6")}, cut(0.74, ripple));
    vec3 step = slabs(p * 0.95 + 3.0);
    float stone = step.x + tooth * 0.05;
    float dry = cut(0.34, stone) * cut(0.25, m.r);
    ford = mix(ford, ${glsl("#6fbfc4")}, cut(0.24, stone) * cut(0.2, m.r));
    ford = mix(ford, mix(${glsl("#cdbb98")}, ${glsl("#e2d1ac")}, step.z), dry);
    pond = mix(pond, ${glsl("#69cfdc")}, cut(-1.15, wade));
    pond = mix(pond, ford, cut(-0.75, wade));
    c = mix(c, ${glsl("#c9b98a")}, cut(-0.07, shore));
    c = mix(c, ${glsl("#fbfff2")}, cut(0.0, shore));
    c = mix(c, pond, cut(0.17 + lap, shore));
    c *= mix(vec3(1.0), vec3(1.14, 1.1, 0.96), clamp(vAt.y * 0.57, 0.0, 1.6));
    vec4 brow = texture2D(uLedges, clamp(p / ${GRID}.0, 0.0, 1.0));
    float under = brow.r + dabs * 0.26 + blades * 0.2;
    c = mix(c, c * vec3(0.74, 0.84, 0.86), cut(0.36, under));
    c = mix(c, c * vec3(0.72, 0.78, 0.86), cut(0.72, under));
    float over = brow.g + dabs * 0.3 + blades * 0.25;
    c = mix(c, c * vec3(1.13, 1.09, 0.98) + 0.02, cut(0.5, over));
    diffuseColor.rgb = c;
  }`;

/** The ground paints itself from these masks: paths, paving, the den's heath and water. */
export const MEADOW = {
  helpers: HELPERS,
  name: "meadow",
  paint: PAINT,
  uniforms: { uLawn: season.uLawn, uLedges: { value: ledges }, uMasks: { value: masks } },
};

/** Grass blades take the colour of the lawn at their root and lighten to the tip. */
export const BLADES = {
  helpers: HELPERS,
  name: "blades",
  paint: `
    float tip = clamp((vOwn.y - 0.02) * 2.4, 0.0, 1.0);
    diffuseColor.rgb = mix(lawn(vFoot), lawn(vFoot) * vec3(1.32, 1.17, 0.9), tip);`,
  uniforms: { uLawn: season.uLawn, uLedges: { value: ledges }, uMasks: { value: masks } },
};

/** How far inside bare ground (path, paving, water or heath) a spot lies, in tiles. */
export const bareness = (x: number, z: number) => {
  const i = Math.floor((x / GRID) * SIDE);
  const j = Math.floor((z / GRID) * SIDE);

  if (i < 0 || j < 0 || i >= SIDE || j >= SIDE) {
    return -REACH;
  }

  const at = (j * SIDE + i) * 4;
  const deep = Math.max(...data.subarray(at, at + 4));

  return (deep / 255 - 0.5) * REACH * 2;
};

const level = (inside: number) =>
  Math.round(255 * Math.min(1, Math.max(0, 0.5 + inside / (REACH * 2))));

const FELT = 0.9;

const etch = (brows: Brow[]) => {
  cliffs.fill(0);
  const cell = GRID / SIDE;

  for (const b of brows) {
    const steep = Math.min(1, (b.top - b.foot) / 0.7);
    const [i0, i1] = [Math.ceil((b.x - FELT) / cell - 0.5), Math.floor((b.x + FELT) / cell - 0.5)];
    const [j0, j1] = [Math.ceil((b.z - FELT) / cell - 0.5), Math.floor((b.z + FELT) / cell - 0.5)];

    for (let j = Math.max(0, j0); j <= Math.min(SIDE - 1, j1); j += 1) {
      for (let i = Math.max(0, i0); i <= Math.min(SIDE - 1, i1); i += 1) {
        const [dx, dz] = [(i + 0.5) * cell - b.x, (j + 0.5) * cell - b.z];
        const near = Math.max(0, 1 - Math.hypot(dx, dz) / FELT) * steep;
        const k = (j * SIDE + i) * 4 + (dx * b.nx + dz * b.nz > 0 ? 0 : 1);
        cliffs[k] = Math.max(cliffs[k] ?? 0, near * 255);
      }
    }
  }

  ledges.needsUpdate = true;
};

/** Work out how far each spot lies inside each kind of ground, in tiles. */
export const survey = (world: World, brows: Brow[]) => {
  etch(brows);
  const tracks = world.field.trails.flat();
  const wet = [...world.field.ponds, ...world.field.shallows];

  for (let j = 0; j < SIDE; j += 1) {
    for (let i = 0; i < SIDE; i += 1) {
      const x = ((i + 0.5) / SIDE) * GRID;
      const y = ((j + 0.5) / SIDE) * GRID;
      let path = 99;

      for (const t of tracks) {
        path = Math.min(path, (t.x - x) ** 2 + (t.y - y) ** 2);
      }

      let water = -9;

      for (const p of wet) {
        water = Math.max(water, p.r + 0.05 - Math.hypot(p.x - x, p.y - y));
      }

      const camp = 1.1 - Math.sqrt(path);

      const square = Math.max(Math.abs(x - MID), Math.abs(y - MID));
      const yard = 7.4 - (Math.hypot(x - MID, y - MID) * 0.75 + square * 0.32);
      const lair = 5.4 - Math.hypot(world.den.x - x, world.den.y - y);
      data.set([level(camp), level(water), level(lair), level(yard)], (j * SIDE + i) * 4);
    }
  }

  masks.needsUpdate = true;
};
