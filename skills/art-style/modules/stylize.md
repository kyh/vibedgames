# `stylize.ts`

Copy this file into the project as `src/modules/stylize.ts`, unchanged. Every
choice is a setting in the style files (`../references/cel.md` and its neighbours);
`../references/drawn.md` says how to wire it up and what to change first.

```ts
import {
  BackSide,
  type BufferGeometry,
  type Camera,
  Color,
  type ColorRepresentation,
  DepthTexture,
  type DirectionalLight,
  Fog,
  HalfFloatType,
  Light,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NoToneMapping,
  type Object3D,
  PCFShadowMap,
  type PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  UniformsLib,
  UniformsUtils,
  UnsignedIntType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

// ---------------------------------------------------------------- the settings

export interface Shading {
  /** Tones between shadow and light. 1 is flat colour, 2–4 is drawn, 16 is smooth. */
  bands: number;
  /** What a surface's colour is multiplied by in shadow. Shift the hue, don't only darken. */
  shade: ColorRepresentation;
  /** Light every triangle as one flat face. The models have to be low-poly already. */
  facets?: boolean;
  /** 0–1: how far faces in shadow still differ by the way they turn. */
  fill?: number;
  /** Print dots in place of the middle tones: their spacing in pixels at 1080p. */
  dots?: number;
  /** Pull every surface toward one colour, 0–1. */
  wash?: { amount: number; color: ColorRepresentation };
  /** Snap vertices to a screen grid this many rows tall, like an early console. */
  snap?: number;
}

export interface SkyStyle {
  top: ColorRepresentation;
  horizon: ColorRepresentation;
  /** Cut the gradient into this many flat steps. */
  steps?: number;
  clouds?: { amount: number; color: ColorRepresentation; shade: ColorRepresentation };
  /** A drawn sun or moon where the light comes from. `size` is its radius in radians. */
  disc?: {
    low: ColorRepresentation;
    /** Degrees above the horizon. Leave out to keep it exactly at the sun. */
    rise?: number;
    size: number;
    stripes?: boolean;
    top: ColorRepresentation;
  };
  stars?: number;
}

export interface Outline {
  color: ColorRepresentation;
  /** Pixels at 1080p. */
  width: number;
  /** How sharp a fold must be to get a line. 0.5 draws box edges, 3 only silhouettes. */
  fold: number;
  /** Metres at which lines have faded out. */
  far: number;
  /** 0–1: take the line's colour from the object under it, at full brightness. */
  own?: number;
  /** A second colour for lines over dark things, so black and white both keep their edges. */
  onDark?: ColorRepresentation;
}

export interface Finish {
  outline?: Outline;
  /** Draw at this many rows and enlarge in whole steps. */
  rows?: number;
  /** Move every pixel to the nearest of these colours (2–32). */
  palette?: { colors: readonly ColorRepresentation[]; dither: number; mix: number };
  /** Colour steps per channel, dithered. 31 is an early console. */
  levels?: number;
  /** Paper fibre and wood grain, 0–1. */
  paper?: number;
  /** Glow from anything brighter than 1. */
  bloom?: { radius: number; strength: number };
}

export interface Liquid {
  /** Colour at the edge and in the deep, and how fast one becomes the other per metre. */
  shallow: ColorRepresentation;
  deep: ColorRepresentation;
  fade: number;
  /** Cut that fade into flat steps, each this many metres. */
  steps?: number;
  /** 0–1: how clear the shallows are. */
  clear?: number;
  /** Metres per second. 0 freezes everything. */
  flow: number;
  /** The net of lines where cells meet: foam, a neon grid, hot cracks or broken ice. */
  lines?: {
    /** Brightness past 1 glows. */
    color: ColorRepresentation;
    glow?: number;
    /** Metres across one cell. */
    cell: number;
    /** Line width as a share of a cell. */
    width: number;
    /** 0 is a square grid, 1 is natural. */
    jitter: number;
    /** How far the lines wander. */
    bend: number;
    /** 0–1: leaves the net only in patches. */
    gaps: number;
    /** A second, darker net this many metres below. */
    under?: { color: ColorRepresentation; depth: number };
  };
  /** 0–1: shade each cell on its own, like slabs. */
  slabs?: number;
  /** Folded into flat triangles, each this many metres. `tilt` 0–1 is how rough it is. */
  facets?: { size: number; tilt: number };
  /** Ink stripes that follow a slow swell. */
  contours?: { color: ColorRepresentation; spacing: number };
  /** Rock, snow or weed that floats on top. The lines cut through it. */
  cover?: {
    amount: number;
    color: ColorRepresentation;
    /** Metres across one patch. */
    size: number;
    /** 0–1: made of small round pieces, not one sheet. */
    pieces?: number;
  };
  /** Points of light that blink where the liquid stirs. */
  sparks?: { color: ColorRepresentation; glow: number };
  /** A line of this width, in metres of depth, where the liquid meets anything. */
  edge?: { color: ColorRepresentation; glow?: number; width: number; laps?: number };
  /** 0–1: how much sky it shows at a low angle. */
  sky: number;
}

export interface Style {
  shading: Shading;
  sky: SkyStyle;
  finish: Finish;
  liquid: Liquid;
  /** Colour of the one light. Its brightness is handled. */
  sun: ColorRepresentation;
  /** Metres: where haze starts, and where only the horizon is left. */
  haze: [number, number];
}

// ----------------------------------------------------------- one surface patch

const uniform = <T>(value: T) => ({ value });
const FULL_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const NOISE = /* glsl */ `
vec2 hash2(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  n ^= n >> 15;
  uint m = n * 3812015801u;
  return vec2(n >> 8, (m ^ (m >> 13)) >> 8) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i).x, hash2(i + vec2(1, 0)).x, f.x),
             mix(hash2(i + vec2(0, 1)).x, hash2(i + vec2(1, 1)).x, f.x), f.y);
}
float billow(vec2 p) {
  return 0.5 * noise(p) + 0.27 * noise(p * 2.1 + 5.0) + 0.15 * noise(p * 4.4 + 9.0) + 0.08 * noise(p * 9.1 + 2.0);
}`;

/** Extras for one material, on top of the style. */
export interface Drawn {
  /** Hard highlight on glossy things, 0–1. */
  shine?: number;
  /** Light edge on the lit side of a hero, 0–1. */
  rim?: number;
  /** Read photo textures this many mip levels down, so their detail melts to flat colour. */
  flatten?: number;
  /** In place of the look's own `wash`: how one thing stands out from the rest. */
  wash?: Shading["wash"];
  /** Glowing lines every `size` metres over the ground. */
  grid?: { color: ColorRepresentation; glow: number; size: number };
}

type Lit = MeshLambertMaterial | MeshPhongMaterial | MeshStandardMaterial | MeshToonMaterial;

const isLit = (m: Material): m is Lit =>
  m instanceof MeshStandardMaterial ||
  m instanceof MeshLambertMaterial ||
  m instanceof MeshPhongMaterial ||
  m instanceof MeshToonMaterial;

const DRAWN_HEAD = /* glsl */ `
uniform vec3 uDrawTone;  // bands, dot spacing, texture blur
uniform vec4 uDrawWash;  // colour, amount
uniform vec3 uDrawShade;
uniform vec2 uDrawEdge;  // shine, rim
uniform vec4 uDrawGrid;  // colour * glow, size
uniform float uDrawScale, uDrawKey, uDrawFill;
varying vec3 vDrawWorld;
`;

const DRAWN_ALBEDO = /* glsl */ `
#include <color_fragment>
vec3 drawAlbedo = mix(diffuseColor.rgb, uDrawWash.rgb, uDrawWash.a);
diffuseColor.rgb = vec3(1.0); // so what the lights add up to is light alone`;

