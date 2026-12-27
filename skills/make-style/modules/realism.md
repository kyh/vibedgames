# `realism.ts`

Copy this file into the project as `src/modules/realism.ts`, unchanged. Values
are set where it is called; `../references/realistic.md` says which and in what order.

```ts
import {
  BackSide,
  type BufferGeometry,
  type Camera,
  Color,
  DataTexture,
  DepthTexture,
  type DirectionalLight,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  UnsignedIntType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

// ---------------------------------------------------------------- detail maps

export interface DetailMaps {
  /** R broad patches, G cracks, B grain, A wear mask. */
  noise: DataTexture;
  /** Tangent-space normals of the same surface. */
  normal: DataTexture;
}

const wrap = (n: number, m: number) => ((n % m) + m) % m;

/** Bake once at load. Every material samples these two textures. */
export const bakeDetail = (size = 512, seed = 7): DetailMaps => {
  const hash = (x: number, y: number, s: number) => {
    let h =
      Math.imul(x, 374_761_393) ^ Math.imul(y, 668_265_263) ^ Math.imul(s + seed, 1_274_126_177);
    h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
    return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
  };
  // Every lattice wraps at `cells`, so the textures tile.
  const value = (u: number, v: number, cells: number, s: number) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const ease = (t: number) => t * t * (3 - 2 * t);
    const fx = ease(x - x0);
    const fy = ease(y - y0);
    const at = (i: number, j: number) => hash(wrap(x0 + i, cells), wrap(y0 + j, cells), s);
    const top = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
    const bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
    return top + (bottom - top) * fy;
  };
  const fbm = (u: number, v: number, cells: number, octaves: number, s: number) => {
    let sum = 0;
    let gain = 0.5;
    let total = 0;
    for (let o = 0; o < octaves; o += 1) {
      sum += gain * value(u, v, cells * 2 ** o, s + o);
      total += gain;
      gain *= 0.5;
    }
    return sum / total;
  };
  // Distance between the two nearest cell points: near 0 on a crack.
  const crack = (u: number, v: number, cells: number, s: number) => {
    const x = u * cells;
    const y = v * cells;
    let near = 9;
    let next = 9;
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const cx = Math.floor(x) + i;
        const cy = Math.floor(y) + j;
        const px = cx + hash(wrap(cx, cells), wrap(cy, cells), s);
        const py = cy + hash(wrap(cx, cells), wrap(cy, cells), s + 1);
        const d = Math.hypot(px - x, py - y);
        if (d < near) {
          next = near;
          near = d;
        } else if (d < next) {
          next = d;
        }
      }
    }
    return next - near;
  };

  const noise = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const contrast = (n: number, k: number) => Math.min(1, Math.max(0, (n - 0.5) * k + 0.5));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const broad = fbm(u, v, 4, 6, 1);
      const grain = fbm(u, v, 64, 2, 20);
      const wear = fbm(u, v, 6, 5, 40);
      // Warp the lookup so cracks wander instead of drawing straight cells.
      const wu = u + (fbm(u, v, 8, 3, 60) - 0.5) * 0.12;
      const wv = v + (fbm(u, v, 8, 3, 70) - 0.5) * 0.12;
      const line = 1 - Math.min(1, crack(wu, wv, 5, 80) / 0.06);
      const i = y * size + x;
      noise[i * 4] = contrast(broad, 2.2) * 255;
      noise[i * 4 + 1] = line * 255;
      noise[i * 4 + 2] = grain * 255;
      noise[i * 4 + 3] = contrast(wear, 2.6) * 255;
      height[i] = broad * 1.0 + grain * 0.1 - line * 0.12;
    }
  }

  const normal = new Uint8Array(size * size * 4);
  const h = (x: number, y: number) => height[wrap(y, size) * size + wrap(x, size)] ?? 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = ((h(x - 1, y) - h(x + 1, y)) * size) / 32;
      const dy = ((h(x, y - 1) - h(x, y + 1)) * size) / 32;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      normal[i] = (dx * inv * 0.5 + 0.5) * 255;
      normal[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
      normal[i + 2] = (inv * 0.5 + 0.5) * 255;
      normal[i + 3] = 255;
    }
  }

  const texture = (data: Uint8Array<ArrayBuffer>) => {
    const t = new DataTexture(data, size, size);
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true; // both stay linear data: never mark them sRGB
    return t;
  };
  return { noise: texture(noise), normal: texture(normal) };
};

// ------------------------------------------------------- one surface injection

export interface Surface {
  /** Metres one tile of the detail maps covers. */
  scale: number;
  /** Two ends of the albedo, dark patches and bleached ones. Leave out to keep the material's own colour and map. */
  palette?: [Color, Color];
  /** "object" for anything that moves, or the pattern swims across it. */
  space?: "object" | "world";
  /** Ground seen from above: one projection instead of three. */
  topOnly?: boolean;
  /** Bump strength. Leave out to keep the material's own normals. */
  normal?: number;
  /** Smoothest and roughest patches. Leave out to keep the material's own roughness. */
  rough?: [number, number];
  /** 0–1: how dark the cracks go. */
  cracks?: number;
  /** Horizontal rock layers, 0–1. */
  strata?: number;
  /** Rust, dirt or bare primer that replaces the base in patches. */
  wear?: { amount: number; color: Color; rough: number };
}

export interface RealismOptions {
  surface?: Surface;
  /** Thin cloth, leaves, ears: the sun shows through. Strength 0.5–1.5. */
  backlight?: { color: Color; strength: number; shadowRange: number };
  /** Bright ripples on whatever sits under this water height. */
  caustics?: { depth: number; level: number; scale: number; strength: number };
  /** Sunlit edge on hero objects. Never on terrain. */
  rim?: { power: number; strength: number };
}

const uniform = <T>(value: T) => ({ value });

/** Shared clock for caustics. Write it once per frame. */
export const realismTime = uniform(0);

const VERTEX_HEAD = /* glsl */ `
varying vec3 vRealPos;
varying vec3 vRealNormal;
#ifdef REAL_OBJECT
  varying mat3 vRealTurn;
