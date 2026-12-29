import * as THREE from "three";

import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";

const GRAIN = 256;
const GLOWS = 12;
const PEEKS = 12;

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
  uGlow: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) },
  uGrain: { value: grain() },
  uMist: { value: new THREE.Texture() },
  uNight: { value: 0 },
  uPeek: { value: Array.from({ length: PEEKS }, () => new THREE.Vector4()) },
};

/** Open the leaves over these bodies: where on screen, how far from the eye, how wide. */
export const setPeeks = (spots: THREE.Vector4[]) => {
  for (const [i, peek] of world.uPeek.value.entries()) {
    const spot = spots[i];

    if (spot) {
      peek.copy(spot);
    } else {
      peek.set(0, 0, 0, 0);
    }
  }
};

/** Night falls over every painted surface, warm round the lights given (x, y, reach). */
export const setNightfall = (night: number, lights: { x: number; y: number; r: number }[]) => {
  world.uNight.value = night;

  for (const [i, glow] of world.uGlow.value.entries()) {
    const light = lights[i];
    glow.set(light?.x ?? 0, light?.y ?? 0, light?.r ?? 0);
  }
};

/** Shared by every painted shader: fog of war, then night. */
export const ATMOSPHERE = `
  uniform sampler2D uMist;
  uniform sampler2D uGrain;
  uniform float uClock;
  uniform float uNight;
  uniform float uBlend;
  uniform vec3 uGlow[${GLOWS}];
  uniform float uKeep;
  vec3 atmosphere(vec3 tone, vec2 foot, float whole) {
    float brushed = texture2D(uGrain, foot * 0.1).g - 0.5 + (texture2D(uGrain, foot * vec2(0.085, 0.1)).b - 0.5) * 0.7;
    float cool = 0.0;
    float dark = 1.0;
    for (int i = 0; i < ${GLOWS}; i++) {
      vec3 g = uGlow[i];
      if (g.z != 0.0) {
        float near = clamp(1.0 - distance(foot, g.xy) / abs(g.z) + brushed * 0.16 * (1.0 - whole), 0.0, 1.0);
        near *= near * (3.0 - 2.0 * near);
        if (g.z > 0.0) { dark *= 1.0 - near; } else { cool = near; }
      }
    }
    float warm = 1.0 - dark;
    float grey = dot(tone, vec3(0.3, 0.6, 0.1));
    float leafy = smoothstep(0.02, 0.2, max(tone.g, tone.b) - tone.r);
    float ruddy = smoothstep(0.04, 0.3, tone.r - tone.b);
    float value = mix(0.5, 1.3, smoothstep(0.12, 0.72, grey));
    vec3 stuff = mix(vec3(grey), tone, mix(0.34, 0.72, whole));
    vec3 tint = mix(vec3(0.13, 0.15, 0.66), mix(vec3(0.15, 0.13, 0.62), vec3(0.36, 0.17, 0.58), whole), ruddy);
    tint = mix(tint, vec3(0.025, 0.165, 0.66), leafy);
    vec3 moon = stuff * tint * value + vec3(0.003, 0.009, 0.042);
    moon = mix(moon, tone * vec3(0.9, 0.86, 1.06), uKeep);
    float free = 1.0 - uKeep;
    vec3 lit1 = moon + stuff * vec3(0.1, 0.2, 0.3) * cool * free;
    lit1 = mix(lit1, tone * vec3(0.72, 0.2, 0.34), smoothstep(0.02, 0.4, warm) * 0.75 * free);
    lit1 = mix(lit1, tone * vec3(1.22, 0.72, 0.3), smoothstep(0.2, 0.85, warm) * free);
    lit1 = mix(lit1, tone * vec3(1.06, 0.96, 0.82), warm * uKeep);
    tone = mix(tone, lit1, uNight);
    vec2 field = foot / ${GRID}.0;
    vec2 beyond = max(abs(field - 0.5) - 0.5, 0.0) * ${GRID}.0;
    float ragged = (texture2D(uGrain, foot * 0.1).g - 0.5) * 0.42 + (texture2D(uGrain, foot * vec2(0.085, 0.1)).b - 0.5) * 0.2;
    vec4 fog = texture2D(uMist, field);
    float seen = mix(smoothstep(0.47, 0.51, fog.r + ragged), smoothstep(0.47, 0.51, fog.b + ragged), uBlend);
    seen = mix(seen, 0.55, smoothstep(0.0, 2.0, max(beyond.x, beyond.y)));
    grey = dot(tone, vec3(0.3, 0.6, 0.1));
    float sandy = smoothstep(-0.04, 0.14, tone.r - tone.g);
    vec3 gone = mix(vec3(0.44, 0.62, 0.82), vec3(0.66, 0.58, 0.78), sandy);
    vec3 lost = max(mix(tone, vec3(grey), -0.06), 0.0) * mix(gone, vec3(0.5, 0.5, 0.62), uNight);
    return mix(lost, tone, seen);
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
  /** Draw it this many tiles nearer the eye than it stands, to show through what hides it. */
  near?: number;
  /** Open round whoever stands behind it. */
  peek?: boolean;
  /** How far leaves stir in the wind. */
  wind?: number;
  /** Shader functions, and the lines that set `diffuseColor`, for a surface that paints itself. */
  own?: { name: string; helpers: string; paint: string; uniforms: Record<string, THREE.IUniform> };
}

const f = (n: number) => n.toFixed(4);

const PEEK = `
  uniform vec4 uPeek[${PEEKS}];
  varying float vDeep;
  float peek() {
    float edge = 9.0;
    float ragged = (texture2D(uGrain, gl_FragCoord.xy * 0.004).g - 0.5) * 0.75;
    for (int i = 0; i < ${PEEKS}; i++) {
      vec4 at = uPeek[i];
      if (at.w > 1.0 && vDeep < at.z - 0.5) {
        edge = min(edge, distance(gl_FragCoord.xy, at.xy) / at.w + ragged);
      }
    }
    if (edge < 1.0) discard;
    return edge;
  }`;

/** Paint a lit material flat: two tones, a brushed edge, no shine. */
export const finish = <T extends THREE.MeshLambertMaterial>(material: T, look: Finish = {}) => {
  const {
    brush = 0.09,
    keep = 0,
    near = 0,
    own,
    peek = false,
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
        ${peek ? "varying float vDeep;" : ""}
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
        ${peek ? "vDeep = -mvPosition.z;" : ""}
        ${
          near > 0
            ? `vec4 drawn = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + ${f(near)}, 1.0);
        gl_Position.z = (drawn.z / drawn.w) * gl_Position.w;`
            : ""
        }
        vFoot = ${whole ? "(modelMatrix * vec4(root, 1.0)).xz" : "vAt.xz"};`,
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
        ${peek ? PEEK : ""}
        ${own?.helpers ?? ""}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\n${own?.paint ?? ""}\n${peek ? "diffuseColor.rgb *= mix(0.62, 1.0, step(1.1, peek()));" : ""}`,
      )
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
        ${
          keep > 0.4
            ? `float edge = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        float above = dot(normalize(normal), normalize(vec3(-0.35, 0.9, 0.0)));
        outgoingLight = mix(outgoingLight, vec3(0.62, 0.68, 1.0), uNight * 0.75 * smoothstep(0.52, 0.6, edge) * smoothstep(0.1, 0.3, above));`
            : ""
        }
        #include <opaque_fragment>`,
      );
  };

  material.customProgramCacheKey = () =>
    `paint-${peek}-${brush}-${soft}-${whole}-${wind}-${near}-${keep > 0.4}-${own?.name ?? ""}`;

  return material;
};

