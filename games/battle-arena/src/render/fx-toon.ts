import * as THREE from "three";

const SUN_GLSL = "normalize(vec3(-19.0, 21.0, 11.0))";

export interface ToonLook {
  /** Multiplier for the side away from the sun. */
  shade: number;
  /** Strength of the pale edge light. */
  rim: number;
  /** 0 = smooth clay, 1 = hard two-tone. */
  step: number;
}

/**
 * Solid lit colour for effect matter: cloud balls, pellets, flame blobs. It is
 * opaque, so any number of them overlap without washing out or costing blends.
 */
export const createToonMaterial = (look: ToonLook) => {
  const uniforms = {
    uToonRim: { value: look.rim },
    uToonShade: { value: new THREE.Color().setScalar(look.shade) },
    uToonStep: { value: look.step },
  };

  const mat = new THREE.MeshBasicMaterial();

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vToonN;\nvarying vec3 vToonV;")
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
        varying vec3 vToonV;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 toonN = normalize(vToonN);
        float toonL = dot(toonN, ${SUN_GLSL}) * 0.5 + 0.5;
        float toonLit = mix(toonL, smoothstep(0.36, 0.52, toonL), uToonStep);
        // Colours pushed past 1 are burning: their dark side stays warm.
        float toonHot = smoothstep(1.0, 1.35, max(diffuseColor.r, diffuseColor.g));
        vec3 toonDark = mix(uToonShade, vec3(1.0, 0.72, 0.42), toonHot);
        diffuseColor.rgb *= mix(toonDark, vec3(1.0), toonLit);
        float toonRim = 1.0 - max(0.0, dot(toonN, normalize(-vToonV)));
        diffuseColor.rgb += toonRim * toonRim * toonRim * uToonRim * toonLit;`,
      );
  };

  mat.customProgramCacheKey = () => "fx-toon";

  return mat;
};