#endif
varying vec3 vRealWorld;
`;

const VERTEX_BODY = /* glsl */ `
#include <project_vertex>
{
  vec4 realWorld = vec4(transformed, 1.0);
  vec3 realN = objectNormal;
  #ifdef USE_INSTANCING
    realWorld = instanceMatrix * realWorld;
    realN = mat3(instanceMatrix) * realN;
  #endif
  realWorld = modelMatrix * realWorld;
  vRealWorld = realWorld.xyz;
  #ifdef REAL_OBJECT
    // Metres in the object's own frame: rides along, ignores its scale.
    mat3 turn = mat3(modelViewMatrix);
    #ifdef USE_INSTANCING
      turn = turn * mat3(instanceMatrix);
    #endif
    vec3 size = vec3(length(turn[0]), length(turn[1]), length(turn[2]));
    vRealPos = position * size;
    vRealNormal = objectNormal / size;
    vRealTurn = mat3(turn[0] / size.x, turn[1] / size.y, turn[2] / size.z);
  #else
    vRealPos = vRealWorld;
    vRealNormal = mat3(modelMatrix) * realN;
  #endif
}
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vRealPos;
varying vec3 vRealNormal;
#ifdef REAL_OBJECT
  varying mat3 vRealTurn;
#endif
varying vec3 vRealWorld;
uniform sampler2D uRealNoise;
uniform sampler2D uRealNormal;
uniform vec3 uRealLow, uRealHigh, uRealWearColor;
uniform vec4 uRealShape; // 1/scale, normal strength, crack darkness, strata
uniform vec2 uRealRough;
uniform vec2 uRealWear;  // amount, roughness
uniform vec3 uRealBackColor;
uniform vec2 uRealBack;  // strength, shadow offset
uniform vec4 uRealCaustic; // level, scale, strength, depth
uniform vec2 uRealRim;   // power, strength
uniform float uRealTime;

