import * as THREE from "three";
import { WAYS_GLSL } from "./blade-way.ts";

const CLOCK = { value: 0 };

/** The shared clock, for materials built outside this module (goo, rock). Handing out the same box means they freeze with everything else. */
export const fxClock = CLOCK;

/** Advance the global shader clock (call once per frame with the fx dt). */
export const tickFxShaders = (dt: number) => {
  CLOCK.value += dt;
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

const PRESSED_VERT = FLAT_VERT.replace("0.7", "0.12");

/** A thin white hoop with a tinted inner lip. It thins as it opens, and its
 *  outer edge is always the true radius. */
export const makeRingMaterial = (ways: number[]) =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform vec3 uColor; uniform float uT; uniform float uAlpha; uniform float uSeed;
      uniform float uGrown;
      varying vec2 vUv;
      ${WAYS_GLSL}
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r * uGrown > wayAlong(vec2(p.x, -p.y))) discard;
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
      uGrown: { value: 0 },
      uSeed: { value: 0 },
      uT: { value: 0 },
      uWays: { value: ways },
    },
    vertexShader: FLAT_VERT,
  });

/** A solid cream crescent. The head sweeps `uSpan` either side of forward and
 *  the tail chases it, breaking into a few speed lines as it closes. */
export const makeSlashMaterial = () =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform vec3 uColor; uniform float uT; uniform float uSpan; uniform float uSeed; uniform float uDir; uniform float uWide;
      varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float th = atan(p.y * uDir, p.x);
        float head = mix(-uSpan, uSpan, smoothstep(0.0, 0.34, uT));
        float chase = smoothstep(0.26, 1.0, uT + 0.035 * sin(r * 21.0 + uSeed));
        float tail = mix(-uSpan, uSpan, chase);
        if (th > head || th < tail) discard;
        float along = clamp((th - tail) / max(0.001, head - tail), 0.0, 1.0);
        float reach = (th + uSpan) / (2.0 * uSpan);
        float belly = pow(max(0.0, sin(clamp(reach, 0.0, 1.0) * 3.14159)), 0.6);
        float wide = uWide * belly * smoothstep(0.0, 0.5, along) * sqrt(smoothstep(1.0, 0.8, along)) * (1.0 - 0.4 * uT);
        float aa = fwidth(r) * 1.3;
        float outer = 0.97;
        float body = smoothstep(outer - wide - aa, outer - wide, r) * (1.0 - smoothstep(outer - aa, outer, r));
        if (body < 0.02) discard;
        float depth = (outer - r) / max(0.001, wide);
        vec3 cream = vec3(1.0, 0.97, 0.86);
        float ink = fwidth(depth) + 0.02;
        vec3 c = mix(cream, mix(uColor, cream, 0.12), smoothstep(0.52, 0.52 + ink, depth));
        c = mix(c, uColor * 0.62, smoothstep(0.86, 0.86 + ink, depth));
        gl_FragColor = vec4(c, body);
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uColor: { value: new THREE.Color(0xff_ff_ff) },
      uDir: { value: 1 },
      uSeed: { value: 0 },
      uSpan: { value: 1.1 },
      uT: { value: 0 },
      uWide: { value: 0.4 },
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
        float glint = 0.6 * smoothstep(0.984, 0.996, dot(n, normalize(vec3(-0.42, 0.62, 0.66))));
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
      float h1(float n){ return fract(sin(n * 91.345) * 47453.5453); }
      // Straight-edged spikes torn out from the middle, no two the same length.
      float burst(vec2 p, float arms, float grow){
        float r = length(p);
        float kink = abs(fract(r * 3.1 + uSeed) - 0.5) + 0.5 * abs(fract(r * 7.3 - uSeed) - 0.5);
        float at = (atan(p.y, p.x) / 6.28318 + 1.0) * arms + uSeed + kink * 0.75;
        float id = mod(floor(at), arms);
        float off = abs(fract(at) - 0.5) * 2.0;
        float reach = mix(0.55, 1.0, h1(id + floor(uSeed))) * grow;
        return mix(reach, 0.2 * grow, pow(off, 0.36)) - r;
      }
      void main(){
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float shut = smoothstep(0.62, 1.0, uT);
        float size = uGrow * (1.0 - shut * shut);
        float hole = burst(p, 10.0, size);
        float aa = fwidth(hole) + 0.004;
        float a = smoothstep(0.0, aa, hole);
        if (a < 0.02) discard;
        float seam = burst(p * 1.5, 10.0, size) - 0.02;
        float heat = clamp(1.0 - uT * 1.5 + uPulse * (0.35 + 0.25 * sin(uTime * 12.6)), 0.0, 1.0);
        vec3 c = mix(vec3(0.60, 0.34, 0.16), vec3(0.24, 0.12, 0.07), smoothstep(0.035, 0.035 + aa, hole));
        vec3 glow = mix(uColor, vec3(1.0, 0.95, 0.78), smoothstep(0.12, 0.12 + aa, seam));
        c = mix(c, glow, smoothstep(0.0, aa * 1.75, seam) * step(0.02, heat) * smoothstep(0.0, 0.25, heat));
        gl_FragColor = vec4(c, a);
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms,
    vertexShader: PRESSED_VERT,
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

/** Two solid blades of wind chasing each other round a disc. `show` thins them
 *  from full (1) to nothing (0). */
export const makeWhirlMaterial = (color: number, turn: number, ways: number[]) => {
  const show = { value: 1 };
  const at = { value: new THREE.Vector3() };

  const mat = new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; uniform float uTurn; uniform float uShow; uniform vec3 uAt;
      varying vec2 vUv; varying vec3 vWorld;
      ${WAYS_GLSL}
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        vec2 out2 = (vWorld.xz - uAt.xy) / uAt.z;
        float left = wayAlong(out2) - length(out2);
        if (left < 0.0) discard;
        float turn = fract((atan(p.y, p.x) / 6.28318 + uTime * 2.1 + uTurn) * 2.0);
        float tail = mix(0.94, 0.34, uShow);
        float lap = clamp((turn - tail) / (1.0 - tail), 0.0, 1.0);
        float wide = 0.29 * sqrt(uShow) * pow(lap, 0.8) * sqrt(smoothstep(1.0, 0.74, lap)) * smoothstep(0.0, 0.16, left);
        float outer = 0.98 - 0.1 * (1.0 - lap);
        float aa = fwidth(r) * 1.3;
        float body = smoothstep(outer - wide - aa, outer - wide, r) * (1.0 - smoothstep(outer - aa, outer, r));
        if (wide < 0.02 || body < 0.02) discard;
        float depth = (outer - r) / wide;
        vec3 c = mix(vec3(1.0, 0.97, 0.86), uColor, smoothstep(0.45, 0.5, depth));
        c = mix(c, uColor * 0.62, smoothstep(0.84, 0.89, depth));
        gl_FragColor = vec4(c, body);
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uShow: show,
      uAt: at,
      uTime: CLOCK,
      uTurn: { value: turn },
      uWays: { value: ways },
    },
    vertexShader: FLAT_VERT.replace(
      "varying vec2 vUv;",
      "varying vec2 vUv; varying vec3 vWorld;",
    ).replace("vUv = uv;", "vUv = uv; vWorld = (modelMatrix * vec4(position, 1.0)).xyz;"),
  });

  return Object.assign(mat, {
    at: (x: number, y: number, reach: number) => {
      at.value.set(x, y, reach);
    },
    show: (amount: number) => {
      show.value = Math.max(0, amount);
    },
  });
};

/** Six chunky dashes turning under a hero who carries a buff. */
export const makeBuffRingMaterial = (color: number) =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; uniform float uAlpha;
      varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float lap = abs(fract((atan(p.y, p.x) / 6.28318 + uTime * 0.12) * 6.0) - 0.5) * 2.0;
        float d = max(abs(r - 0.86) - 0.09 * uAlpha, (lap - 0.62) * 0.5 * r);
        float aa = fwidth(d) + 0.003;
        float body = 1.0 - smoothstep(-aa, 0.0, d);
        if (body < 0.02) discard;
        gl_FragColor = vec4(mix(uColor * 0.6, mix(uColor, vec3(1.0), 0.45), smoothstep(-0.03, -0.03 - aa, d)), body);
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
