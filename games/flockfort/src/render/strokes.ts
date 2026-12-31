import * as THREE from "three";

import { footing, lie } from "./lie.ts";

import { GRID } from "../shared/constants.ts";
import { ATMOSPHERE, world } from "./paint.ts";

const ROOM = 520;
const FOLDS = 16;
const FINE = 4;
const STEPS = 3.4;
const SIDE = GRID * FINE;

const heights = new Uint16Array(SIDE * SIDE);
const slopes = new THREE.DataTexture(heights, SIDE, SIDE, THREE.RedFormat, THREE.HalfFloatType);

slopes.magFilter = THREE.LinearFilter;

slopes.minFilter = THREE.LinearFilter;

/** Learns the ground as it is drawn, so marks painted on it can follow it. */
export const traceGround = () => {
  for (let z = 0; z < SIDE; z += 1) {
    for (let x = 0; x < SIDE; x += 1) {
      const [px, pz] = [(x + 0.5) / FINE, (z + 0.5) / FINE];
      const ground = lie(px, pz);
      const step = footing(px, pz) - ground;
      const high = ground + step * STEPS;
      heights[z * SIDE + x] = THREE.DataUtils.toHalfFloat(high);
    }
  }

  slopes.needsUpdate = true;
};

const KINDS = {
  arc: 15,
  bite: 9,
  bloom: 11,
  claw: 12,
  crack: 13,
  crown: 10,
  dent: 8,
  haze: 2,
  heart: 5,
  leaf: 3,
  mark: 14,
  puff: 0,
  ring: 7,
  spark: 4,
  star: 1,
  streak: 6,
} as const;

export type StrokeKind = keyof typeof KINDS;

export interface Stroke {
  kind: StrokeKind;
  x: number;
  y: number;
  z: number;
  size: number;
  life: number;
  tint: string;
  /** The colour of its shaded side. */
  shade: string;
  vx?: number;
  vy?: number;
  vz?: number;
  /** Speed lost each second, as a share. */
  drag?: number;
  /** Gravity. */
  pull?: number;
  /** How many times its first size it reaches. */
  grow?: number;
  turn?: number;
  /** Turns a second. */
  spin?: number;
  wait?: number;
  /** Drawn whole even across a face. */
  bold?: boolean;
  /** What it is stuck to, if it moves. */
  on?: () => { x: number; y: number; z: number };
}

const VERT = `
attribute vec3 aAt;
attribute vec4 aLook;
attribute vec4 aTint;
attribute vec3 aShade;
uniform sampler2D uSlopes;
varying vec2 vP;
varying vec3 vWorld;
varying vec3 vTint;
varying vec3 vShade;
varying float vAge;
varying float vSeed;
varying float vSize;
flat varying int vKind;
varying float vOpen;
void main() {
  vOpen = 1.0;
  vP = position.xy * 2.0;
  vAge = aLook.w;
  vTint = aTint.rgb;
  vShade = aShade;
  vSeed = aTint.a;
  vSize = aLook.y;
  vKind = int(aLook.x + 0.5);
  float c = cos(aLook.z);
  float s = sin(aLook.z);
  vec2 way = mat2(c, s, -s, c) * vP * aLook.y;
  vWorld = aAt;
  if (vKind == 7 || vKind == 8 || (vKind >= 10 && vKind < 15)) {
    vec2 out1 = vec2(way.x, -way.y);
    vec2 foot = aAt.xz + out1;
    float last = texture2D(uSlopes, aAt.xz / ${GRID}.0).r;
    float reach = length(out1);
    for (int i = 1; i <= 8; i++) {
      float next = texture2D(uSlopes, (aAt.xz + out1 * float(i) / 8.0) / ${GRID}.0).r;
      vOpen = abs(next - last) > reach * 0.125 * 1.15 + 0.36 ? 0.0 : vOpen;
      last = next;
    }
    vWorld = vec3(foot.x, last + aAt.y, foot.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    gl_Position.z -= (0.0002 + fract(vSeed * 7.0) * 0.0004) * gl_Position.w;
  } else {
    vec4 at = viewMatrix * vec4(aAt, 1.0);
    at.xy += way;
    at.xyz *= 1.0 - min(0.12, aLook.y * 0.8 / max(1.0, -at.z));
    gl_Position = projectionMatrix * at;
  }
}`;