vec3 realBlend;
vec4 realSample(sampler2D map, vec3 p) {
  #ifdef REAL_TOP
    return texture2D(map, p.xz);
  #else
    return texture2D(map, p.zy) * realBlend.x + texture2D(map, p.xz) * realBlend.y + texture2D(map, p.xy) * realBlend.z;
  #endif
}
// Each projection's slope points back along the two axes it was sampled on.
vec3 realSlope(vec3 p, out float len) {
  vec3 y = texture2D(uRealNormal, p.xz).xyz * 2.0 - 1.0;
  #ifdef REAL_TOP
    len = length(y);
    return vec3(y.x, 0.0, y.y);
  #else
    vec3 x = texture2D(uRealNormal, p.zy).xyz * 2.0 - 1.0;
    vec3 z = texture2D(uRealNormal, p.xy).xyz * 2.0 - 1.0;
    len = dot(vec3(length(x), length(y), length(z)), realBlend);
    return vec3(0.0, x.y, x.x) * realBlend.x + vec3(y.x, 0.0, y.y) * realBlend.y + vec3(z.x, z.y, 0.0) * realBlend.z;
  #endif
}
`;

const FRAGMENT_COLOR = /* glsl */ `
#include <color_fragment>
#ifdef REAL_SURFACE
  vec3 realN = normalize(vRealNormal);
  realBlend = pow(abs(realN), vec3(4.0));
  realBlend /= realBlend.x + realBlend.y + realBlend.z;
  vec3 realP = vRealPos * uRealShape.x;
  // A second read at an unrelated scale hides the repeat.
  vec4 realNear = realSample(uRealNoise, realP);
  vec4 realFar = realSample(uRealNoise, realP * 0.137 + 0.31);
  float realTone = realNear.r * 0.45 + realFar.r * 0.55;
  if (uRealShape.w > 0.0) {
    float band = texture2D(uRealNoise, vec2(realFar.r * 0.06, realP.y * 0.9 + realFar.r * 0.05)).r;
    realTone = mix(realTone, band, uRealShape.w);
  }
  #ifdef REAL_PALETTE
    vec3 realAlbedo = mix(uRealLow, uRealHigh, realTone);
  #else
    vec3 realAlbedo = diffuseColor.rgb * (0.7 + 0.6 * realTone);
  #endif
  realAlbedo *= 0.82 + 0.36 * realNear.b;
  realAlbedo *= 1.0 - uRealShape.z * realNear.g * (0.35 + 0.65 * realFar.a);
  #ifdef REAL_WEAR
  float realWorn = smoothstep(1.0 - uRealWear.x, 1.12 - uRealWear.x, realNear.a * 0.7 + realFar.b * 0.3 + realNear.g * 0.1);
  realAlbedo = mix(realAlbedo, uRealWearColor * (0.6 + 0.8 * realNear.b), realWorn);
  #endif
  diffuseColor.rgb = realAlbedo;
  #ifdef REAL_BUMP
    float realNormalLength;
    float realFarLength;
    vec3 realBump = realSlope(realP, realNormalLength) + 0.6 * realSlope(realP * 0.137 + 0.31, realFarLength);
  #endif
#endif
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
#ifdef REAL_SURFACE
  #ifdef REAL_ROUGH
  roughnessFactor = mix(uRealRough.x, uRealRough.y, clamp(realNear.b * 0.5 + realFar.a * 0.7 - 0.1, 0.0, 1.0));
  #endif
  #ifdef REAL_WEAR
  roughnessFactor = mix(roughnessFactor, uRealWear.y, realWorn);
  #endif
  #ifdef REAL_BUMP
  // Mips shorten averaged normals. Turn the lost bumps into roughness so distance never sparkles.
  roughnessFactor = min(1.0, sqrt(roughnessFactor * roughnessFactor + max(0.0, 1.0 - realNormalLength) * uRealShape.y));
  #endif
#endif
`;

const FRAGMENT_METALNESS = /* glsl */ `
#include <metalnessmap_fragment>
#ifdef REAL_WEAR
  metalnessFactor *= 1.0 - realWorn;
