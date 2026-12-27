import * as THREE from "three";
import { NOISE_GLSL } from "./fx-noise.ts";

const CLOCK = { value: 0 };

/** The shared clock, for materials built outside this module (crystals, bolts,
 *  beams). Handing out the same box means they freeze with everything else. */
export const fxClock = CLOCK;

/** Advance the global shader clock (call once per frame with the fx dt). */
export const tickFxShaders = (dt: number) => {
  CLOCK.value += dt;
};

const CHEAP_NOISE_GLSL = `
float hash21(vec2 p){ p = fract(p*vec2(234.34,435.345)); p += dot(p,p+34.23); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  float a = hash21(i), b = hash21(i+vec2(1,0)), c = hash21(i+vec2(0,1)), d = hash21(i+vec2(1,1));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float fbm(vec2 p){ return 0.6*vnoise(p) + 0.4*vnoise(p*2.3 + 7.7); }`;

const ballCache = new Map<number, THREE.ShaderMaterial>();

/** Solid glowing ball for projectile cores, keyed by color: a pale heart that
 *  rolls through bands of the effect's own colour. */
export const energyBallMaterial = (color: number) => {
  let mat = ballCache.get(color);

  if (mat) {
    return mat;
  }

  mat = new THREE.ShaderMaterial({
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor;
      varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      ${CHEAP_NOISE_GLSL}
      void main(){
        float roll = fbm(vUv*vec2(6.0, 4.0) + vec2(uTime*2.2, -uTime*1.1));
        float face = max(0.0, dot(normalize(vN), normalize(vV)));
        float heart = smoothstep(0.62, 0.7, face * 0.75 + roll * 0.45);
        vec3 c = mix(uColor * 0.92, mix(uColor, vec3(1.0, 0.97, 0.8), 0.8), heart);
        gl_FragColor = vec4(c, 1.0);
      }`,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: CLOCK,
    },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
  });
  ballCache.set(color, mat);

  return mat;
};

const FLAT_VERT = `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vec4 lifted = projectionMatrix * (mv + vec4(0.0, 0.0, 0.7, 0.0));
    gl_Position.z = lifted.z / lifted.w * gl_Position.w;
  }`;

/** A thin white hoop with a tinted inner lip. It thins as it opens, and its
 *  outer edge is always the true radius. */
export const makeRingMaterial = () =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform vec3 uColor; uniform float uT; uniform float uAlpha; uniform float uSeed;
      varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float wob = 0.5 + 0.5 * sin(a * 3.0 + uSeed) * sin(a * 5.0 - uSeed * 1.7);
        float wide = mix(0.2, 0.015, sqrt(uT)) * (0.55 + 0.75 * wob) * (0.5 + 0.5 * uAlpha);
        float aa = fwidth(r) * 1.2;
        float hoop = smoothstep(1.0 - wide - aa, 1.0 - wide, r) * (1.0 - smoothstep(1.0 - aa, 1.0, r));
        if (hoop < 0.01) discard;
        float lip = smoothstep(1.0 - wide * 0.45, 1.0 - wide * 0.45 - aa, r);
        vec3 c = mix(vec3(1.0, 0.98, 0.9), uColor, lip * 0.75);
        gl_FragColor = vec4(c, hoop * (1.0 - smoothstep(0.7, 1.0, uT)));
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uAlpha: { value: 1 },
      uColor: { value: new THREE.Color(0xff_ff_ff) },
      uSeed: { value: 0 },
      uT: { value: 0 },
    },
    vertexShader: FLAT_VERT,
  });

/** A solid cream crescent. The head sweeps `uSpan` either side of forward and
 *  the tail chases it, breaking into a few speed lines as it closes. */
export const makeSlashMaterial = () =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform vec3 uColor; uniform float uT; uniform float uSpan; uniform float uSeed; uniform float uDir;
      varying vec2 vUv;
      float h1(float n){ return fract(sin(n * 78.233 + uSeed) * 43758.5453); }
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float th = atan(p.y * uDir, p.x);
        float head = mix(-uSpan, uSpan, smoothstep(0.0, 0.34, uT));
        float lane = floor(r * 26.0);
        float chase = smoothstep(0.24, 0.94, uT + (h1(lane) - 0.5) * 0.22);
        float tail = mix(-uSpan, uSpan, chase);
        if (th > head || th < tail) discard;
        float along = clamp((th - tail) / max(0.001, head - tail), 0.0, 1.0);
        float reach = (th + uSpan) / (2.0 * uSpan);
        float belly = pow(max(0.0, sin(clamp(reach, 0.0, 1.0) * 3.14159)), 0.6);
        float wide = 0.34 * belly * smoothstep(0.0, 0.5, along) * (1.0 - 0.45 * uT);
        float aa = fwidth(r) * 1.3;
        float outer = 0.97;
        float body = smoothstep(outer - wide - aa, outer - wide, r) * (1.0 - smoothstep(outer - aa, outer, r));
        if (body < 0.02) discard;
        float depth = (outer - r) / max(0.001, wide);
        vec3 cream = vec3(1.0, 0.97, 0.86);
        vec3 c = mix(cream, mix(uColor, cream, 0.25), smoothstep(0.5, 0.62, depth));
        gl_FragColor = vec4(c, body * 0.96);
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uColor: { value: new THREE.Color(0xff_ff_ff) },
      uDir: { value: 1 },
      uSeed: { value: 0 },
      uSpan: { value: 1.1 },
      uT: { value: 0 },
    },
    vertexShader: FLAT_VERT,
  });

/** A toy soap bubble for shields and buffs: clear middle, solid pale rim, one
 *  painted highlight. */
export const makeBubbleMaterial = (color: number) => {
  const uniforms = {
    uAlpha: { value: 1 },
    uColor: { value: new THREE.Color(color) },
    uTime: CLOCK,
  };

  const mat = new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        vec3 n = normalize(vN);
        float ndv = max(0.0, dot(n, normalize(vV)));
        float rim = smoothstep(0.5, 0.18, ndv);
        float band = smoothstep(0.02, 0.0, abs(fract(vW.y * 0.55 - uTime * 0.35) - 0.5) - 0.05) * 0.16;
        float glint = smoothstep(0.972, 0.982, dot(n, normalize(vec3(-0.42, 0.62, 0.66))));
        vec3 c = mix(uColor, vec3(1.0), max(rim * rim * 0.55, glint));
        float a = max(max(0.1 + rim * 0.62, band), glint * 0.9) * uAlpha;
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true,
    uniforms,
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mv;
      }`,
  });

  return Object.assign(mat, {
    fade: (alpha: number) => {
      uniforms.uAlpha.value = alpha;
    },
    paint: (hex: number) => {
      uniforms.uColor.value.setHex(hex);
    },
  });
};

