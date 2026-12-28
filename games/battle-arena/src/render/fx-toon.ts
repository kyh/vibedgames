import * as THREE from "three";
import { inTheWayGlsl, HERO_AT, HERO_SHOWN, OTHERS_AT } from "./forest/clay.ts";
import { fxClock } from "./fx-shaders.ts";
import { SUN_GLSL } from "./sun.ts";

export interface ToonLook {
  /** Multiplier for the side away from the sun. */
  shade: number;
  /** Tint of that side. Defaults to a plain darkening. */
  cool?: number;
  /** Lit from above as well as from the sun, for round soft matter. */
  soft?: boolean;
  /** Shrink out of the way in front of the lens and the local hero. "body" also
   *  makes way right in front of the hero, for smoke that bursts on top of them. */
  clear?: boolean | "body";
  /** Strength of the pale edge light. */
  rim: number;
  /** 0 = smooth clay, 1 = hard two-tone. */
  step: number;
  /** The shape carries `aCrease` (0 in its folds, 1 on its lobes) and each copy
   *  an `aHeat`: how hot its folds burn, and how far it has come apart along them. */
  lobed?: boolean;
  /** Worked matter: broken tone and a few hairline cracks. */
  grain?: boolean;
  /** Lit from inside: a hot heart, a red skin and a tip that licks about. */
  fire?: boolean;
  /** Crystal: light gathers in the heart and the root, and runs along the cracks. */
  gem?: boolean;
}

/**
 * Solid lit colour for effect matter: cloud balls, pellets, flame blobs. It is
 * opaque, so any number of them overlap without washing out or costing blends.
 */