#endif
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#ifdef REAL_BUMP
  vec3 realBent = normalize(realN + realBump * uRealShape.y);
  #ifdef REAL_OBJECT
    normal = normalize(vRealTurn * realBent) * faceDirection;
  #else
    normal = normalize((viewMatrix * vec4(realBent, 0.0)).xyz) * faceDirection;
  #endif
#endif
`;

// After this chunk `directLight` still holds the last directional light, shadow applied.
const FRAGMENT_LIGHTS = /* glsl */ `
#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
  #ifdef REAL_BACKLIGHT
  {
    vec3 sun = directionalLights[0].color;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      // Cloth sits in its own shadow. Read the map a little nearer the sun.
      DirectionalLightShadow s = directionalLightShadows[0];
      sun *= getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias - uRealBack.y, s.shadowRadius, vDirectionalShadowCoord[0]);
    #endif
    float through = saturate(dot(-geometryNormal, directionalLights[0].direction));
    float toward = pow(saturate(dot(geometryViewDir, -directionalLights[0].direction)), 4.0);
    reflectedLight.directDiffuse += sun * uRealBackColor * RECIPROCAL_PI * uRealBack.x * (through * 0.7 + toward * 0.9);
  }
  #endif
  #ifdef REAL_CAUSTICS
  {
    float under = uRealCaustic.x - vRealWorld.y;
    if (under > 0.0) {
      vec2 p = vRealWorld.xz / uRealCaustic.y;
      // Two crack nets sliding apart: only where they cross is it bright.
      float a = texture2D(uRealNoise, p + vec2(uRealTime * 0.021, uRealTime * 0.013)).g;
      float b = texture2D(uRealNoise, p * 0.83 - vec2(uRealTime * 0.017, uRealTime * 0.023) + 0.5).g;
      float net = pow(max(a, b), 1.5) * 0.6 + a * b * 3.0;
      float fade = smoothstep(0.0, 0.12, under) * exp(-under / uRealCaustic.w);
      reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * net * fade * uRealCaustic.z * saturate(geometryNormal.y + 1.0);
    }
  }
  #endif
  #ifdef REAL_RIM
  {
    float edge = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), uRealRim.x);
    float facing = saturate(dot(geometryNormal, directionalLights[0].direction) * 0.6 + 0.4);
    reflectedLight.directSpecular += directionalLights[0].color * edge * facing * uRealRim.y;
  }
  #endif