const DRAWN_LIGHT = /* glsl */ `
{
  // Everything the lights and shadows did becomes one number, and that number picks a tone.
  vec3 light = reflectedLight.directDiffuse * PI * uDrawKey;
  float key = max(light.r, max(light.g, light.b));
  vec3 hue = light / max(key, 0.0001);
  #ifdef DRAW_FACETS
    float tone = clamp(key, 0.0, 1.0); // the step from face to face is the drawing: keep all of it
  #else
    float tone = pow(clamp(key, 0.0, 1.0), 0.6);
  #endif
  float lit;
  if (uDrawTone.x < 1.5) {
    lit = 1.0;
    hue = vec3(1.0);
  } else {
    float at = tone * uDrawTone.x, base = floor(at);
    lit = clamp((base - 1.0 + smoothstep(0.0, max(0.02, fwidth(at)), at - base)) / (uDrawTone.x - 1.0), 0.0, 1.0);
  }
  if (uDrawTone.y > 0.0) {
    // Dots of shadow that shrink as the light grows.
    vec2 p = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / (uDrawTone.y * uDrawScale);
    float far = length(fract(p) - 0.5) * 1.414;
    // Full shadow keeps a little paper between them, so it still reads as print.
    float ink = min(0.86, 1.0 - smoothstep(0.12, 0.72, tone));
    float soft = 1.4 / (uDrawTone.y * uDrawScale);
    lit = smoothstep(ink - soft, ink + soft, far);
  }
  // In shadow the sky is the light: faces turned up or to one side get more of it.
  float open = dot(inverseTransformDirection(normal, viewMatrix), vec3(0.42, 0.80, 0.42));
  vec3 shade = uDrawShade * (1.0 + uDrawFill * 0.6 * open);
  // Extra light, such as a muzzle flash, lifts the tone it lands on.
  vec3 color = drawAlbedo * mix(shade, hue * max(1.0, min(key, 1.6)), lit);
  vec3 toEye = normalize(vViewPosition);
  #if NUM_DIR_LIGHTS > 0
    float shine = dot(normal, normalize(directionalLights[0].direction + toEye));
    color = mix(color, vec3(1.0), uDrawEdge.x * smoothstep(0.975, 0.98, shine) * lit);
  #endif
  float edge = 1.0 - saturate(dot(normal, toEye));
  color = mix(color, hue, uDrawEdge.y * smoothstep(0.66, 0.70, edge) * step(0.3, tone));
  if (uDrawGrid.w > 0.0) {
    vec2 p = vDrawWorld.xz / uDrawGrid.w;
    vec2 size = fwidth(p), from = abs(fract(p - 0.5) - 0.5);
    vec2 line = (1.0 - smoothstep(size * 0.6, size * 1.6 + 0.012, from)) * (1.0 - smoothstep(0.15, 0.6, size));
    color = mix(color, uDrawGrid.rgb, max(line.x, line.y));
  }
  outgoingLight = color + totalEmissiveRadiance;
}
#include <opaque_fragment>`;

const sunKey = uniform(1 / Math.PI);
const screenScale = uniform(1);

interface DrawnUniforms {
  uDrawEdge: { value: number[] };
  uDrawFill: { value: number };
  uDrawGrid: { value: number[] };
  uDrawKey: { value: number };
  uDrawScale: { value: number };
  uDrawShade: { value: Color };
  uDrawTone: { value: number[] };
  uDrawWash: { value: number[] };
}

// three keeps a material's compiled program, and with it these very objects. Restyling
// must write into them: new ones would never be read.
const drawnUniforms = new WeakMap<Lit, DrawnUniforms>();
const originals = new WeakMap<
  Lit,
  { hook: Lit["onBeforeCompile"]; key: string; override: boolean }