export const createToonMaterial = (look: ToonLook) => {
  const uniforms = {
    uHero: HERO_AT,
    uHeroShown: HERO_SHOWN,
    uOthers: OTHERS_AT,
    uToonClock: fxClock,
    uToonRim: { value: look.rim },
    uToonShade: { value: new THREE.Color(look.cool ?? 0xff_ff_ff).multiplyScalar(look.shade) },
    uToonStep: { value: look.step },
  };

  const mat = new THREE.MeshBasicMaterial();

  mat.defines = {
    ...(look.clear !== undefined && look.clear !== false && { TOON_CLEAR: "" }),
    ...(look.clear === "body" && { TOON_CLEAR_BODY: "" }),
    ...(look.soft === true && { TOON_SOFT: "" }),
    ...(look.lobed === true && { TOON_LOBED: "" }),
    ...(look.fire === true && { TOON_FIRE: "" }),
    ...(look.grain === true && { TOON_GRAIN: "" }),
    ...(look.gem === true && { TOON_GEM: "" }),
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vToonN;
        varying vec3 vToonV;
        #ifdef TOON_GRAIN
          varying vec3 vToonP;
        #endif
        #ifdef TOON_GEM
          varying float vGemUp;
        #endif
        #ifdef TOON_LOBED
          attribute float aCrease;
          attribute vec2 aHeat;
          varying float vCrease;
          varying vec2 vHeat;
        #endif
        #ifdef TOON_FIRE
          uniform float uToonClock;
        #endif
        #ifdef TOON_CLEAR
          uniform vec3 uHero;
          uniform float uHeroShown;
          uniform vec4 uOthers[5];
        #endif`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #if defined(TOON_GRAIN) && defined(USE_INSTANCING)
          vToonP = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + instanceMatrix[3].x * 3.0;
        #endif
        #ifdef TOON_GEM
          vGemUp = position.y;
        #endif
        #ifdef TOON_LOBED
          vCrease = aCrease;
          vHeat = aHeat;
        #endif
        #if defined(TOON_FIRE) && defined(USE_INSTANCING)
          float lick = position.y * position.y;
          float beat = uToonClock * 11.0 - position.y * 5.0 + instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 5.3;
          transformed.x += sin(beat) * 0.2 * lick;
          transformed.z += cos(beat * 0.83) * 0.14 * lick;
          transformed.y += sin(beat * 1.7) * 0.12 * lick;
        #endif
        #if defined(TOON_CLEAR) && defined(USE_INSTANCING)
          if (uHeroShown > 0.5) {
            ${inTheWayGlsl("(modelMatrix * instanceMatrix[3]).xyz - cameraPosition")}
            float small = 0.6 * hide;
            #ifdef TOON_FIRE
              // A flame at your own feet stands low, or it swallows the body behind it.
              vec2 fromHero = instanceMatrix[3].xz - uHero.xz;
              float toEye = dot(fromHero, normalize(cameraPosition.xz - uHero.xz));
              small = max(small, 0.78 * smoothstep(1.7, 1.0, length(fromHero)) * smoothstep(-0.5, 0.0, toEye));
            #endif
            #ifdef TOON_CLEAR_BODY
              // By its own size: a ball as wide as the hero has to clear out from further off.
              float girth = 0.36 * length(instanceMatrix[0].xyz);
              small = max(small, 0.82 * smoothstep(1.25 + girth, 0.45 + girth, off) * smoothstep(far + 0.2, far - 0.6, along - 0.6 * girth));
              for (int i = 0; i < 5; i++) {
                vec3 to = uOthers[i].xyz - cameraPosition;
                float reach = length(to);
                float upTo = dot(rel, to) / reach;
                float beside = length(rel - to / reach * upTo);
                small = max(small, uOthers[i].w * 0.72 * smoothstep(1.0 + girth, 0.4 + girth, beside) * smoothstep(reach + 0.2, reach - 0.6, upTo - 0.6 * girth));
              }
            #endif
            transformed *= 1.0 - small;
          }
        #endif`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec3 toonN = normal;
        #ifdef USE_INSTANCING
          mat3 toonM = mat3(instanceMatrix);
          toonN /= vec3(dot(toonM[0], toonM[0]), dot(toonM[1], toonM[1]), dot(toonM[2], toonM[2])) + 1e-6;
          toonN = toonM * toonN;
        #endif
        vToonN = mat3(modelMatrix) * toonN;
        vToonV = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uToonShade;
        uniform float uToonRim;
        uniform float uToonStep;
        varying vec3 vToonN;
        varying vec3 vToonV;
        #ifdef TOON_GRAIN
          varying vec3 vToonP;
          float grit(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          float worn(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            vec4 low = vec4(grit(i), grit(i + vec3(1, 0, 0)), grit(i + vec3(0, 1, 0)), grit(i + vec3(1, 1, 0)));
            vec4 high = vec4(grit(i + vec3(0, 0, 1)), grit(i + vec3(1, 0, 1)), grit(i + vec3(0, 1, 1)), grit(i + vec3(1, 1, 1)));
            vec4 across = mix(low, high, f.z);
            return mix(mix(across.x, across.y, f.x), mix(across.z, across.w, f.x), f.y);
          }
        #endif
        #ifdef TOON_GEM
          varying float vGemUp;
        #endif
        #ifdef TOON_LOBED
          varying float vCrease;
          varying vec2 vHeat;
        #endif`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 toonN = normalize(vToonN);
        #ifdef TOON_GEM
          vec3 dye = diffuseColor.rgb;
        #endif
        #ifdef TOON_GRAIN
          float coarse = worn(vToonP * 5.0);
          diffuseColor.rgb *= 0.72 + 0.4 * coarse + 0.2 * worn(vToonP * vec3(23.0, 9.0, 23.0));
          diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.012, 0.035, abs(coarse - 0.5)));
        #endif
        float toonL = dot(toonN, ${SUN_GLSL}) * 0.5 + 0.5;
        float toonLit = mix(toonL, smoothstep(0.36, 0.52, toonL), uToonStep);
        #ifdef TOON_SOFT
          toonLit = smoothstep(0.26, 0.86, toonL * 0.55 + (toonN.y * 0.5 + 0.5) * 0.45);
        #endif
        // Colours pushed past 1 are burning: their dark side stays warm.
        float toonHot = smoothstep(1.0, 1.35, max(diffuseColor.r, diffuseColor.g));
        vec3 toonDark = mix(uToonShade, vec3(0.62, 0.2, 0.08), toonHot);
        diffuseColor.rgb *= mix(toonDark, vec3(1.0), toonLit);
        float toonRim = 1.0 - max(0.0, dot(toonN, normalize(-vToonV)));
        diffuseColor.rgb += toonRim * toonRim * uToonRim * mix(0.55, 1.0, toonLit);
        #ifdef TOON_GEM
          float inside = pow(1.0 - toonRim, 1.6);
          float root = 1.0 - smoothstep(0.0, 0.85, vGemUp);
          float seam = 1.0 - smoothstep(0.012, 0.045, abs(coarse - 0.5));
          vec3 deep = dye * mix(vec3(0.5, 0.44, 0.62), vec3(1.0), toonLit);
          diffuseColor.rgb = mix(diffuseColor.rgb, deep, 0.6);
          diffuseColor.rgb += (dye + 0.1) * inside * root * mix(0.55, 1.0, toonLit) * 1.1;
          diffuseColor.rgb += dye * seam * 0.7 + (dye * 0.5 + 0.14) * pow(toonRim, 3.5) * toonLit;
        #endif
        #ifdef TOON_FIRE
          float heart = smoothstep(0.3, 0.92, 1.0 - toonRim);
          diffuseColor.rgb = vColor.rgb * mix(vec3(1.05, 0.42, 0.24), vec3(1.4, 1.12, 0.22), heart);
        #endif
        #ifdef TOON_LOBED
          if (vCrease < vHeat.y * 0.62 - 0.02) discard;
          float fold = 1.0 - smoothstep(0.0, 0.8, vCrease);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.7, 0.78), fold * (1.0 - vHeat.x));
          float burn = smoothstep(0.8 - vHeat.x * 0.72, 1.25 - vHeat.x * 0.6, fold);
          vec3 ember = mix(vec3(1.5, 0.34, 0.03), vec3(2.5, 1.12, 0.1), burn * vHeat.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, ember, burn * smoothstep(0.0, 0.2, vHeat.x));
        #endif`,
      );
  };

  mat.customProgramCacheKey = () => "fx-toon";

  return mat;
};
