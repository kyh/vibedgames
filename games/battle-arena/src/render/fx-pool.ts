import * as THREE from "three";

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

// Fat bubbles that swell and pop, each on its own clock: x = inside, y = glint.
vec2 bubbles(vec2 p) {
  vec2 cell = floor(p);
  vec2 best = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = cell + vec2(float(i), float(j));
      vec2 h = hash2(id);
      float beat = fract(uTime * (0.35 + h.x * 0.45) + h.y);
      float size = (0.12 + 0.24 * h.y) * smoothstep(0.0, 0.55, beat) * step(beat, 0.9);
      vec2 d = p - id - 0.2 - 0.6 * h;
      float r = length(d);
      float aa = fwidth(r) + 0.004;
      best.x = max(best.x, 1.0 - smoothstep(size - aa, size, r));
      best.y = max(best.y, 1.0 - smoothstep(size * 0.3 - aa, size * 0.3, length(d + size * vec2(0.34, -0.36))));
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
  vec3 deep = vec3(0.10, 0.42, 0.16);
  vec3 goo = vec3(0.30, 0.78, 0.22);
  vec3 pale = vec3(0.62, 0.95, 0.32);
  vec3 col = mix(goo, pale, smoothstep(0.42, 0.5, swirl) * 0.7);
  col = mix(deep, col, smoothstep(0.0, aa * 2.0, edge - 0.09 - r));
  float lip = smoothstep(edge - 0.045 - aa, edge - 0.045, r) * step(0.0, vP.y + 0.35 * vP.x);
  col = mix(col, pale, lip * 0.8);
  vec2 bub = bubbles(vP * 3.4);
  col = mix(col, pale * 1.05, bub.x * 0.75);
  col = mix(col, vec3(1.0, 1.0, 0.9), bub.y);
  gl_FragColor = vec4(col, body);
}`;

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
