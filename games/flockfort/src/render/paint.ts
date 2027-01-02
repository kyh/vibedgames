import * as THREE from "three";

import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";

const GRAIN = 256;
const GLOWS = 14;

const lattice = (rng: () => number, n: number) => Array.from({ length: n * n }, () => rng());

const smooth = (t: number) => t * t * (3 - 2 * t);

const noise = (rng: () => number, nx: number, ny: number) => {
  const n = Math.max(nx, ny);
  const cells = lattice(rng, n);
  const cell = (x: number, y: number) => cells[(y % ny) * n + (x % nx)] ?? 0;

  return (u: number, v: number) => {
    const x = u * nx;
    const y = v * ny;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const top = cell(ix, iy) * (1 - fx) + cell(ix + 1, iy) * fx;
    const low = cell(ix, iy + 1) * (1 - fx) + cell(ix + 1, iy + 1) * fx;

    return top * (1 - fy) + low * fy;
  };
};

const mix = (layers: ((u: number, v: number) => number)[], u: number, v: number) => {
  let sum = 0;
  let weight = 1;
  let total = 0;

  for (const layer of layers) {
    sum += layer(u, v) * weight;
    total += weight;
    weight *= 0.55;
  }

  return sum / total;
};

const grain = () => {
  const rng = seeded(77);
  const soft = [noise(rng, 4, 4), noise(rng, 9, 9), noise(rng, 19, 19)];
  const dabs = [noise(rng, 14, 14), noise(rng, 34, 34)];
  const blades = [noise(rng, 64, 10), noise(rng, 110, 16)];
  const tooth = noise(rng, 96, 96);
  const data = new Uint8Array(GRAIN * GRAIN * 4);

  for (let y = 0; y < GRAIN; y += 1) {
    for (let x = 0; x < GRAIN; x += 1) {
      const u = x / GRAIN;
      const v = y / GRAIN;
      data.set(
        [mix(soft, u, v) * 255, mix(dabs, u, v) * 255, mix(blades, u, v) * 255, tooth(u, v) * 255],
        (y * GRAIN + x) * 4,
      );
    }
  }

  const texture = new THREE.DataTexture(data, GRAIN, GRAIN);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  return texture;
};

/** What every painted surface shares: the clock, the brush, the fog of war and the night. */
export const world = {
  uBlend: { value: 1 },
  uClock: { value: 0 },
  uFocus: { value: new THREE.Vector3() },
  uGlow: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) },
  uGrain: { value: grain() },
  uMist: { value: new THREE.Texture() },
  uNight: { value: 0 },
  /** 1 while a team looks on through the fog of war, 0 when all is shown. */
  uVeil: { value: 0 },
};

/** Night falls over every painted surface, warm round the lights given (x, y, reach). */
export const setNightfall = (night: number, lights: { x: number; y: number; r: number }[]) => {
  world.uNight.value = night;

  for (const [i, glow] of world.uGlow.value.entries()) {
    const light = lights[i];
    glow.set(light?.x ?? 0, light?.y ?? 0, light?.r ?? 0);
  }
};

const clear = new THREE.DataTexture(new Uint8Array([255, 0, 255, 255]), 1, 1);

clear.needsUpdate = true;

const CALM = {
  uBlend: 1,
  uClock: 0,
  uFocus: new THREE.Vector3(),
  uGlow: world.uGlow.value.map(() => new THREE.Vector3()),
  uMist: clear,
  uNight: 0,
  uVeil: 0,
};

/** Run `draw` with the painted surfaces in clear daylight, out of the field's fog and night. */
export const indoors = <T>(draw: () => T) => {
  const { uBlend, uClock, uFocus, uGlow, uMist, uNight, uVeil } = world;

  const outside = {
    uBlend: uBlend.value,
    uClock: uClock.value,
    uFocus: uFocus.value,
    uGlow: uGlow.value,
    uMist: uMist.value,
    uNight: uNight.value,
    uVeil: uVeil.value,
  };

  const weather = (now: typeof outside) => {
    uBlend.value = now.uBlend;
    uClock.value = now.uClock;
    uFocus.value = now.uFocus;
    uGlow.value = now.uGlow;
    uMist.value = now.uMist;
    uNight.value = now.uNight;
    uVeil.value = now.uVeil;
  };

  weather(CALM);

  try {
    return draw();
  } finally {
    weather(outside);
  }
};

