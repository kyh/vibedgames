import * as THREE from "three";
import { SUN_GLSL } from "./sun.ts";

const VERT = `
varying vec2 vP;
varying vec3 vAt;
void main() {
  vP = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vec4 lifted = projectionMatrix * (mv + vec4(0.0, 0.0, 0.32, 0.0));
  gl_Position.z = lifted.z / lifted.w * gl_Position.w;
}`;

const FRAG = `
uniform float uTime;
uniform float uGrown;
uniform float uFade;
uniform float uSeed;
varying vec2 vP;
varying vec3 vAt;

vec2 hash2(vec2 p) {
  vec2 q = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(q + uSeed) * 43758.5453);
}

// Fat bubbles that swell and pop, each on its own clock, as a height.
float bubbles(vec2 p) {
  vec2 cell = floor(p);
  float best = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = cell + vec2(float(i), float(j));
      vec2 h = hash2(id);
      float beat = fract(uTime * (0.35 + h.x * 0.45) + h.y);
      float size = (0.12 + 0.24 * h.y) * smoothstep(0.0, 0.55, beat) * step(beat, 0.9);
      vec2 d = p - id - 0.2 - 0.6 * h;
      float r = length(d);
      best = max(best, sqrt(max(0.0, size * size - r * r)));
    }
  }
  return best;
}

void main() {
  // Goo stops at the lip of a cliff, like the paint of a danger ring.
  vec3 lie = normalize(cross(dFdx(vAt), dFdy(vAt)));
  float r = length(vP);
  float a = atan(vP.y, vP.x);
  float lobes = 0.05 * sin(a * 5.0 + uSeed + uTime * 0.7) + 0.035 * sin(a * 9.0 - uSeed * 2.0 - uTime * 0.9);
  float edge = (0.92 + lobes) * uGrown * uFade;
  float aa = fwidth(r) + 0.004;
  float body = 1.0 - smoothstep(edge - aa, edge, r);
  if (body < 0.02 || abs(lie.y) < 0.6) discard;
  float swirl = sin(a * 2.0 + r * 7.0 - uTime * 1.6 + 0.8 * sin(a * 3.0 + uTime));
  vec3 deep = vec3(0.0, 0.13, 0.12);
  vec3 goo = vec3(0.02, 0.42, 0.24);
  vec3 pale = vec3(0.3, 0.9, 0.3);
  float dome = bubbles(vP * 3.4);
  float brim = sqrt(clamp((edge - r) / 0.13, 0.0, 1.0));

  // The goo stands proud of the grass: lit as a wet skin over its own height.
  float high = brim * 0.34 + dome * 1.5 + swirl * 0.05;
  vec3 px = dFdx(vAt);
  vec3 py = dFdy(vAt);
  vec3 up = lie * sign(lie.y);
  vec3 r1 = cross(py, up);
  vec3 r2 = cross(up, px);
  float det = dot(px, r1);
  vec3 slope = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
  vec3 n = normalize(abs(det) * up - slope);
  vec3 eye = normalize(cameraPosition - vAt);
  float sun = clamp(dot(n, SUN_AT) * 0.75 + 0.3, 0.0, 1.0);
  sun *= mix(0.35, 1.0, smoothstep(0.02, 0.1, edge - r));
  float wet = pow(max(0.0, dot(n, normalize(SUN_AT + eye))), 70.0);
  float skin = pow(1.0 - max(0.0, dot(n, eye)), 3.0);
  vec3 col = mix(deep, mix(goo, pale, 0.35 + 0.35 * swirl), sun);
  col = mix(col, pale * 1.15, smoothstep(0.05, 0.3, dome) * 0.45);
  col = mix(col, vec3(0.7, 0.95, 0.8), skin * 0.14) + vec3(1.0, 1.0, 0.85) * wet * 1.3;
  gl_FragColor = vec4(col, body);
}`.replaceAll("SUN_AT", SUN_GLSL);

export type BrewPoolMaterial = ReturnType<typeof createBrewPoolMaterial>;

/** A puddle of thick green goo: solid colour bands, a dark rim, fat bubbles. */
export const createBrewPoolMaterial = (clock: { value: number }) => {
  const uniforms = {
    uFade: { value: 1 },
    uGrown: { value: 0 },
    uSeed: { value: Math.random() * 6 },
    uTime: clock,
  };

  const mat = new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms,
    vertexShader: VERT,
  });

  return Object.assign(mat, {
    sync: (grown: number, fade: number) => {
      uniforms.uGrown.value = grown;
      uniforms.uFade.value = fade;
    },
  });
};