>();

/** Gives a material back what it had before. */
const undress = (material: Lit) => {
  const original = originals.get(material);
  if (original) {
    material.onBeforeCompile = original.hook;
    material.customProgramCacheKey = () => original.key;
    material.allowOverride = original.override;
    material.needsUpdate = true;
    originals.delete(material);
  }
};

/** Patches a stock lit material. Keeps its colour, map, skinning, instancing and shadows. */
export const makeDrawn = <M extends Lit>(material: M, look: Shading, extra: Drawn = {}): M => {
  const washed = extra.wash ?? look.wash;
  const wash = new Color(washed?.color ?? 0);
  const grid = new Color(extra.grid?.color ?? 0).multiplyScalar(extra.grid?.glow ?? 1);
  const next: DrawnUniforms = {
    uDrawEdge: uniform([extra.shine ?? 0, extra.rim ?? 0]),
    uDrawFill: uniform(look.fill ?? 0),
    uDrawKey: sunKey,
    uDrawGrid: uniform([...grid.toArray(), extra.grid?.size ?? 0]),
    uDrawScale: screenScale,
    uDrawShade: uniform(new Color(look.shade)),
    uDrawTone: uniform([look.bands, look.dots ?? 0, extra.flatten ?? 0]),
    uDrawWash: uniform([...wash.toArray(), washed?.amount ?? 0]),
  };
  const u = drawnUniforms.get(material) ?? next;
  drawnUniforms.set(material, u);
  u.uDrawEdge.value = next.uDrawEdge.value;
  u.uDrawFill.value = next.uDrawFill.value;
  u.uDrawGrid.value = next.uDrawGrid.value;
  u.uDrawShade.value = next.uDrawShade.value;
  u.uDrawTone.value = next.uDrawTone.value;
  u.uDrawWash.value = next.uDrawWash.value;
  const snap = look.snap ?? 0;
  undress(material); // or a second style would be patched on top of the first
  const original = {
    hook: material.onBeforeCompile,
    key: material.customProgramCacheKey(),
    override: material.allowOverride,
  };
  originals.set(material, original);
  if (material.alphaTest > 0 || material.alphaHash) {
    material.allowOverride = false; // the depth draw's plain material would fill its holes
  }
  material.onBeforeCompile = (shader, renderer) => {
    original.hook.call(material, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vDrawWorld;\nvoid main() {")
      .replace(
        "#include <project_vertex>",
        /* glsl */ `#include <project_vertex>
        {
          vec4 at = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            at = instanceMatrix * at;
          #endif
          vDrawWorld = (modelMatrix * at).xyz;
        }
        ${
          snap > 0
            ? `{
          vec2 cells = vec2(${snap.toFixed(1)} * projectionMatrix[1][1] / projectionMatrix[0][0], ${snap.toFixed(1)}) * 0.5;
          if (gl_Position.w > 0.0) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * cells + 0.5) / cells * gl_Position.w;
        }`
            : ""
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${DRAWN_HEAD}\nvoid main() {`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#ifdef USE_MAP
          diffuseColor *= texture2D(map, vMapUv, uDrawTone.z);
        #endif`,
      )
      .replace("#include <color_fragment>", DRAWN_ALBEDO)
      .replace("#include <opaque_fragment>", DRAWN_LIGHT);
    if (look.facets) {
      shader.vertexShader = `#define FLAT_SHADED\n${shader.vertexShader}`;
      shader.fragmentShader = `#define FLAT_SHADED\n#define DRAW_FACETS\n${shader.fragmentShader}`;
    }
    if (material instanceof MeshToonMaterial) {
      // Its own ramp never goes below 0.7, which would leave no shadow side.
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <gradientmap_pars_fragment>",
        "vec3 getGradientIrradiance(vec3 n, vec3 l) { return vec3(saturate(dot(n, l))); }",
      );
    }
    if (material instanceof MeshStandardMaterial) {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <metalnessmap_fragment>",
        "float metalnessFactor = 0.0; // bare metal has no diffuse light to read",
      );
    }
  };
  material.customProgramCacheKey = () => `drawn:${snap}:${look.facets ? 1 : 0}:${original.key}`;
  material.needsUpdate = true;
  return material;
};

// ------------------------------------------------------------------------- sky

