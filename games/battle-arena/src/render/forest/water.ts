import * as THREE from "three";
import { FIELD_N, readField, riverField, smoothField, WATER_Y } from "../../data/terrain.ts";
import { clayTextures, FOREST_TIME, HUSH, HUSH_GLSL } from "./clay.ts";
import { fillPatch } from "./contour.ts";

const HEAD = `
uniform sampler2D uCloud;
uniform float uTime;
uniform float uHush;
varying vec2 vWet;
varying vec3 vAt;
`;

const COLOR = `
  float edge = vWet.x;
  float deep = vWet.y;
  vec2 p = vAt.xz;
  float n1 = texture2D(uCloud, p * 0.06 + vec2(uTime * 0.011, -uTime * 0.008)).g;
  float n2 = texture2D(uCloud, p * 0.075 + vec2(-uTime * 0.009, uTime * 0.012) + 0.4).g;
  float n3 = texture2D(uCloud, p * 0.02 + uTime * 0.002).r;
  vec3 pale = vec3(0.30, 0.86, 0.80);
  vec3 mid = vec3(0.035, 0.52, 0.66);
  vec3 dark = vec3(0.012, 0.20, 0.47);
  float depth = clamp(deep + (n3 - 0.5) * 0.35, 0.0, 1.0);
  vec3 c = mix(pale, mid, smoothstep(0.55, 0.86, edge));
  c = mix(c, dark, smoothstep(0.62, 1.0, depth) * smoothstep(0.8, 1.0, edge));
  float web = 1.0 - smoothstep(0.0, 0.028, abs(n1 - n2));
  c += vec3(0.16, 0.34, 0.34) * web * smoothstep(0.7, 0.95, edge);
  float wob = (n1 - 0.5) * 0.16;
  float rim = 1.0 - smoothstep(0.6, 0.625, edge + wob * 0.6);
  float breath = 0.72 + 0.035 * sin(uTime * 0.9 + n3 * 9.0);
  float line = 1.0 - smoothstep(0.008, 0.02, abs(edge + wob - breath));
  line *= smoothstep(0.38, 0.5, n2);
  float foam = max(rim, line * 0.75);
  c = mix(c, vec3(0.93, 1.0, 0.97), foam);
  diffuseColor = vec4(c, mix(0.78, 0.97, max(foam, smoothstep(0.56, 0.9, edge))));
`;

const NORMAL = `
  {
    vec2 a = texture2D(uCloud, vAt.xz * 0.11 + uTime * 0.013).rg;
    vec2 b = texture2D(uCloud, vAt.zx * 0.13 - uTime * 0.011).rg;
    vec3 ripple = vec3(a.g - b.r, 0.0, a.r - b.g) * mix(0.12, 0.5, smoothstep(46.0, 14.0, length(vViewPosition)));
    normal = normalize(normal + mat3(viewMatrix) * ripple);
  }
`;

const wet = (mat: THREE.MeshStandardMaterial) => {
  const { cloud } = clayTextures();

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCloud = { value: cloud };
    shader.uniforms.uTime = FOREST_TIME;
    shader.uniforms.uHush = HUSH;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec2 aWet;\nvarying vec2 vWet;\nvarying vec3 vAt;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWet = aWet;\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${HEAD}`)
      .replace("#include <color_fragment>", COLOR)
      .replace("#include <normal_fragment_maps>", NORMAL)
      .replace("#include <opaque_fragment>", `${HUSH_GLSL}\n#include <opaque_fragment>`)
      .replace(
        "#include <lights_fragment_end>",
        "#include <lights_fragment_end>\nreflectedLight.directSpecular = 0.17 * reflectedLight.directSpecular / (0.17 + reflectedLight.directSpecular);",
      );
  };

  mat.customProgramCacheKey = () => "forest-water";

  return mat;
};

export const riverMaterial = () =>
  wet(
    new THREE.MeshStandardMaterial({
      envMapIntensity: 0.7,
      metalness: 0,
      roughness: 0.26,
      transparent: true,
    }),
  );

export const riverGeometry = () => {
  const broad = smoothField((t) => t === "river" || t === "bridge", 5);

  const patch = fillPatch(
    riverField,
    0.44,
    (row) => (riverField[row] ?? 0) === 0 && (riverField[row + FIELD_N + 1] ?? 0) === 0,
  );

  const n = patch.points.length / 2;
  const pos = new Float32Array(n * 3);
  const up = new Float32Array(n * 3);
  const at = new Float32Array(n * 2);

  for (let i = 0; i < n; i += 1) {
    const x = patch.points[i * 2] ?? 0;
    const y = patch.points[i * 2 + 1] ?? 0;
    pos.set([x, WATER_Y, y], i * 3);
    up.set([0, 1, 0], i * 3);
    at.set([readField(riverField, x, y), readField(broad, x, y)], i * 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(up, 3));
  geo.setAttribute("aWet", new THREE.BufferAttribute(at, 2));
  geo.setIndex(patch.chunks.flat());

  return geo;
};

/** Falling water: bright streaks sliding down a curved sheet. */
export const fallMaterial = () =>
  new THREE.ShaderMaterial({
    fragmentShader: `
      uniform sampler2D uCloud; uniform float uTime; varying vec2 vUv;
      void main(){
        float a = texture2D(uCloud, vec2(vUv.x * 1.6, vUv.y * 0.22 + uTime * 0.21)).g;
        float b = texture2D(uCloud, vec2(vUv.x * 3.1 + 0.3, vUv.y * 0.35 + uTime * 0.33)).g;
        float s = smoothstep(0.5, 0.62, a * 0.6 + b * 0.4);
        vec3 c = mix(vec3(0.16, 0.62, 0.74), vec3(0.42, 0.86, 0.88), a);
        c = mix(c, vec3(0.94, 1.0, 0.98), s);
        c = mix(c, vec3(0.94, 1.0, 0.98), smoothstep(0.24, 0.0, vUv.y + (a - 0.5) * 0.2));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
    uniforms: { uCloud: { value: clayTextures().cloud }, uTime: FOREST_TIME },
    vertexShader:
      "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  });

export const fallGeometry = (wide: number, high: number) => {
  const geo = new THREE.PlaneGeometry(wide, 1, 10, 10);
  const pos = geo.getAttribute("position");

  for (let i = 0; i < pos.count; i += 1) {
    const t = pos.getY(i) + 0.5;
    const x = pos.getX(i);
    const over = Math.sqrt(Math.max(0, 1 - t));
    pos.setXYZ(i, x * (1 + 0.12 * (1 - t)), t * high, over * 1.5 + Math.cos((x / wide) * 3) * 0.25);
  }

  geo.computeVertexNormals();

  return geo;
};