export type BubbleMaterial = ReturnType<typeof makeBubbleMaterial>;

export type CrackMaterial = THREE.ShaderMaterial & {
  /** Arm a fresh decal: colour, noise offset, and whether the seam re-heats. */
  arm: (color: number, pulse: number) => void;
  /** `t` is life progress 0→1 (cooling); `grow` is the tear-open front 0→1. */
  step: (t: number, grow: number) => void;
};

export const makeCrackMaterial = () => {
  const uniforms = {
    uColor: { value: new THREE.Color(0xff_80_40) },
    uGrow: { value: 0 },
    uPulse: { value: 0 },
    uSeed: { value: 0 },
    uT: { value: 0 },
    uTime: CLOCK,
  };

  const mat = new THREE.ShaderMaterial({
    blending: THREE.NormalBlending,
    depthWrite: false,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; uniform float uT; uniform float uSeed; uniform float uPulse; uniform float uGrow;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main(){
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Noise runs on a ring, not on the raw angle, so the decal closes on itself.
        vec3 q = vec3(cos(ang) * 1.5, sin(ang) * 1.5, r * 0.9 + uSeed);
        float arm = seam(q, 0.42) * (1.0 - smoothstep(0.3, 0.98, r));
        float pit = 1.0 - smoothstep(0.16, 0.3, r + snoise(q * 1.4) * 0.07);
        float open = 1.0 - smoothstep(uGrow, uGrow + 0.12, r);
        float shut = smoothstep(0.6, 1.0, uT) * 0.6;
        float deep = max(arm, pit) * open - shut;
        float aa = fwidth(deep) + 0.02;
        float a = smoothstep(0.3, 0.3 + aa, deep);
        if (a < 0.02) discard;
        float heat = clamp(1.0 - uT * 1.8 + uPulse * (0.35 + 0.25 * sin(uTime * 12.6)), 0.0, 1.0);
        vec3 earth = mix(vec3(0.16, 0.085, 0.045), vec3(0.09, 0.05, 0.035), smoothstep(0.5, 0.56, deep));
        vec3 c = mix(earth, uColor, heat * smoothstep(0.62, 0.66, deep));
        gl_FragColor = vec4(c, min(a, 1.0));
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms,
    vertexShader: FLAT_VERT,
  });

  return Object.assign(mat, {
    arm: (color: number, pulse: number) => {
      uniforms.uColor.value.setHex(color);
      uniforms.uSeed.value = Math.random() * 40;
      uniforms.uPulse.value = pulse;
      uniforms.uT.value = 0;
      uniforms.uGrow.value = 0;
    },
    step: (t: number, grow: number) => {
      uniforms.uT.value = t;
      uniforms.uGrow.value = grow;
    },
  });
};

export const makeRuneMaterial = (color: number) =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; uniform float uAlpha;
      varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float th = atan(p.y, p.x);
        // outer band (solid) + mid band (dashed, counter-rotating) + 4 ticks
        float outer = 1.0 - smoothstep(0.02, 0.045, abs(r - 0.93));
        float dash = step(0.5, fract((th + uTime * 0.9) * 2.5464)); // 16 dashes
        float mid = (1.0 - smoothstep(0.02, 0.05, abs(r - 0.74))) * dash;
        float tickA = cos((th - uTime * 0.45) * 4.0);
        float ticks = smoothstep(0.965, 0.995, tickA) * (1.0 - smoothstep(0.5, 0.62, abs(r - 0.45) / 0.45));
        float a = (outer * 0.85 + mid * 0.6 + ticks * 0.7) * uAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), outer * 0.45), a);
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uAlpha: { value: 1 },
      uColor: { value: new THREE.Color(color) },
      uTime: CLOCK,
    },
    vertexShader: FLAT_VERT,
  });

export const makeVortexMaterial = (color: number, upward = false) =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; uniform float uAlpha; uniform float uUp;
      varying vec2 vUv;
      ${CHEAP_NOISE_GLSL}
      void main(){
        // diagonal stripes racing around the drum
        float stripes = 0.5 + 0.5*sin((vUv.x*6.0 + vUv.y*2.0) * 6.2831 - uTime*9.0);
        float rough = 0.7 + 0.3*vnoise(vec2(vUv.x*8.0, vUv.y*3.0 - uTime*2.0));
        float hfade = mix(1.0 - smoothstep(0.15, 1.0, vUv.y), smoothstep(0.0, 0.85, vUv.y), uUp);
        float band = smoothstep(0.62, 0.7, stripes * rough);
        float a = band * hfade * uAlpha * 0.7;
        vec3 c = mix(uColor, vec3(1.0), 0.55);
        if (a < 0.004) discard;
        gl_FragColor = vec4(c, a);
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uAlpha: { value: 1 },
      uColor: { value: new THREE.Color(color) },
      uTime: CLOCK,
      uUp: { value: upward ? 1 : 0 },
    },
    vertexShader: FLAT_VERT,
  });