/** A drawn dome. It follows the camera and never takes fog. */
export const makeDrawnSky = (look: SkyStyle, toSun: Vector3, radius: number) => {
  const { clouds, disc } = look;
  const toDisc = toSun.clone().normalize();
  if (disc?.rise !== undefined) {
    const flat = Math.hypot(toDisc.x, toDisc.z) || 1;
    const rise = (disc.rise * Math.PI) / 180;
    toDisc.set(
      (toDisc.x / flat) * Math.cos(rise),
      Math.sin(rise),
      (toDisc.z / flat) * Math.cos(rise),
    );
  }
  const material = new ShaderMaterial({
    depthWrite: false,
    fog: false,
    side: BackSide,
    uniforms: {
      uCloud: uniform(new Color(clouds?.color ?? 0)),
      uCloudShade: uniform(new Color(clouds?.shade ?? 0)),
      uDisc: uniform([disc?.size ?? 0, disc?.stripes ? 1 : 0]),
      uDiscLow: uniform(new Color(disc?.low ?? 0)),
      uDiscTop: uniform(new Color(disc?.top ?? 0)),
      uHorizon: uniform(new Color(look.horizon)),
      uShape: uniform([look.steps ?? 0, clouds?.amount ?? 0, look.stars ?? 0]),
      uTo: uniform(toDisc),
      uTop: uniform(new Color(look.top)),
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uTop, uHorizon, uCloud, uCloudShade, uDiscTop, uDiscLow, uTo, uShape;
      uniform vec2 uDisc;
      ${NOISE}
      void main() {
        vec3 dir = normalize(vDir);
        float up = max(0.0, dir.y);
        float t = 1.0 - exp(-3.4 * up);
        if (uShape.x > 0.0) t = floor(t * uShape.x) / max(1.0, uShape.x - 1.0);
        vec3 sky = mix(uHorizon, uTop, min(t, 1.0));
        if (uShape.z > 0.0) {
          vec2 p = vec2(atan(dir.x, -dir.z) * cos(dir.y), asin(dir.y)) * 42.0;
          vec2 pick = hash2(p);
          float far = length(fract(p) - 0.5 - 0.3 * (hash2(p + 71.0) - 0.5));
          float size = 0.05 + 0.07 * pick.y;
          sky += uShape.z * step(0.8, pick.x) * (1.0 - smoothstep(size, size + fwidth(p.y), far)) * smoothstep(0.02, 0.2, up);
        }
        if (uDisc.x > 0.0) {
          vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uTo));
          vec2 p = vec2(dot(dir, side), dot(dir, cross(uTo, side))) / uDisc.x;
          float r = length(p), soft = fwidth(r);
          float on = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, r)) * step(0.0, dot(dir, uTo));
          float gap = 0.1 + 0.6 * smoothstep(0.3, -0.95, p.y);
          if (uDisc.y > 0.5 && p.y < 0.3) on *= smoothstep(gap - 0.04, gap + 0.04, fract(p.y * 5.0));
          sky = mix(sky, mix(uDiscLow, uDiscTop, smoothstep(-0.6, 0.8, p.y)), on);
        }
        if (uShape.y > 0.0) {
          vec2 p = dir.xz / (up + 0.16) * vec2(1.1, 1.6);
          float edge = mix(0.75, 0.42, uShape.y), puff = billow(p), soft = max(0.004, fwidth(puff));
          float on = smoothstep(edge - soft, edge + soft, puff) * smoothstep(0.03, 0.05, up);
          float lit = smoothstep(edge - soft, edge + soft, billow(p + vec2(0.0, 0.22)) - 0.02);
          sky = mix(sky, mix(uCloud, uCloudShade, lit), on);
        }
        gl_FragColor = vec4(sky, 1.0);
      }`,
  });
  const dome = new Mesh(new SphereGeometry(radius, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  return dome;
};

// ---------------------------------------------------------------------- liquid

/** Turn this layer on for ground, rocks, piers and bodies that touch a liquid. */
export const SHORE = 7;

const liquidClock = uniform(0);
const shoreDepth = uniform<DepthTexture | null>(null);
const shoreSize = uniform(new Vector2(1, 1));
const fromClip = uniform(new Matrix4());

/** One flat sheet. Every kind of liquid is this shader with other settings. */
export const makeLiquid = (
  geometry: BufferGeometry,
  look: Liquid,
  { horizon, toSun }: { horizon: ColorRepresentation; toSun: Vector3 },
) => {
  const { contours, cover, edge, facets, lines, sparks } = look;
  const glowing = (part?: { color: ColorRepresentation; glow?: number }) =>
    new Color(part?.color ?? 0).multiplyScalar(part?.glow ?? 1);
  const material = new ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: true,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uBody: uniform([look.fade, look.steps ?? 0, look.clear ?? 0, look.sky]),
        uContour: uniform(new Color(contours?.color ?? 0)),
        uCover: uniform(new Color(cover?.color ?? 0)),
        uCoverShape: uniform([cover?.amount ?? 0, cover?.size ?? 1, cover?.pieces ?? 0]),
        uDeep: uniform(new Color(look.deep)),
        uEdge: uniform(glowing(edge)),
        uEdgeShape: uniform([edge?.width ?? 0, edge?.laps ?? 0]),
        uFacet: uniform([facets?.size ?? 0, facets?.tilt ?? 0]),
        uFlow: uniform([look.flow, look.slabs ?? 0, contours?.spacing ?? 0]),
        uHorizon: uniform(new Color(horizon)),
        uLine: uniform(glowing(lines)),
        uLineShape: uniform([
          lines?.cell ?? 0,
          lines?.width ?? 0,
          lines?.jitter ?? 0,
          lines?.bend ?? 0,
        ]),
        uLineMore: uniform([lines?.gaps ?? 0, lines?.under?.depth ?? 0]),
        uShallow: uniform(new Color(look.shallow)),
        uSparks: uniform(glowing(sparks)),
        uToSun: uniform(toSun.clone().normalize()),
        uUnder: uniform(new Color(lines?.under?.color ?? 0)),
      },
    ]),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      varying vec3 vWorld;
      uniform float uTime;
      uniform sampler2D uShore;
      uniform vec2 uScreen, uEdgeShape, uLineMore, uFacet;
      uniform mat4 uFromClip;
      uniform vec3 uShallow, uDeep, uLine, uUnder, uContour, uCover, uEdge, uSparks, uHorizon, uToSun;
      uniform vec3 uFlow, uCoverShape;
      uniform vec4 uBody, uLineShape;
      ${NOISE}

      // xy: the cell a point is in. z: how far it is from the line around that cell.
      vec3 net(vec2 p, float t) {
        vec2 g = floor(p), f = fract(p), id = g;
        float near = 8.0, next = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 cell = vec2(i, j);
          vec2 d = cell + 0.5 + 0.44 * uLineShape.z * sin(6.283 * hash2(g + cell) + t) - f;
          float l = dot(d, d);
          if (l < near) { next = near; near = l; id = g + cell; } else next = min(next, l);
        }
        return vec3(id, sqrt(next) - sqrt(near));
      }
      vec2 wander(vec2 p, float t) {
        return p + uLineShape.w * (0.5 * (vec2(noise(p * 1.3 + 0.2 * t), noise(p * 1.4 + 31.0 - 0.15 * t)) - 0.5)
                                 + 0.12 * (vec2(noise(p * 5.1), noise(p * 5.3 + 17.0)) - 0.5));
      }
      // A line never gets thinner than a pixel. It fades instead, so distance doesn't shimmer.
      float stroke(float from, float width) {
        float px = max(fwidth(from), 1e-5);
        return (1.0 - smoothstep(max(width, px) - px * 0.5, max(width, px) + px, from)) * min(1.0, (width + 0.3 * px) / px);
      }
      float lineAt(vec2 p, float t, float width) {
        // Far off, cells are too small to draw. Leave the calm colour under them.
        float px = max(length(dFdx(p)), length(dFdy(p)));
        float seen = 1.0 - smoothstep(0.07, 0.3, px);
        float patches = mix(1.0, smoothstep(0.35, 0.75, noise(p * 0.45 + 0.05 * t)), uLineMore.x);
        return patches < 0.02 ? 0.0 : stroke(net(wander(p, t), t).z, width * patches) * smoothstep(0.02, 0.1, patches) * seen;
      }

      // One flat tone for the triangle a point is in, from a swell sampled at its corners.
      float facet(vec2 p, float t) {
        vec2 q = vec2(p.x - p.y * 0.57735, p.y * 1.1547), g = floor(q), f = q - g;
        bool low = f.x + f.y < 1.0;
        vec2 a = low ? g : g + 1.0, b = g + vec2(1.0, 0.0), c = g + vec2(0.0, 1.0);
        float ha = noise(a * 0.71 + t), hb = noise(b * 0.71 + t), hc = noise(c * 0.71 + t);
        vec2 slope = low ? vec2(hb - ha, hc - ha) : vec2(ha - hc, ha - hb);
        slope = vec2(slope.x, 0.57735 * slope.x * -1.0 + 1.1547 * slope.y);
        float px = max(length(dFdx(p)), length(dFdy(p)));
        // Far off, triangles are smaller than pixels. Leave the calm colour.
        return dot(-slope, normalize(uToSun.xz + 1e-4)) * (1.0 - smoothstep(0.25, 0.9, px));
      }

      void main() {
        float t = uTime * uFlow.x;
        vec3 ray = normalize(vWorld - cameraPosition);
        vec2 uv = gl_FragCoord.xy / uScreen;
        float far = texture2D(uShore, uv).r;
        vec4 bed = uFromClip * vec4(vec3(uv, far) * 2.0 - 1.0, 1.0);
        float floorY = bed.y / bed.w;
        // Above the liquid means it stands in front: a cut-out leaf, not a shore.
        float depth = far >= 1.0 || floorY > vWorld.y + 0.05 ? 1e3 : max(0.0, vWorld.y - floorY);

        float murk = depth;
        if (uBody.y > 0.0) murk = (floor(murk / uBody.y + 0.6 * (noise(vWorld.xz * 0.8 + 0.2 * t) - 0.5)) + 0.5) * uBody.y;
        murk = 1.0 - exp(-max(0.0, murk) * uBody.x);
        vec3 color = mix(uShallow, uDeep, murk);
        float solid = mix(1.0 - uBody.z, 1.0, murk);

        vec2 at = vWorld.xz + vec2(0.35, -0.2) * t;
        if (uFlow.z > 0.0) {
          float level = (noise(at * vec2(0.22, 0.5)) + 0.25 * noise(at * vec2(0.9, 1.9)) + 0.12 * vWorld.z) / uFlow.z;
          float thick = 0.10 + 0.32 * noise(at * vec2(0.4, 1.1) + 9.0);
          color = mix(color, uContour, stroke(abs(fract(level) - 0.5), thick * 0.5) * (1.0 - smoothstep(0.05, 0.25, fwidth(level))));
        }

        if (uFacet.x > 0.0) color *= 1.0 + uFacet.y * facet(vWorld.xz / uFacet.x, t);

        float line = 0.0;
        if (uLineShape.x > 0.0) {
          vec2 p = at / uLineShape.x;
          if (uFlow.y > 0.0) color *= 1.0 + uFlow.y * (hash2(net(wander(p, t), t).xy + 3.0).x - 0.5);
          if (uLineMore.y > 0.0) {
            vec2 below = ray.xz / max(0.25, -ray.y) * uLineMore.y / uLineShape.x;
            color = mix(color, uUnder, lineAt(p + below, t, uLineShape.y));
          }
          line = lineAt(p, t, uLineShape.y);
        }

        if (uCoverShape.x > 0.0) {
          vec2 p = at / uCoverShape.y;
          float cut = mix(0.80, 0.22, uCoverShape.x), body = billow(p);
          float hides;
          vec3 tint = uCover;
          vec2 tilt = vec2(billow(p + vec2(0.05, 0.0)), billow(p + vec2(0.0, 0.05))) - body;
          if (uCoverShape.z > 0.0) {
            // Whole pieces come and go, so the edge of a patch is made of them.
            vec2 q = p * 16.0, g = floor(q), id = g;
            float near = 9.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 cell = vec2(i, j), pick = hash2(g + cell);
              vec2 d = (cell + 0.5 + 0.5 * (pick - 0.5) - fract(q)) / (0.34 + 0.3 * pick.y);
              if (dot(d, d) < near) { near = dot(d, d); id = g + cell; }
            }
            float px = fwidth(q.x) + fwidth(q.y), blur = smoothstep(0.4, 1.2, px);
            vec2 pick = hash2(id + 7.0);
            float piece = step(cut, billow((id + 0.5) / 16.0) + 0.14 * (pick.x - 0.5)) * (1.0 - smoothstep(1.0 - px, 1.0 + px, sqrt(near)));
            hides = mix(piece, smoothstep(cut - 0.05, cut + 0.05, body) * 0.85, blur);
            tint *= mix(0.72 + 0.5 * pick.y, 0.95, blur);
          } else {
            float soft = max(0.004, fwidth(body));
            hides = smoothstep(cut - soft, cut + soft, body + 0.06 * (noise(p * 9.0) - 0.5));
          }
          float lit = dot(normalize(vec3(-tilt.x * 9.0, 1.0, -tilt.y * 9.0)), uToSun);
          hides *= 1.0 - line;
          color = mix(color, tint * (0.45 + 0.75 * max(0.0, lit)), hides);
          solid = max(solid, hides);
        }

        float low = pow(1.0 - max(0.0, -ray.y), 4.0);
        color = mix(color, uHorizon, low * uBody.w * (1.0 - line));
        color = mix(color, uLine, line);
        solid = max(solid, line);

        if (uSparks.r + uSparks.g + uSparks.b > 0.0) {
          float stir = smoothstep(0.52, 0.8, noise(at * 0.35 + 0.1 * t)) + (1.0 - smoothstep(0.0, 0.5, depth));
          vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * at * 5.0;
          p.x += 0.7 * hash2(vec2(p.y, 3.0)).x; // shift each row, or they line up
          vec2 pick = hash2(p);
          float size = max(0.12, fwidth(p.x) + fwidth(p.y));
          float dot2 = 1.0 - smoothstep(size * 0.4, size, length(fract(p) - 0.5 - 0.7 * (hash2(p + 19.0) - 0.5)));
          float blink = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(uTime * (1.0 + 2.0 * pick.x) + 40.0 * pick.y), 2.0);
          color += uSparks * stir * (0.05 + dot2 * blink * step(0.6, pick.x) * min(1.0, 0.12 / size));
        }

        if (uEdgeShape.x > 0.0) {
          float wave = noise(vWorld.xz * 2.2 + 0.4 * t) - 0.5;
          float from = depth / uEdgeShape.x + 0.7 * wave;
          float soft = clamp(fwidth(from), 0.02, 0.5); // capped: depth jumps at every silhouette
          float on = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, from);
          if (uEdgeShape.y > 0.0) {
            float lap = fract(from * 0.28 - 0.25 * t), thin = 0.16 * (1.0 - smoothstep(1.0, 1.0 + 4.0 * uEdgeShape.y, from));
            on = max(on, smoothstep(0.5 - thin - soft * 0.3, 0.5 - thin, lap) * (1.0 - smoothstep(0.5 + thin, 0.5 + thin + soft * 0.3, lap)) * step(0.02, thin));
          }
          color = mix(color, uEdge, on);
          solid = max(solid, on);
        }

        gl_FragColor = vec4(color, solid);
        #ifdef USE_FOG
          float haze = smoothstep(fogNear, fogFar, vFogDepth);
          if (uBody.y > 0.0) haze = floor(haze * 4.0 + 0.5) / 4.0; // drawn water gets drawn haze
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);
        #endif
      }`,
  });
  // Shared by every sheet and written once a frame. merge() would have copied them.
  Object.assign(material.uniforms, {
    uFromClip: fromClip,
    uScreen: shoreSize,
    uShore: shoreDepth,
    uTime: liquidClock,
  });
  return new Mesh(geometry, material);
};

