import * as THREE from "three";
import { hash2 } from "../../data/hash.ts";

const SIZE = 256;

const wrap = (v: number) => ((v % SIZE) + SIZE) % SIZE;

const dabField = (
  count: number,
  seed: number,
  dab: { long: number; wide: number; vary: number; pointed: boolean },
) => {
  const h = new Float32Array(SIZE * SIZE);

  for (let n = 0; n < count; n += 1) {
    const cx = hash2(n, seed) * SIZE;
    const cy = hash2(n, seed + 1) * SIZE;
    const a = hash2(n, seed + 2) * Math.PI * 2;
    const k = 1 - dab.vary + hash2(n, seed + 3) * dab.vary * 2;
    const long = dab.long * k;
    const wide = dab.wide * k;
    const reach = Math.ceil(Math.max(long, wide));
    const base = (n / count) * 0.55;
    const ca = Math.cos(a);
    const sa = Math.sin(a);

    for (let y = -reach; y <= reach; y += 1) {
      for (let x = -reach; x <= reach; x += 1) {
        const u = (x * ca + y * sa) / long;
        const taper = dab.pointed ? Math.max(0.05, 1 - Math.max(0, u) * 0.85) : 1;
        const v = (-x * sa + y * ca) / (wide * taper);
        const d = u * u + v * v;

        if (d >= 1) {
          continue;
        }

        const at = wrap(Math.floor(cy) + y) * SIZE + wrap(Math.floor(cx) + x);
        const ridge = dab.pointed ? 0.1 * (1 - Math.min(1, Math.abs(v) * 5)) : 0;
        h[at] = base + 0.45 * Math.sqrt(1 - d) - ridge;
      }
    }
  }

  return h;
};

const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

const reliefTexture = (h: Float32Array, strength: number) => {
  const data = new Uint8Array(SIZE * SIZE * 4);

  const read = (x: number, y: number) => h[wrap(y) * SIZE + wrap(x)] ?? 0;

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const i = (y * SIZE + x) * 4;
      data[i] = byte(0.5 + (read(x - 1, y) - read(x + 1, y)) * strength);
      data[i + 1] = byte(0.5 + (read(x, y - 1) - read(x, y + 1)) * strength);
      data[i + 2] = byte(read(x, y));
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  return tex;
};

const cloudTexture = () => {
  const data = new Uint8Array(SIZE * SIZE * 4);

  const octave = (x: number, y: number, cells: number, seed: number) => {
    const fx = (x / SIZE) * cells;
    const fy = (y / SIZE) * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const u = fx - ix;
    const v = fy - iy;
    const su = u * u * (3 - 2 * u);
    const sv = v * v * (3 - 2 * v);
    const n = (i: number, j: number) => hash2((i % cells) + seed, (j % cells) + seed * 7);
    const top = n(ix, iy) * (1 - su) + n(ix + 1, iy) * su;
    const low = n(ix, iy + 1) * (1 - su) + n(ix + 1, iy + 1) * su;

    return top * (1 - sv) + low * sv;
  };

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const i = (y * SIZE + x) * 4;

      const soft =
        octave(x, y, 4, 3) * 0.6 + octave(x, y, 8, 5) * 0.28 + octave(x, y, 16, 9) * 0.12;

      const fine = octave(x, y, 16, 11) * 0.6 + octave(x, y, 32, 13) * 0.4;
      data[i] = Math.round(soft * 255);
      data[i + 1] = Math.round(fine * 255);
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;

  return tex;
};

let shared: { stroke: THREE.Texture; leaf: THREE.Texture; cloud: THREE.Texture } | null = null;

/** Built once per page: every forest shares them. */
export const clayTextures = () => {
  shared ??= {
    cloud: cloudTexture(),
    leaf: reliefTexture(dabField(620, 31, { long: 19, pointed: true, vary: 0.25, wide: 10 }), 1.5),
    stroke: reliefTexture(dabField(900, 7, { long: 26, pointed: false, vary: 0.45, wide: 7 }), 1.1),
  };

  return shared;
};

/** Uniforms every forest material reads; written once a frame. */
export const FOREST_TIME = { value: 0 };
/** How far the forest steps back for a fight, 0 to 1. */

export const HUSH = { value: 0 };
export const HERO_AT = { value: new THREE.Vector3(0, 1, 0) };
export const HERO_SHOWN = { value: 0 };