#endif
`;

/** Adds any of the surface passes to a stock material and keeps its PBR lighting. */
export const makeReal = <M extends MeshStandardMaterial>(
  material: M,
  maps: DetailMaps,
  { surface, backlight, caustics, rim }: RealismOptions,
): M => {
  const u = {
    uRealBack: uniform(
      new Vector2(backlight?.strength ?? 0, 0.5 / (backlight?.shadowRange ?? 100)),
    ),
    uRealBackColor: uniform(backlight?.color ?? new Color(0)),
    uRealCaustic: uniform([
      caustics?.level ?? 0,
      caustics?.scale ?? 1,
      caustics?.strength ?? 0,
      caustics?.depth ?? 1,
    ]),
    uRealHigh: uniform(surface?.palette?.[1] ?? new Color(1, 1, 1)),
    uRealLow: uniform(surface?.palette?.[0] ?? new Color(1, 1, 1)),
    uRealNoise: uniform(maps.noise),
    uRealNormal: uniform(maps.normal),
    uRealRim: uniform(new Vector2(rim?.power ?? 3, rim?.strength ?? 0)),
    uRealRough: uniform(new Vector2(...(surface?.rough ?? [0.7, 0.95]))),
    uRealShape: uniform([
      1 / (surface?.scale ?? 1),
      surface?.normal ?? 0,
      surface?.cracks ?? 0,
      surface?.strata ?? 0,
    ]),
    uRealTime: realismTime,
    uRealWear: uniform(new Vector2(surface?.wear?.amount ?? 0, surface?.wear?.rough ?? 0.9)),
    uRealWearColor: uniform(surface?.wear?.color ?? new Color(0)),
  };
  const flags = [
    surface && "REAL_SURFACE",
    surface?.space === "object" && "REAL_OBJECT",
    surface?.topOnly && "REAL_TOP",
    surface?.palette && "REAL_PALETTE",
    surface?.normal && "REAL_BUMP",
    surface?.rough && "REAL_ROUGH",
    surface?.wear && "REAL_WEAR",
    backlight && "REAL_BACKLIGHT",
    caustics && "REAL_CAUSTICS",
    rim && "REAL_RIM",
  ].filter((flag) => typeof flag === "string");
  const defines = flags.map((flag) => `#define ${flag}\n`).join("");

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader =
      defines + VERTEX_HEAD + shader.vertexShader.replace("#include <project_vertex>", VERTEX_BODY);
    shader.fragmentShader =
      defines +
      shader.fragmentShader
        .replace("void main() {", `${FRAGMENT_HEAD}\nvoid main() {`)
        .replace("#include <color_fragment>", FRAGMENT_COLOR)
        .replace("#include <roughnessmap_fragment>", FRAGMENT_ROUGHNESS)
        .replace("#include <metalnessmap_fragment>", FRAGMENT_METALNESS)
        .replace("#include <normal_fragment_maps>", FRAGMENT_NORMAL)
        .replace("#include <lights_fragment_begin>", FRAGMENT_LIGHTS);
  };
  material.customProgramCacheKey = () => `real:${flags.join(",")}`;
  material.needsUpdate = true;
  return material;
};

// ------------------------------------------------------------- sun, sky, bounce

export interface SkyLook {
  ground: Color;
  horizon: Color;
  /** Scene-linear colour of the glow around the sun. */
  sun: Color;
  zenith: Color;
}