/** Shared by every painted shader: fog of war, then night. */
export const ATMOSPHERE = `
  uniform sampler2D uMist;
  uniform sampler2D uGrain;
  uniform float uClock;
  uniform float uNight;
  uniform float uBlend;
  uniform float uVeil;
  uniform vec3 uGlow[${GLOWS}];
  uniform vec3 uFocus;
  uniform float uKeep;
  vec3 atmosphere(vec3 tone, vec2 foot, float whole) {
    float brushed = (texture2D(uGrain, foot * 0.05).g - 0.5) * 1.5 + (texture2D(uGrain, foot * 0.13).g - 0.5) * 0.5;
    float cool = 0.0;
    float dark = 1.0;
    for (int i = 0; i < ${GLOWS}; i++) {
      vec3 g = uGlow[i];
      if (g.z != 0.0) {
        float near = clamp(1.0 - distance(foot, g.xy) / abs(g.z) + brushed * 0.2 * (1.0 - whole), 0.0, 1.0);
        near *= near * (3.0 - 2.0 * near);
        if (g.z > 0.0) { dark *= 1.0 - near; } else { cool = near; }
      }
    }
    float warm = 1.0 - dark;
    float grey = dot(tone, vec3(0.3, 0.6, 0.1));
    tone = uKeep < 0.4 ? mix(vec3(grey), tone, 0.96 + 0.06 * whole) : tone;
    float cloud = textureLod(uGrain, foot * vec2(0.0125, 0.016) + uClock * vec2(0.0011, 0.0006), 4.0).r + brushed * 0.02;
    float under = smoothstep(0.535, 0.55, cloud) * (1.0 - smoothstep(0.1, 0.4, uKeep));
    tone *= mix(vec3(1.0), vec3(0.74, 0.86, 0.94), under * (1.0 - uNight));
    tone *= 1.0 + 0.04 * (1.0 - under) * (1.0 - uNight) * (1.0 - uKeep);
    float afar = uFocus.z > 0.0 ? smoothstep(0.0, 8.0, distance(foot, uFocus.xy) - uFocus.z + brushed * 2.0 * (1.0 - whole)) : 0.0;
    tone *= mix(vec3(1.0), mix(vec3(1.07, 1.04, 0.98) * mix(vec3(1.0), vec3(0.87, 0.85, 0.9), whole), vec3(0.72, 0.77, 0.87), afar), sign(uFocus.z) * (1.0 - uNight) * (1.0 - smoothstep(0.2, 0.7, uKeep)));
    tone = mix(tone, vec3(dot(tone, vec3(0.3, 0.6, 0.1))), 0.09 * afar * (1.0 - uNight) * (1.0 - smoothstep(0.2, 0.7, uKeep)));
    grey = dot(tone, vec3(0.3, 0.6, 0.1));
    float azure = smoothstep(0.1, 0.4, tone.b - tone.g) * smoothstep(0.1, 0.4, tone.b - tone.r) * whole;
    float leafy = smoothstep(0.02, 0.2, max(tone.g, tone.b) - tone.r) * (1.0 - azure);
    float ruddy = smoothstep(0.04, 0.3, tone.r - tone.b);
    float value = mix(0.5, 1.3 + whole * 0.25, smoothstep(0.12, 0.72, grey));
    vec3 stuff = mix(vec3(grey), tone, mix(0.34, 0.92, whole) * (1.0 - azure * 0.6));
    vec3 tint = mix(vec3(0.17, 0.14, 0.78), vec3(0.27, 0.13, 0.74), ruddy);
    tint = mix(tint, mix(vec3(0.2, 0.25, 0.6), vec3(0.42, 0.27, 0.5), ruddy), whole);
    tint = mix(tint, vec3(0.07, 0.115, 0.82), leafy);
    float free = 1.0 - uKeep;
    vec3 moon = stuff * tint * value * mix(vec3(0.6, 0.55, 0.74), vec3(0.74, 0.7, 0.8), whole) + vec3(0.008, 0.003, 0.034);
    vec3 coated = tone * vec3(0.86, 0.8, 1.02);
    float dim = smoothstep(0.6, 0.12, grey);
    coated = uKeep > 0.7 ? tone * vec3(0.94, 0.92, 1.06) * (1.0 + dim * mix(0.9, 0.36, smoothstep(-0.03, 0.04, tone.r - tone.b))) + vec3(0.014, 0.02, 0.05) * dim * smoothstep(0.03, 0.09, grey) : coated;
    moon *= mix(1.0, 0.8, (1.0 - uKeep) * (1.0 - whole));
    moon = mix(moon, coated, uKeep);
    float moonlit = texture2D(uGrain, foot * 0.031 + 0.37).r * 0.7 + texture2D(uGrain, foot * 0.12).g * 0.2 + texture2D(uGrain, foot * vec2(0.085, 0.1)).b * 0.1;
    float open = free * (1.0 - whole);
    moon = mix(moon, moon * vec3(0.8, 0.72, 0.86), smoothstep(0.455, 0.45, moonlit) * open);
    moon = mix(moon, moon * vec3(1.28, 1.38, 1.18) + vec3(0.012, 0.008, 0.034), smoothstep(0.51, 0.515, moonlit) * open);
    moon = mix(moon, moon * vec3(1.24, 1.26, 1.1) + vec3(0.014, 0.006, 0.03), smoothstep(0.56, 0.565, moonlit) * open);
    float crowned = fract(sin(dot(floor(foot * 3.0 + 0.37), vec2(12.99, 78.23))) * 43758.5);
    moon *= mix(1.0, 0.86 + 0.62 * crowned * crowned, whole * free);
    vec3 lit1 = moon + stuff * vec3(0.1, 0.2, 0.3) * cool * free;
    vec3 cosy = mix(vec3(grey), tone, mix(mix(0.4, 0.52, leafy), 0.9 - leafy * 0.45, whole));
    float step1 = floor(warm * 7.0) / 7.0 + smoothstep(0.6, 1.0, fract(warm * 7.0)) / 7.0;
    float glow = mix(mix(warm, step1, 0.7), warm, whole);
    float hot = smoothstep(0.12, 0.95, glow);
    vec3 flame = mix(vec3(0.74, 0.34, 0.42), vec3(1.6, 1.04, 0.5), hot * hot * (0.6 + 0.4 * hot));
    flame = mix(flame, mix(vec3(0.34, 0.42, 0.62), vec3(1.62, 0.92, 0.5), hot), leafy * (1.0 - whole));
    lit1 = mix(lit1, cosy * flame, smoothstep(0.04, 0.5, glow) * free);
    lit1 = mix(lit1, tone * vec3(1.06, 0.96, 0.82), warm * uKeep);
    tone = mix(tone, lit1, uNight);
    vec2 field = foot / ${GRID}.0;
    vec2 beyond = max(abs(field - 0.5) - 0.5, 0.0) * ${GRID}.0;
    float ragged = (texture2D(uGrain, foot * 0.1).g - 0.5) * 0.42 + (texture2D(uGrain, foot * vec2(0.085, 0.1)).b - 0.5) * 0.2;
    vec4 fog = texture2D(uMist, field);
    float off = max(beyond.x, beyond.y);
    float seen = mix(smoothstep(0.38, 0.6, fog.r + ragged * 0.7), smoothstep(0.38, 0.6, fog.b + ragged * 0.7), uBlend);
    seen = max(seen * (1.0 - smoothstep(0.0, 1.5, off)), step(0.4, uKeep));
    float met = smoothstep(0.16, 0.66, fog.a + ragged) * (1.0 - smoothstep(4.0, 14.0, off));
    grey = dot(tone, vec3(0.3, 0.6, 0.1));
    vec3 past = mix(vec3(grey), tone, 0.5 - 0.15 * uNight) * mix(vec3(0.2, 0.23, 0.36), vec3(0.24, 0.26, 0.32), uNight);
    past *= 1.0 + smoothstep(0.16, 0.02, grey) * (1.0 - uNight);
    vec3 never = vec3(0.007, 0.005, 0.017) + vec3(0.02, 0.022, 0.042) * min(grey, 0.5) * (1.0 - 0.6 * uNight);
    vec3 veiled = mix(mix(never, past, met), tone, seen);
    float sandy = smoothstep(-0.04, 0.14, tone.r - tone.g);
    vec3 gone = mix(vec3(0.44, 0.62, 0.82), vec3(0.66, 0.58, 0.78), sandy);
    vec3 lost = max(mix(tone, vec3(grey), -0.06), 0.0) * mix(gone, vec3(0.5, 0.5, 0.62), uNight);
    return mix(mix(tone, lost, 0.45 * smoothstep(0.0, 2.0, off)), veiled, uVeil);
  }`;