export const painted = (look: Finish = {}) =>
  finish(new THREE.MeshLambertMaterial({ vertexColors: true }), look);

/** The stencil mark of things a body still shows behind. */
export const WALL = 8;

/** Paint for a wall: a body behind it shows through as a flat shape. */
export const walled = () => {
  const material = painted({ keep: 0.16, whole: true });
  material.stencilWrite = true;
  material.stencilRef = WALL;
  material.stencilZPass = THREE.ReplaceStencilOp;

  return material;
};

/** One ink pixel at 1080 lines, in half screen heights. */
export const inkWidth = { value: 1 / 540 };

const INK = 2.4;

/** The ink line round the cast: the same body again, inside out and a little larger. */
export const inked = (color: string, near = 0) =>
  new THREE.ShaderMaterial({
    fragmentShader: `
      varying vec3 vAt;
      uniform vec3 uInk;
      uniform float uFade;
      ${ATMOSPHERE}
      void main() {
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
    vertexShader: `
      varying vec3 vAt;
      uniform float uWide;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        vAt = at.xyz;
        vec4 seen = viewMatrix * at;
        vec4 clip = projectionMatrix * seen;
        vec3 out3 = normalize(normalMatrix * normal);
        vec2 push = normalize(out3.xy + vec2(0.00001));
        float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
        clip.xy += push * vec2(1.0 / aspect, 1.0) * uWide * ${f(INK)} * clip.w * min(1.0, length(out3.xy) * 1.6);
        vec4 drawn = projectionMatrix * vec4(seen.xy, seen.z + ${f(near)}, 1.0);
        clip.z = (drawn.z / drawn.w + 0.0022) * clip.w;
        gl_Position = clip;
      }`,
  });