/** A dome in scene-linear light, and the same sky as the scene's environment map. */
export const makeSky = (
  renderer: WebGLRenderer,
  scene: Scene,
  toSun: Vector3,
  look: SkyLook,
  radius = 900,
) => {
  const disc = uniform(1);
  const material = new ShaderMaterial({
    depthWrite: false,
    fog: false,
    side: BackSide,
    uniforms: {
      uDisc: disc,
      uGround: uniform(look.ground),
      uHorizon: uniform(look.horizon),
      uSun: uniform(look.sun),
      uToSun: uniform(toSun.clone().normalize()),
      uZenith: uniform(look.zenith),
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uGround, uHorizon, uSun, uToSun, uZenith;
      uniform float uDisc;
      void main() {
        vec3 dir = normalize(vDir);
        float d = saturate(dot(dir, uToSun));
        vec3 sky = mix(uHorizon, uZenith, pow(saturate(dir.y), 0.55));
        sky += uSun * (pow(d, 6.0) * 0.10 + pow(d, 60.0) * 0.35 + smoothstep(0.9994, 0.9998, d) * 12.0 * uDisc);
        gl_FragColor = vec4(mix(sky, uGround, smoothstep(0.0, -0.06, dir.y)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.fragmentShader = `#include <common>\n${material.fragmentShader}`;
  const dome = new Mesh(new SphereGeometry(radius, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  const envScene = new Scene();
  envScene.add(dome);
  // The light already is the sun. A disc in the map too would light everything twice.
  disc.value = 0;
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0, 1, radius * 2).texture;
  pmrem.dispose();
  disc.value = 1;
  scene.add(dome);
  return dome;
};

/** One tight shadow map that follows the player in whole texels, so edges never crawl. */
export const fitSunShadow = (
  sun: DirectionalLight,
  { depth = 160, map = 2048, softness = 3, width = 60 } = {},
) => {
  const cam = sun.shadow.camera;
  cam.left = -width / 2;
  cam.right = width / 2;
  cam.top = width / 2;
  cam.bottom = -width / 2;
  cam.near = 1;
  cam.far = depth;
  cam.updateProjectionMatrix();
  sun.castShadow = true;
  sun.shadow.mapSize.set(map, map);
  sun.shadow.radius = softness;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = (width / map) * 1.5;

  const texel = width / map;
  const toSun = sun.position.clone().sub(sun.target.position).normalize();
  const right = new Vector3(0, 1, 0).cross(toSun).normalize();
  const up = toSun.clone().cross(right);
  const at = new Vector3();
  return (focus: Vector3) => {
    const r = Math.round(focus.dot(right) / texel) * texel;
    const v = Math.round(focus.dot(up) / texel) * texel;
    at.copy(right)
      .multiplyScalar(r)
      .addScaledVector(up, v)
      .addScaledVector(toSun, focus.dot(toSun));
    sun.target.position.copy(at);
    sun.position.copy(at).addScaledVector(toSun, depth / 2);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  };
};

// ----------------------------------------------------------------------- water

/** Mirror that fades to clear when you look straight down, so the bed shows. */
export const makeWater = (
  geometry: BufferGeometry,
  maps: DetailMaps,
  { deep = new Color(0.02, 0.05, 0.05), height = 512, ripple = 0.02, width = 512 } = {},
) => {
  const water = new Reflector(geometry, {
    clipBias: 0.003,
    color: 0xff_ff_ff,
    textureHeight: height,
    textureWidth: width,
    shader: {
      name: "RealWater",
      uniforms: {
        color: uniform(null),
        tDiffuse: uniform(null),
        textureMatrix: uniform(null),
        uDeep: uniform(deep),
        uNormal: uniform(null),
        uRipple: uniform(ripple),
        uTime: uniform(0),
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vMirror;
        varying vec3 vWorld;
        void main() {
          vMirror = textureMatrix * vec4(position, 1.0);
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, uNormal;
        uniform vec3 color, uDeep;
        uniform float uRipple, uTime;
        varying vec4 vMirror;
        varying vec3 vWorld;
        void main() {
          vec2 a = texture2D(uNormal, vWorld.xz * 0.11 + uTime * vec2(0.020, 0.013)).xy - 0.5;
          vec2 b = texture2D(uNormal, vWorld.xz * 0.27 - uTime * vec2(0.017, 0.024)).xy - 0.5;
          vec2 slope = a + b;
          vec3 toEye = normalize(cameraPosition - vWorld);
          vec3 n = normalize(vec3(slope.x * 0.2, 1.0, slope.y * 0.2));
          float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, toEye), 0.0), 5.0);
          vec2 uv = vMirror.xy / vMirror.w + slope * uRipple;
          vec3 mirror = min(texture2D(tDiffuse, uv).rgb, vec3(16.0)) * color;
          // Premultiplied: reflection adds on top, the water's own tint dims what is below.
          float murk = 0.35;
          gl_FragColor = vec4(mirror * fresnel + uDeep * murk * (1.0 - fresnel), 1.0 - (1.0 - fresnel) * (1.0 - murk));
        }`,
    },
  });
  const { material } = water;
  if (!(material instanceof ShaderMaterial)) {
    throw new TypeError("Reflector changed: expected a ShaderMaterial");
  }
  // Reflector clones the uniforms, and a cloned texture never uploads: assign them here.
  Object.assign(material.uniforms, { uNormal: uniform(maps.normal), uTime: realismTime });
  material.transparent = true;
  material.premultipliedAlpha = true;
  material.depthWrite = false;
  water.rotation.x = -Math.PI / 2;
  return water;
};

// ------------------------------------------------------------------- the frame

const FULL_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Renders the scene once, multisampled and HDR, and keeps the depth for the passes after it. */
class ScenePass extends Pass {
  readonly depth = new DepthTexture(1, 1, UnsignedIntType);
  readonly target: WebGLRenderTarget;
  private readonly camera: Camera;
  private readonly quad: FullScreenQuad;
  private readonly scene: Scene;

  constructor(scene: Scene, camera: Camera, samples: number) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.target = new WebGLRenderTarget(1, 1, {
      depthTexture: this.depth,
      samples,
      type: HalfFloatType,
    });
    this.quad = new FullScreenQuad(
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        // One NaN or runaway glint would spread through bloom as a black or white block.
        fragmentShader: /* glsl */ `
          uniform sampler2D tScene; varying vec2 vUv;
          void main() { gl_FragColor = vec4(clamp(texture2D(tScene, vUv).rgb, 0.0, 64.0), 1.0); }`,
        uniforms: { tScene: uniform(this.target.texture) },
        vertexShader: FULL_VERTEX,
      }),
    );
  }

  override setSize(width: number, height: number) {
    this.target.setSize(width, height);
  }

  override render(renderer: WebGLRenderer, _write: WebGLRenderTarget, read: WebGLRenderTarget) {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(read);
    this.quad.render(renderer);
  }

  override dispose() {
    this.target.dispose();
    this.quad.dispose();
  }
}

export interface FogLook {
  /** Height the dust thins out over, metres. */
  falloff: number;
  /** Fog per metre at the base height. */
  density: number;
  base: number;
  sky: Color;
  /** How strongly the sun lights the dust. */
  sun: number;
  far: number;
}

/** Dust the sun shines through: a half-size march that reads the sun's own shadow map. */
class SunFogPass extends Pass {
  readonly uniforms = {
    tDepth: uniform<DepthTexture | null>(null),
    tFog: uniform<WebGLRenderTarget["texture"] | null>(null),
    tScene: uniform<WebGLRenderTarget["texture"] | null>(null),
    tShadow: uniform<DepthTexture | null>(null),
    uBase: uniform(0),
    uDensity: uniform(0.01),
    uEye: uniform(new Vector3()),
    uFalloff: uniform(10),
    uFar: uniform(300),
    uFromClip: uniform(new Matrix4()),
    uLow: uniform(new Vector2(1, 1)),
    uNearFar: uniform(new Vector2()),
    uShadowMatrix: uniform(new Matrix4()),
    uShadowed: uniform(false),
    uSky: uniform(new Color()),
    uSun: uniform(new Color()),
    uToSun: uniform(new Vector3()),
  };
  look: FogLook;
  private readonly camera: PerspectiveCamera;
  private readonly sun: DirectionalLight;
  private readonly low = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
  private readonly march: FullScreenQuad;
  private readonly mix: FullScreenQuad;

  constructor(
    camera: PerspectiveCamera,
    sun: DirectionalLight,
    depth: DepthTexture,
    look: FogLook,
    steps: number,
  ) {
    super();
    this.camera = camera;
    this.sun = sun;
    this.look = look;
    this.uniforms.tDepth.value = depth;
    this.uniforms.tFog.value = this.low.texture;
    this.march = new FullScreenQuad(
      new ShaderMaterial({
        defines: { STEPS: steps },
        depthTest: false,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: FULL_VERTEX,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D tDepth;
          uniform sampler2DShadow tShadow;
          uniform mat4 uFromClip, uShadowMatrix;
          uniform bool uShadowed;
          uniform vec3 uEye, uToSun, uSun, uSky;
          uniform float uDensity, uFalloff, uBase, uFar;
          float lit(vec3 p) {
            if (!uShadowed) return 1.0;
            vec3 s = (uShadowMatrix * vec4(p, 1.0)).xyz;
            if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
            return texture(tShadow, vec3(s.xy, s.z - 0.001));
          }
          void main() {
            vec4 end = uFromClip * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0);
            vec3 ray = end.xyz / end.w - uEye;
            float reach = min(length(ray), uFar);
            ray = normalize(ray);
            float c = dot(ray, uToSun);
            // Forward scattering: dust glows toward the sun, not away from it.
            float phase = 0.25 + 0.85 * pow(max(0.0, c * 0.5 + 0.5), 6.0) + 0.6 * pow(max(0.0, c), 40.0);
            float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            float seen = 1.0;
            float last = 0.0;
            vec3 glow = vec3(0.0);
            for (int i = 0; i < STEPS; i++) {
              // Squared spacing: most samples near the eye, where shafts are read.
              float t = (float(i) + jitter) / float(STEPS);
              float next = (float(i) + 1.0) / float(STEPS);
              float to = reach * next * next;
              vec3 p = uEye + ray * reach * t * t;
              float d = uDensity * exp(-max(0.0, p.y - uBase) / uFalloff);
              float keep = exp(-d * (to - last));
              glow += seen * (1.0 - keep) * (uSun * phase * lit(p) + uSky);
              seen *= keep;
              last = to;
            }
            gl_FragColor = vec4(glow, seen);
          }`,
      }),
    );
    this.mix = new FullScreenQuad(
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: FULL_VERTEX,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D tScene, tFog, tDepth;
          uniform vec2 uLow, uNearFar;
          float metres(vec2 uv) {
            float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
            return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
          }
          void main() {
            // Average the small fog texels that lie at this pixel's depth, so it never bleeds over an edge.
            float here = metres(vUv);
            vec2 cell = floor(vUv * uLow - 0.5) + 0.5;
            vec4 fog = vec4(0.0);
            float total = 0.0;
            for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
              vec2 uv = (cell + vec2(x, y)) / uLow;
              vec2 off = (uv - vUv) * uLow;
              float w = exp(-dot(off, off) * 0.5) / (0.02 + abs(metres(uv) - here) / here);
              fog += texture2D(tFog, uv) * w;
              total += w;
            }
            fog /= total;
            gl_FragColor = vec4(texture2D(tScene, vUv).rgb * fog.a + fog.rgb, 1.0);
          }`,
      }),
    );
  }

  override setSize(width: number, height: number) {
    this.low.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    this.uniforms.uLow.value.set(this.low.width, this.low.height);
  }

  override render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget) {
    const u = this.uniforms;
    const { camera, look, sun } = this;
    u.tScene.value = read.texture;
    // three keeps the last map after shadows are switched off. Don't cut shafts from a stale one.
    const map = renderer.shadowMap.enabled && sun.castShadow ? sun.shadow.map : null;
    u.tShadow.value = map?.depthTexture ?? null;
    u.uShadowed.value = u.tShadow.value !== null;
    u.uBase.value = look.base;
    u.uDensity.value = look.density;
    u.uFalloff.value = look.falloff;
    u.uFar.value = look.far;
    u.uSky.value.copy(look.sky);
    u.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * look.sun);
    u.uToSun.value.copy(sun.position).sub(sun.target.position).normalize();
    u.uShadowMatrix.value.copy(sun.shadow.matrix);
    u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    u.uFromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.uNearFar.value.set(camera.near, camera.far);
    renderer.setRenderTarget(this.low);
    this.march.render(renderer);
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.mix.render(renderer);
  }

  override dispose() {
    this.low.dispose();
    this.march.dispose();
    this.mix.dispose();
  }
}

/** Scene → AO → fog → bloom → tone map, in the one order that works. */
export const makeFrame = (
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  sun: DirectionalLight,
  fogLook: FogLook,
  { fogSteps = 16, samples = 4 } = {},
) => {
  const composer = new EffectComposer(renderer);
  const base = new ScenePass(scene, camera, samples);
  const { depth } = base;

  const ao = new GTAOPass(scene, camera, 1, 1, { depthTexture: depth });
  ao.updateGtaoMaterial({
    distanceExponent: 1,
    distanceFallOff: 1,
    radius: 0.7,
    samples: 16,
    scale: 1.4,
    thickness: 1,
  });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  // Half size is enough for soft darkness and a quarter of the cost.
  ao.setSize = (w, h) => GTAOPass.prototype.setSize.call(ao, Math.ceil(w / 2), Math.ceil(h / 2));

  const fog = new SunFogPass(camera, sun, depth, fogLook, fogSteps);
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.35, 0.5, 1);
  for (const pass of [base, ao, fog, bloom, new OutputPass()]) {
    composer.addPass(pass);
  }
  return { ao, bloom, composer, fog };
};
```