// ------------------------------------------------------------------- the frame

/** Draws the scene once in linear light and keeps its depth for the outlines. */
class ScenePass extends Pass {
  readonly depth = new DepthTexture(1, 1, UnsignedIntType);
  readonly shore = new DepthTexture(1, 1, UnsignedIntType);
  readonly liquids: Mesh[] = [];
  private readonly camera: Camera;
  private readonly copy: FullScreenQuad;
  private readonly scene: Scene;
  private readonly shoreOnly = new MeshBasicMaterial({ colorWrite: false });
  private readonly shoreTarget = new WebGLRenderTarget(1, 1, { depthTexture: this.shore });
  private readonly target: WebGLRenderTarget;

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
    this.copy = new FullScreenQuad(
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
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
    this.shoreTarget.setSize(width, height);
    shoreSize.value.set(width, height);
  }

  override render(renderer: WebGLRenderer, _write: WebGLRenderTarget, read: WebGLRenderTarget) {
    if (this.liquids.length > 0) {
      this.renderShore(renderer);
    }
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(read);
    this.copy.render(renderer);
  }

  /** Depth of what stands in a liquid, so the liquid knows how deep it is and where it ends. */
  private renderShore(renderer: WebGLRenderer) {
    const { camera, scene } = this;
    const { mask } = camera.layers;
    const { autoUpdate } = renderer.shadowMap;
    const { overrideMaterial } = scene;
    camera.layers.set(SHORE);
    renderer.shadowMap.autoUpdate = false;
    scene.overrideMaterial = this.shoreOnly;
    renderer.setRenderTarget(this.shoreTarget);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = overrideMaterial;
    renderer.shadowMap.autoUpdate = autoUpdate;
    camera.layers.mask = mask;
    shoreDepth.value = this.shore;
    fromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  }