const FRAG = `
varying vec2 vP;
varying vec3 vWorld;
varying vec3 vTint;
varying vec3 vShade;
varying float vAge;
varying float vSeed;
varying float vSize;
flat varying int vKind;
varying float vOpen;
${ATMOSPHERE}
float grainAt(vec2 p) { return texture2D(uGrain, p + vSeed).g; }
float cloud(vec2 p) {
  float d = length(p) - 0.46;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.047 + vSeed * 6.28;
    float r = 0.27 + 0.1 * sin(vSeed * 40.0 + float(i) * 2.4);
    d = min(d, length(p - vec2(cos(a), sin(a)) * 0.46) - r);
  }
  return d;
}
void main() {
  vec2 p = vP;
  if (vOpen < 0.98 && vOpen + (texture2D(uGrain, vWorld.xz * 0.11).g - 0.5) * 0.9 < 0.55) discard;
  if (vKind == 2) {
    float there = smoothstep(0.0, 0.18, vAge) * (1.0 - smoothstep(0.72, 1.0, vAge));
    float shell = cloud(p) + (1.0 - there) * 0.5;
    float px = max(fwidth(p.x), fwidth(p.y));
    float body = 1.0 - smoothstep(-px, px, shell);
    float lit = 1.0 - smoothstep(-px, px, cloud(p - vec2(-0.13, 0.17)) + (grainAt(p * 0.09) - 0.5) * 0.22);
    gl_FragColor = vec4(atmosphere(mix(vShade, vTint, lit), vWorld.xz, 0.0), body * mix(0.62, 0.8, lit));
    if (gl_FragColor.a < 0.02) discard;
    #include <colorspace_fragment>
    return;
  }
  if (vKind == 14) {
    float far = length(p);
    float turnA = atan(p.y, p.x);
    float rough = grainAt(vec2(turnA * 0.2, vSeed)) - 0.5;
    float px = max(fwidth(p.x), fwidth(p.y));
    float rimAt = 0.86 + rough * 0.05;
    float open = smoothstep(0.0, 0.12, vAge);
    float body = 1.0 - smoothstep(-px, px, far - rimAt * open);
    float edgeA = 1.0 - smoothstep(-px, px, abs(far - (rimAt - 0.06) * open) - 0.055 - rough * 0.05);
    float core = 1.0 - smoothstep(-px, px, far - 0.7 * vAge * vAge - rough * 0.12);
    vec3 paint = mix(mix(vTint, vShade, core), vec3(1.0, 0.86, 0.6), edgeA * (1.0 - core));
    float thick = body * mix(mix(0.5, 0.78, core), 0.95, edgeA);
    if (thick < 0.02) discard;
    gl_FragColor = vec4(atmosphere(paint, vWorld.xz, 0.0), thick);
    #include <colorspace_fragment>
    return;
  }
  vec2 pixel = fwidth(p);
  float dot1 = max(pixel.x, pixel.y);
  float r = length(p);
  float a = atan(p.y, p.x);
  float d = 1.0;
  float lit = 1.0;
  float rim = 0.0;
  float pit = 0.0;
  float wall = 0.0;
  float late = smoothstep(0.4, 1.0, vAge);
  if (vKind == 0) {
    d = cloud(p);
    lit = step(cloud(p - vec2(-0.15, 0.2)) + (grainAt(p * 0.09) - 0.5) * 0.2, 0.0);
    d = max(d, late * 1.25 - 0.12 - grainAt(p * 0.12) - r * 0.25);
  } else if (vKind == 1) {
    float spike = pow(abs(cos(a * 3.5 + vSeed * 6.0)), 5.0);
    float edge = (0.34 + spike * (0.42 + 0.2 * sin(a * 3.0 + vSeed * 9.0))) * smoothstep(-0.2, 0.25, vAge);
    d = r - edge;
    lit = step(r, edge * 0.62);
    d = max(d, late * 1.05 * edge - r);
  } else if (vKind == 3) {
    float wide = 0.44 * (1.0 - p.y * p.y) * (1.0 - 0.3 * p.y);
    d = abs(p.x) - wide * (1.0 - late * late);
    lit = step(p.x, 0.03);
  } else if (vKind == 4) {
    vec2 q = abs(p);
    float big = sin(min(1.0, vAge * 1.15) * 3.14159);
    d = pow(q.x, 0.55) + pow(q.y, 0.55) - 0.96 * big;
    lit = step(r, 0.3 * big);
  } else if (vKind == 5) {
    vec2 q = p * vec2(1.25, 1.3) + vec2(0.0, 0.12);
    float k = dot(q, q) - 0.62;
    d = (k * k * k - q.x * q.x * q.y * q.y * q.y) * 2.0;
    lit = step(length(p - vec2(-0.26, 0.3)), 0.62);
    d = max(d, late * 1.1 - 0.1 - grainAt(p * 0.1) - 0.2);
  } else if (vKind == 6) {
    d = abs(p.x) - 0.13 * (1.0 - abs(p.y)) * (1.0 - late);
  } else if (vKind == 7) {
    float rough = grainAt(vec2(a * 0.16, vSeed));
    float thick = min(0.15, 0.17 / vSize) * (1.0 - vAge) * (0.45 + rough);
    d = abs(r - 0.8) - thick;
    d = max(d, late * 1.1 - 0.15 - rough);
    lit = step(r, 0.8 + thick * 0.2);
  } else if (vKind == 9) {
    float shut = smoothstep(0.0, 0.22, vAge);
    float gap = mix(0.55, -0.02, shut);
    float bow = p.x * p.x * 0.22;
    float fade = late * 0.4;
    for (int i = 0; i < 2; i++) {
      float yy = i == 0 ? p.y : -p.y;
      float along = p.x * 2.3 + (i == 0 ? 0.0 : 0.5);
      float tooth = abs(fract(along) - 0.5) * 2.0;
      float low = gap - bow * 0.6 + (1.0 - tooth) * 0.27;
      float high = gap + 0.36 - bow;
      float one = max(max(low - yy, yy - high), abs(p.x) - 0.86) + fade;
      if (one < d) { d = one; lit = step(yy, high - 0.13); }
    }
  } else if (vKind == 10) {
    float n = 9.0;
    float wedge = abs(fract(a * n / 6.28318 + vSeed) - 0.5) * 2.0;
    float out1 = 0.66 + 0.3 * pow(wedge, 1.6);
    float in1 = mix(0.3, 0.72, vAge) + late * 0.3;
    d = max(r - out1, in1 - r);
    lit = step(r, mix(in1, out1, 0.55));
  } else if (vKind == 11) {
    float petal = pow(abs(cos(a * 4.0)), 0.55);
    float out1 = (0.5 + 0.42 * petal) * smoothstep(-0.25, 0.3, vAge);
    float in1 = mix(0.16, 0.86, late);
    d = max(r - out1, in1 - r);
    lit = step(r, out1 * 0.66);
  } else if (vKind == 12) {
    float draw = smoothstep(0.0, 0.3, vAge) * 2.0 - 1.0;
    float bow = p.x + p.y * p.y * 0.16;
    float wide = 0.13 * (1.0 - p.y * p.y) * (1.0 - late);
    d = max(abs(bow) - wide, -p.y - draw);
    lit = step(abs(bow), wide * 0.55);
  } else if (vKind == 15) {
    float off = abs(atan(p.x, p.y));
    float thick = 0.13 * (1.0 - smoothstep(0.25, 0.85, off)) * (1.0 - late);
    d = abs(r - 0.8) - thick;
    d = off > 0.86 ? 1.0 : d;
    lit = step(r, 0.8 + thick * 0.15);
  } else if (vKind == 13) {
    float n = floor(a * 7.0 / 6.28318 + 0.5);
    float own1 = fract(sin(n * 12.9 + vSeed * 78.0) * 437.5);
    float off = a - n * 6.28318 / 7.0 + (abs(fract(r * 2.7 + own1) - 0.5) * 4.0 - 1.0) * 0.1 + (own1 - 0.5) * 0.5;
    float reach1 = (0.62 + own1 * 0.36) * smoothstep(-0.05, 0.12, vAge) * (1.0 - late * late);
    float thin = 0.044 * smoothstep(0.16, 0.34, r) * (1.0 - r / max(0.01, reach1));
    d = max(abs(off) * r - thin, r - reach1);
    d = thin < dot1 * 0.8 ? 1.0 : d;
    lit = 0.0;
  } else {
    float chip = grainAt(p * 0.22) - 0.5;
    float edge = 0.76 + (texture2D(uGrain, vec2(cos(a), sin(a)) * 0.13 + vSeed).g - 0.5) * 0.7;
    vec2 sun = vec2(-0.66, -0.75);
    d = r - edge * (1.0 - smoothstep(0.8, 1.0, vAge));
    float bowl = r - edge * 0.64 + chip * 0.16;
    lit = step(0.0, bowl);
    rim = lit * step(bowl, 0.17 + chip * 0.3) * step(0.05, dot(p, sun) / max(r, 0.01) + chip);
    wall = (1.0 - lit) * step(0.0, length(p - sun * 0.24) - edge * 0.6 + chip * 0.2);
    pit = step(length(p - sun * 0.1), edge * 0.3 + chip * 0.22);
  }
  float edge0 = fwidth(d);
  edge0 = vKind == 8 || (vKind >= 10 && vKind < 15) ? dot1 : edge0;
  float cover = 1.0 - smoothstep(-0.5, 0.5, d / max(0.0001, edge0));
  if (cover < 0.25) discard;
  vec3 tone = mix(mix(vShade, vTint, lit), vec3(0.78, 0.64, 0.42), rim);
  tone = mix(tone, vTint * 1.18, wall * (1.0 - pit));
  tone = mix(tone, vShade * 0.68, pit);
  if (vKind == 8 || vKind == 13) { tone *= mix(vec3(1.0), vKind == 8 ? vec3(0.3, 0.27, 0.62) : vec3(0.5, 0.44, 0.9), uNight); }
  if (vKind == 3) { tone *= mix(vec3(1.0), vec3(0.46, 0.5, 0.95), uNight); }
  gl_FragColor = vec4(atmosphere(tone, vWorld.xz, 0.0), cover);
  #include <colorspace_fragment>
}`;