export interface Finish {
  /** What the colour is multiplied by out of the light. */
  shade?: string;
  /** 0 gives a crisp painted edge between light and shade, 1 a soft one. */
  soft?: number;
  /** How far brush marks show inside a surface. */
  brush?: number;
  /** Take the fog of the tile it stands on, so a tree is all in or all out. */
  whole?: boolean;
  /** How much of its own colour it keeps at night, for the cast. */
  keep?: number;
  /** Draw it this many tiles nearer the eye than it is, so leaves it brushes never cut it. */
  near?: number;
  /** Take the fog of a spot this far out along the way it faces, so a cliff shows from below. */
  out?: number;
  /** How far leaves stir in the wind. */
  wind?: number;
  /** Shader functions, and the lines that set `diffuseColor`, for a surface that paints itself. */
  own?: { name: string; helpers: string; paint: string; uniforms: Record<string, THREE.IUniform> };
}

const f = (n: number) => n.toFixed(4);

/** Paint a lit material flat: two tones, a brushed edge, no shine. */
export const finish = <T extends THREE.MeshLambertMaterial>(material: T, look: Finish = {}) => {
  const {
    brush = 0.09,
    keep = 0,
    near = 0,
    out = 0,
    own,
    shade = "#b6a9dc",
    soft = 0,
    whole = false,
    wind = 0,
  } = look;

  const tint = { value: new THREE.Color(shade) };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, world, own?.uniforms, {
      uKeep: { value: keep },
      uShade: tint,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt;
        varying vec3 vOwn;
        varying vec2 vFoot;
        uniform float uClock;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec3 root = vec3(0.0);
        #ifdef USE_INSTANCING
          root = instanceMatrix[3].xyz;
        #endif
        vOwn = position + root;
        ${
          wind > 0
            ? `float stir = max(0.0, position.y) * ${f(wind)};
        transformed.x += sin(uClock * 1.7 + root.x * 0.6 + position.y) * stir;
        transformed.z += cos(uClock * 1.3 + root.z * 0.7 + position.x) * stir * 0.7;`
            : ""
        }`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 stood = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stood = instanceMatrix * stood;
        #endif
        vAt = (modelMatrix * stood).xyz;
        ${
          near > 0
            ? `vec4 drawn = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + ${f(near)}, 1.0);
        gl_Position.z = drawn.z / drawn.w * gl_Position.w;`
            : ""
        }
        vFoot = ${whole ? "(modelMatrix * vec4(root, 1.0)).xz" : "vAt.xz"}${out > 0 ? ` + normal.xz * ${f(out)}` : ""};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <shadowmap_pars_fragment>",
        THREE.ShaderChunk.shadowmap_pars_fragment.replace(
          "return fract( 52.9829189",
          "return 0.4 + 0.0 * fract( 52.9829189",
        ),
      )
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt;
        varying vec3 vOwn;
        varying vec2 vFoot;
        uniform vec3 uShade;
        ${ATMOSPHERE}
        ${own?.helpers ?? ""}`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${own?.paint ?? ""}`)
      .replace(
        "#include <opaque_fragment>",
        `vec2 skin = vOwn.xz * 0.21 + vOwn.y * vec2(0.13, 0.19);
        float dab = texture2D(uGrain, skin).g - 0.5;
        float raw = dot(reflectedLight.directDiffuse, vec3(1.0)) / max(0.001, dot(diffuseColor.rgb, vec3(1.0)));
        raw += dab * ${f(0.2 * (1 - soft))};
        float lit = smoothstep(${f(0.15 - soft * 0.17)}, ${f(0.36 + soft * 0.31)}, raw);
        vec3 tone = diffuseColor.rgb * (1.0 + dab * ${f(brush * 3)});
        outgoingLight = mix(tone * uShade, tone * (1.0 + 0.05 * smoothstep(0.62, 0.7, raw)), lit) + emissive;
        outgoingLight = atmosphere(outgoingLight, vFoot, ${whole ? "1.0" : "0.0"});
        #include <opaque_fragment>`,
      );
  };

  material.customProgramCacheKey = () =>
    `paint-${near}-${out}-${brush}-${soft}-${whole}-${wind}-${own?.name ?? ""}`;

  return material;
};