/** Where the other heroes stand (xyz), and whether each is in sight (w). */
export const OTHERS_AT = { value: Array.from({ length: 5 }, () => new THREE.Vector4()) };

/** The land, plants and water go darker, cooler and greyer; bodies and effects don't. */
export const HUSH_GLSL = `
  float hushed = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
  outgoingLight = mix(outgoingLight, mix(vec3(hushed), outgoingLight, 0.72) * vec3(0.76, 0.8, 0.88), uHush);
`;

interface ClayLook {
  /** Which relief is pressed into it, how large a repeat (world units), how deep. */
  relief: "stroke" | "leaf";
  size: number;
  depth: number;
  /** How far the relief's dips darken the colour. */
  pits: number;
  /** Large soft colour drift across the world, 0–1. */
  drift?: number;
  /** Sway in the wind: metres at one metre up. */
  sway?: number;
  /** Dither out of the way when between the camera and the hero. */
  fade?: boolean;
  /** Light leaking through leaves from behind. */
  glow?: number;
}

const WORLD_VARYING = "varying vec3 vClayWorld;\nvarying vec3 vClayNormal;\n";

const SWAY = `
#ifdef CLAY_SWAY
  vec3 swayAt = vec3(0.0);
  #ifdef USE_INSTANCING
    swayAt = instanceMatrix[3].xyz;
  #endif
  float swayK = CLAY_SWAY * max(0.0, transformed.y);
  float gust = 0.6 + 0.4 * sin(uTime * 0.5 + swayAt.x * 0.09 + swayAt.z * 0.05);
  transformed.x += sin(uTime * 1.7 + swayAt.x * 0.7 + swayAt.z * 0.4 + transformed.y) * swayK * gust;
  transformed.z += cos(uTime * 1.3 + swayAt.z * 0.8) * swayK * gust * 0.6;
#endif
`;

const WORLD_OUT = `
  vec4 clayAt = vec4(transformed, 1.0);
  vec3 clayN = objectNormal;
  #ifdef USE_INSTANCING
    clayAt = instanceMatrix * clayAt;
    clayN = mat3(instanceMatrix) * clayN;
  #endif
  vClayWorld = (modelMatrix * clayAt).xyz;
  vClayNormal = normalize(mat3(modelMatrix) * clayN);
`;

const FRAGMENT_HEAD = `
uniform sampler2D uRelief;
uniform sampler2D uCloud;
uniform float uTime;
uniform vec3 uHero;
uniform float uHeroShown;
uniform float uHush;
vec3 clayRelief;
vec2 clayUv() {
  vec3 n = abs(normalize(vClayNormal));
  vec3 p = vClayWorld * CLAY_SCALE;
  if (n.y > n.x && n.y > n.z) return p.xz;
  return n.x > n.z ? vec2(p.z, p.y) : vec2(p.x, p.y);
}
float clayCloud(vec3 p) {
  float c = texture2D(uCloud, p.xz * 0.011 + vec2(uTime * 0.0032, uTime * 0.0021)).r;
  return mix(0.62, 1.0, smoothstep(0.4, 0.56, c));
}
`;

/** How much a point stands in the way, 0–1, between the camera and the hero or
 *  against the lens. `rel` is GLSL for the point's place relative to the camera.
 *  Declares `hide`. */
export const inTheWayGlsl = (rel: string) => `
    vec3 toHero = uHero - cameraPosition;
    float far = length(toHero);
    vec3 dir = toHero / far;
    vec3 rel = ${rel};
    float along = dot(rel, dir);
    float off = length(rel - dir * along);
    float wide = mix(1.6, 2.6, clamp(along / far, 0.0, 1.0));
    float hide = smoothstep(wide + 0.6, wide + 0.3, off) * smoothstep(far - 0.6, far - 2.2, along);
    hide = max(hide, smoothstep(6.6, 6.1, length(rel)));
`;

const ditherOut = (rel: string) => `
  if (uHeroShown > 0.5) {
    ${inTheWayGlsl(rel)}
    vec2 cell = floor(mod(gl_FragCoord.xy, 4.0));
    vec2 half2 = floor(cell * 0.5);
    vec2 odd = cell - half2 * 2.0;
    float fine = mod(odd.x * 2.0 + odd.y * 3.0, 4.0);
    float wide4 = mod(half2.x * 2.0 + half2.y * 3.0, 4.0);
    if (hide * 1.02 > (fine * 4.0 + wide4 + 0.5) / 16.0) discard;
  }
`;