interface Live extends Stroke {
  born: number;
  seed: number;
}

/** Painted marks that live for a moment: smoke puffs, stars, claw marks, leaves, hearts, rings. */
export class Strokes {
  readonly mesh: THREE.Mesh;
  private live: Live[] = [];
  private readonly sheet = new THREE.InstancedBufferGeometry();
  private readonly at = new Float32Array(ROOM * 3);
  private readonly look = new Float32Array(ROOM * 4);
  private readonly tint = new Float32Array(ROOM * 4);
  private readonly shade = new Float32Array(ROOM * 3);
  private readonly c = new THREE.Color();

  private readonly laid: boolean;

  /** `soft`: for vapour that things behind it show through. `laid`: for marks that lie on the ground. */
  constructor({ laid = false, soft = false } = {}) {
    this.laid = laid;
    const folds = laid ? FOLDS : 1;
    const quad = new THREE.PlaneGeometry(1, 1, folds, folds);
    this.sheet.index = quad.index;
    this.sheet.setAttribute("position", quad.getAttribute("position"));
    this.sheet.setAttribute("aAt", new THREE.InstancedBufferAttribute(this.at, 3));
    this.sheet.setAttribute("aLook", new THREE.InstancedBufferAttribute(this.look, 4));
    this.sheet.setAttribute("aTint", new THREE.InstancedBufferAttribute(this.tint, 4));
    this.sheet.setAttribute("aShade", new THREE.InstancedBufferAttribute(this.shade, 3));
    this.sheet.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      this.sheet,
      new THREE.ShaderMaterial({
        alphaToCoverage: !soft,
        depthWrite: !soft,
        fragmentShader: FRAG,
        side: THREE.DoubleSide,
        transparent: true,
        uniforms: { ...world, uKeep: { value: 0.52 }, uSlopes: { value: slopes } },
        vertexShader: VERT,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  clear() {
    this.live = [];
  }

  add(stroke: Stroke, now: number) {
    if (this.live.length < ROOM) {
      this.live.push({ ...stroke, born: now + (stroke.wait ?? 0), seed: Math.random() });
    }
  }

  update(now: number, dt: number, trim: (s: Stroke) => number) {
    this.live = this.live.filter((s) => now - s.born < s.life && s.born - now < 3);
    let n = 0;

    for (const s of this.live) {
      const age = (now - s.born) / s.life;

      if (age >= 0) {
        Strokes.step(s, dt);
        this.write(n, s, age, trim(s));
        n += 1;
      }
    }

    this.sheet.instanceCount = n;
    this.mesh.visible = n > 0;

    for (const name of ["aAt", "aLook", "aTint", "aShade"]) {
      this.sheet.getAttribute(name).needsUpdate = true;
    }
  }

  private static step(s: Live, dt: number) {
    if (s.on) {
      const { x, y, z } = s.on();
      Object.assign(s, { x, y, z });

      return;
    }

    const slow = Math.exp(-(s.drag ?? 0) * dt);
    s.vx = (s.vx ?? 0) * slow;
    s.vz = (s.vz ?? 0) * slow;
    s.vy = (s.vy ?? 0) * slow - (s.pull ?? 0) * dt;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.y = Math.max(lie(s.x, s.z) + 0.06, s.y + s.vy * dt);
    s.turn = (s.turn ?? 0) + (s.spin ?? 0) * Math.PI * 2 * dt;
  }

  private write(n: number, s: Live, age: number, trim: number) {
    const grown = 1 + ((s.grow ?? 1) - 1) * (1 - (1 - age) ** 3);
    this.at.set([s.x, this.laid ? s.y - lie(s.x, s.z) : s.y, s.z], n * 3);
    this.look.set([KINDS[s.kind], s.size * grown * trim, s.turn ?? 0, age], n * 4);
    this.c.set(s.tint);
    this.tint.set([this.c.r, this.c.g, this.c.b, s.seed], n * 4);
    this.c.set(s.shade);
    this.shade.set([this.c.r, this.c.g, this.c.b], n * 3);
  }
}