export const painted = (look: Finish = {}) =>
  finish(new THREE.MeshLambertMaterial({ vertexColors: true }), look);

/** Paint for things that stand on the field. */
export const FIELD: Finish = { keep: 0.16, whole: true };

/** One ink pixel at 1080 lines, in half screen heights. */
export const inkWidth = { value: 1 / 540 };

const INK = 2.4;
const TRACE = 4.2;

const TRACED = 2;

const swollen = (wide: number, near: number) => `
  varying vec3 vAt;
  varying vec3 vOut;
  varying vec3 vEye;
  uniform float uWide;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.0);
    vAt = at.xyz;
    vec4 seen = viewMatrix * at;
    vec4 clip = projectionMatrix * seen;
    vec3 out3 = normalize(normalMatrix * normal);
    vOut = out3;
    vEye = -seen.xyz;
    vec2 push = normalize(out3.xy + vec2(0.00001));
    float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
    clip.xy += push * vec2(1.0 / aspect, 1.0) * uWide * ${f(wide)} * clip.w * min(1.0, length(out3.xy) * 1.6);
    vec4 drawn = projectionMatrix * vec4(seen.xy, seen.z + ${f(near)}, 1.0);
    float close = clamp(31.0 / max(1.0, -seen.z), 1.0, 2.2);
    clip.z = (drawn.z / drawn.w + 0.0022 * close * close) * clip.w;
    gl_Position = clip;
  }`;