const FADE = `
#ifdef CLAY_FADE
  ${ditherOut("vClayWorld - cameraPosition")}
#endif
`;

/** Let a loaded model dither out of the way like the trees do. */
export const standAside = (mat: THREE.MeshStandardMaterial) => {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHero = HERO_AT;
    shader.uniforms.uHeroShown = HERO_SHOWN;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 uHero;\nuniform float uHeroShown;",
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>\n${ditherOut("-vViewPosition * mat3(viewMatrix)")}`,
      );
  };

  mat.customProgramCacheKey = () => "stand-aside";
};

const COLOR = `
  clayRelief = texture2D(uRelief, clayUv()).rgb;
  diffuseColor.rgb *= 1.0 - CLAY_PITS * (1.0 - clayRelief.b);
  #ifdef CLAY_DRIFT
    float drift = texture2D(uCloud, vClayWorld.xz * 0.021 + 0.37).r - 0.5;
    float fleck = texture2D(uCloud, vClayWorld.xz * 0.05).g - 0.5;
    diffuseColor.rgb *= 1.0 + CLAY_DRIFT * (vec3(1.5, 0.75, 0.2) * drift + vec3(0.6) * fleck);
  #endif
`;

const NORMAL = `
  {
    vec2 slope = (clayRelief.rg - 0.5) * 2.0 * CLAY_DEPTH;
    vec3 n = abs(normalize(vClayNormal));
    vec3 bump = n.y > n.x && n.y > n.z ? vec3(slope.x, 0.0, slope.y)
      : (n.x > n.z ? vec3(0.0, slope.y, slope.x) : vec3(slope.x, slope.y, 0.0));
    normal = normalize(normal + mat3(viewMatrix) * bump);
  }
`;

const LIGHT = `
  float clayShade = clayCloud(vClayWorld);
  reflectedLight.directDiffuse *= clayShade;
  reflectedLight.directSpecular *= clayShade;
  #ifdef CLAY_GLOW
    #if NUM_DIR_LIGHTS > 0
      float through = pow(clamp(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.0, 1.0), 2.0);
      reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * through * CLAY_GLOW * clayShade;
    #endif
  #endif
`;

/** Press the clay look into a standard material. */
export const pressClay = (mat: THREE.MeshStandardMaterial, look: ClayLook) => {
  const tex = clayTextures();

  const defines = Object.assign(mat.defines ?? {}, {
    CLAY_DEPTH: look.depth.toFixed(3),
    CLAY_PITS: look.pits.toFixed(3),
    CLAY_SCALE: (1 / look.size).toFixed(4),
  });

  if (look.drift !== undefined) {
    defines.CLAY_DRIFT = look.drift.toFixed(3);
  }

  if (look.sway !== undefined) {
    defines.CLAY_SWAY = look.sway.toFixed(4);
  }

  if (look.fade === true) {
    defines.CLAY_FADE = "";
  }

  if (look.glow !== undefined) {
    defines.CLAY_GLOW = look.glow.toFixed(3);
  }

  mat.defines = defines;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRelief = { value: tex[look.relief] };
    shader.uniforms.uCloud = { value: tex.cloud };
    shader.uniforms.uTime = FOREST_TIME;
    shader.uniforms.uHush = HUSH;
    shader.uniforms.uHero = HERO_AT;
    shader.uniforms.uHeroShown = HERO_SHOWN;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\n${WORLD_VARYING}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${SWAY}\n${WORLD_OUT}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${WORLD_VARYING}${FRAGMENT_HEAD}`)
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>\n${FADE}`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${COLOR}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${NORMAL}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${LIGHT}`)
      .replace("#include <opaque_fragment>", `${HUSH_GLSL}\n#include <opaque_fragment>`);
  };

  mat.customProgramCacheKey = () => "clay";

  return mat;
};

/** A fresh clay material; colours come from vertices and instances. */
export const clay = (
  color: number,
  look: ClayLook,
  more: THREE.MeshStandardMaterialParameters = {},
) =>
  pressClay(
    new THREE.MeshStandardMaterial({
      color,
      envMapIntensity: 0.4,
      metalness: 0,
      roughness: 0.82,
      ...more,
    }),
    look,
  );