  override dispose() {
    this.target.dispose();
    this.shoreTarget.dispose();
    this.shoreOnly.dispose();
    this.copy.dispose();
  }
}

const displayColor = (color: ColorRepresentation) => {
  const c = new Color(color).convertLinearToSRGB();
  return new Vector3(c.r, c.g, c.b);
};

/** Outlines, pixels, palette and paper: everything that treats the picture as a picture. */
const makeFinish = (look: Finish, camera: PerspectiveCamera, depth: DepthTexture) => {
  const { outline, palette, paper } = look;
  const inks = palette?.colors ?? [];
  const uniforms = {
    tDepth: uniform(depth),
    tScene: uniform<WebGLRenderTarget["texture"] | null>(null),
    uCell: uniform(1),
    uFold: uniform(new Vector2()),
    uInks: uniform(inks.map(displayColor)),
    uLine: uniform([outline?.width ?? 0, outline?.fold ?? 1, outline?.far ?? 1, outline?.own ?? 0]),
    uLineColor: uniform(new Color(outline?.color ?? 0)),
    uLineDark: uniform(new Color(outline?.onDark ?? outline?.color ?? 0)),
    uNearFar: uniform(new Vector2()),
    uPaper: uniform(paper ?? 0),
    uPick: uniform([palette?.mix ?? 0, palette?.dither ?? 1, look.levels ?? 0]),
    uSize: uniform(new Vector2(1, 1)),
  };
  const material = new ShaderMaterial({
    defines: { INKS: inks.length, ...(look.bloom && { GLOWS: 1 }) },
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: FULL_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tScene, tDepth;
      uniform vec2 uSize, uNearFar, uFold;
      uniform vec3 uLineColor, uLineDark, uPick;
      uniform vec4 uLine;
      uniform float uCell, uPaper;
      #if INKS > 0
        uniform vec3 uInks[INKS];
      #endif
      ${NOISE}
      const float BAYER[16] = float[](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);

      // 1 / distance is straight across any flat surface, however steep, so its
      // bend is zero everywhere except at a fold or where something ends.
      float closeness(vec2 uv) {
        float z = texture2D(tDepth, uv).r;
        return (uNearFar.y - z * (uNearFar.y - uNearFar.x)) / (uNearFar.x * uNearFar.y);
      }
      // How sharply the surface turns away here, the same near and far.
      float fold(vec2 uv, vec2 step, float here, float angle) {
        if (any(lessThan(uv - step, vec2(0.0))) || any(greaterThan(uv + step, vec2(1.0)))) return 0.0;
        float a = here - closeness(uv - step), b = here - closeness(uv + step);
        float scale = 1.0 / ((step.x + step.y) * angle * here);
        // Ground seen edge-on is steep already. Without this every bump on it gets a line.
        float steep = min(abs(a), abs(b)) * scale;
        float bend = (a + b) * scale / (1.0 + 0.1 * steep * steep);
        // Something ends here if what lies past the edge is far deeper than the slope explains.
        float drop = max(a, b) / here, slope = abs(min(a, b)) / here;
        float ends = smoothstep(0.008, 0.05, drop) * smoothstep(2.0, 5.0, drop / (slope + 1e-5));
        return max(bend, uLine.y * 1.8 * ends);
      }
      float outline(vec2 uv, float here) {
        // Whole pixels only: a sample between two depth texels draws stripes on flat ground.
        vec2 reach = max(1.0, floor(uLine.x * (uCell > 1.0 ? 1.0 : uSize.y / 1080.0) + 0.5)) / uSize;
        float bend = max(fold(uv, vec2(reach.x, 0.0), here, uFold.x), fold(uv, vec2(0.0, reach.y), here, uFold.y));
        return smoothstep(uLine.y, uLine.y * 1.8, bend) * (1.0 - smoothstep(uLine.z * 0.5, uLine.z, 1.0 / here));
      }

      void main() {
        // Whole screen pixels per drawn pixel, so none is wider than its neighbour.
        vec2 cell = floor(gl_FragCoord.xy / uCell);
        vec2 uv = (cell + 0.5) / uSize;
        vec3 color = texture2D(tScene, uv).rgb;
        if (uLine.x > 0.0) {
          vec3 own = color / max(0.02, max(color.r, max(color.g, color.b)));
          float light = dot(color, vec3(0.22, 0.7, 0.08));
          color = mix(color, mix(light < 0.12 ? uLineDark : uLineColor, own * 1.1, uLine.w), outline(uv, closeness(uv)));
        }
        #ifdef GLOWS
          // Light past full brightness turns white, like a neon tube.
          color = min(color, 1.0) + 0.12 * dot(max(color - 1.0, 0.0), vec3(0.333));
        #else
          color /= max(1.0, max(color.r, max(color.g, color.b))); // keep the hue that was picked
        #endif
        // Encoded by hand: three only does it when drawing straight to the screen.
        gl_FragColor = sRGBTransferOETF(vec4(min(color, 1.0), 1.0));

        ivec2 spot = ivec2(mod(cell, 4.0));
        float order = (BAYER[spot.x + 4 * spot.y] + 0.5) / 16.0 - 0.5;
        #if INKS > 0
        {
          vec3 want = gl_FragColor.rgb + order * uPick.y, best = want;
          float least = 1e9;
          for (int i = 0; i < INKS; i++) {
            vec3 d = want - uInks[i];
            float gap = dot(d * d, vec3(2.0, 4.0, 3.0));
            if (gap < least) { least = gap; best = uInks[i]; }
          }
          gl_FragColor.rgb = mix(gl_FragColor.rgb, best, uPick.x);
        }
        #endif
        if (uPick.z > 0.0) gl_FragColor.rgb = floor(gl_FragColor.rgb * uPick.z + order + 0.5) / uPick.z;
        if (uPaper > 0.0) {
          vec2 sheet = gl_FragCoord.xy / (uSize.y * uCell);
          float wood = billow(sheet * vec2(3.0, 140.0) + 2.0 * noise(sheet * vec2(2.0, 9.0)));
          float fibre = noise(sheet * 430.0) * noise(sheet * 170.0 + 5.0);
          float worn = 0.05 + 0.16 * smoothstep(0.5, 0.8, wood) + 0.3 * smoothstep(0.45, 0.8, fibre);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.96, 0.90, 0.77), uPaper * worn);
        }
      }`,
  });

  class FinishPass extends Pass {
    private readonly quad = new FullScreenQuad(material);
    override render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget) {
      uniforms.tScene.value = read.texture;
      uniforms.uNearFar.value.set(camera.near, camera.far);
      const tan = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
      uniforms.uFold.value.set(2 * tan * camera.aspect, 2 * tan);
      renderer.setRenderTarget(this.renderToScreen ? null : write);
      this.quad.render(renderer);
    }
    override dispose() {
      this.quad.dispose();
      material.dispose();
    }
  }
  return { pass: new FinishPass(), uniforms };
};

/** Tones cut a shadow's edge hard, so a coarse map shows as torn edges and stripes. Sharpen it. */
const crispShadow = ({ shadow }: DirectionalLight) => {
  const { camera, mapSize } = shadow;
  mapSize.setScalar(Math.max(2048, mapSize.x));
  shadow.map?.dispose();
  shadow.map = null;
  shadow.radius = 1;
  shadow.bias = -0.0005;
  shadow.normalBias = ((camera.right - camera.left) / mapSize.x) * 2;
};

/** Puts a whole scene in one style. Call once, after the scene is built. */
export const applyStyle = (
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  sun: DirectionalLight,
  style: Style,
  { samples = 4 } = {},
) => {
  const { finish, haze, liquid, shading, sky } = style;
  const toSun = sun.position.clone().sub(sun.target.position).normalize();
  sun.color.set(style.sun);
  sunKey.value = 1 / Math.max(0.001, sun.intensity);
  renderer.toneMapping = NoToneMapping; // a film curve would shift every colour picked here
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  crispShadow(sun);
  scene.background = null;
  scene.fog = new Fog(sky.horizon, haze[0], haze[1]);
  const dome = makeDrawnSky(sky, toSun, camera.far * 0.9);
  scene.add(dome);

  const done = new Set<Lit>();
  /** A spawned material goes when the game disposes it, not when the frame does. */
  const forget = ({ target }: { target: Lit }) => {
    target.removeEventListener("dispose", forget);
    done.delete(target);
  };
  sun.layers.enable(SHORE);
  /** Styles an object and everything in it. Call it on whatever spawns later, too. */
  const dress = (root: Object3D, extra: Drawn = {}) => {
    root.traverse((object) => {
      if (object instanceof Light) {
        // The depth draw must see the same lights, or three looks up every shader again.
        object.layers.enable(SHORE);
      }
      if (!(object instanceof Mesh)) {
        return;
      }
      const materials: Material[] = [object.material].flat();
      for (const material of materials) {
        if (!isLit(material)) {
          continue;
        }
        if (!material.transparent) {
          object.layers.enable(SHORE);
        }
        if (!done.has(material)) {
          done.add(material);
          material.addEventListener("dispose", forget);
          makeDrawn(material, shading, extra);
        }
      }
    });
  };

  const composer = new EffectComposer(renderer);
  const base = new ScenePass(scene, camera, finish.rows ? 0 : samples);
  const end = makeFinish(finish, camera, base.depth);
  composer.addPass(base);
  if (finish.bloom) {
    composer.addPass(
      new UnrealBloomPass(new Vector2(1, 1), finish.bloom.strength, finish.bloom.radius, 1),
    );
  }
  composer.addPass(end.pass);
  if (finish.outline && !finish.rows) {
    composer.addPass(new FXAAPass());
  }

  /** CSS pixels, after renderer.setSize. */
  const setSize = (width: number, height: number) => {
    const ratio = renderer.getPixelRatio();
    const w = Math.floor(width * ratio);
    const h = Math.floor(height * ratio);
    const cell = finish.rows ? Math.max(1, Math.round(h / finish.rows)) : 1;
    end.uniforms.uCell.value = cell;
    end.uniforms.uSize.value.set(Math.ceil(w / cell), Math.ceil(h / cell));
    screenScale.value = h / cell / 1080;
    composer.setPixelRatio(1);
    composer.setSize(Math.ceil(w / cell), Math.ceil(h / cell));
  };
  const size = renderer.getSize(new Vector2());
  setSize(size.x, size.y);

  return {
    composer,
    /** Before another applyStyle: a new level, a restart, a change of look. */
    dispose: () => {
      for (const material of done) {
        undress(material);
        material.removeEventListener("dispose", forget);
      }
      for (const { material } of [dome, ...base.liquids]) {
        [material].flat().forEach((m) => {
          m.dispose();
        });
      }
      for (const sheet of base.liquids) {
        sheet.removeFromParent();
      }
      dome.removeFromParent();
      dome.geometry.dispose();
      for (const pass of composer.passes) {
        pass.dispose();
      }
      composer.dispose();
    },
    dress,
    /** A flat sheet of the style's own liquid, or of another kind. Lay it down with rotation.x = -π/2. */
    pour: (geometry: BufferGeometry, kind: Liquid = liquid) => {
      const sheet = makeLiquid(geometry, kind, { horizon: sky.horizon, toSun });
      base.liquids.push(sheet);
      return sheet;
    },
    /** In place of renderer.render. */
    render: (seconds: number) => {
      liquidClock.value = seconds;
      camera.updateMatrixWorld();
      dome.position.setFromMatrixPosition(camera.matrixWorld);
      composer.render();
    },
    setSize,
  };
};
```