/** The ink line round the cast: the same body again, inside out and a little larger. */
export const inked = (color: string, near = 0) =>
  new THREE.ShaderMaterial({
    fragmentShader: `
      varying vec3 vAt;
      uniform vec3 uInk;
      uniform float uFade;
      varying vec3 vOut;
      varying vec3 vEye;
      ${ATMOSPHERE}
      void main() {
        if (dot(normalize(vOut), normalize(vEye)) < -0.82) discard;
        gl_FragColor = vec4(atmosphere(uInk, vAt.xz, 0.0), uFade);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    uniforms: {
      ...world,
      uKeep: { value: 0.5 },
      uFade: { value: 1 },
      uInk: { value: new THREE.Color(color) },
      uWide: inkWidth,
    },
    vertexShader: swollen(INK, near),
  });

/** The line round someone behind a tree: drawn only where the tree covers them, and never inside the body. */
export const traced = (color: string, near = 0) => {
  const material = new THREE.ShaderMaterial({
    depthFunc: THREE.GreaterDepth,
    depthWrite: false,
    fragmentShader: `
      uniform vec3 uInk;
      void main() {
        gl_FragColor = vec4(uInk, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    uniforms: { uInk: { value: new THREE.Color(color) }, uWide: inkWidth },
    vertexShader: swollen(TRACE, near),
  });

  return Object.assign(material, {
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilFuncMask: TRACED,
    stencilRef: TRACED,
    stencilWrite: true,
    stencilWriteMask: 0,
  });
};

/** Marks where a body is, seen or not, so that its traced line stays outside it. */
export const tracing = () =>
  Object.assign(new THREE.MeshBasicMaterial({ colorWrite: false }), {
    depthTest: false,
    depthWrite: false,
    stencilRef: TRACED,
    stencilWrite: true,
    stencilWriteMask: TRACED,
    stencilZPass: THREE.ReplaceStencilOp,
  });
