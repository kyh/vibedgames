import * as T from "three";
import { MATH } from "./glow.ts";
import { RANDOM } from "./noise.ts";

export interface SolidOptions {
  /** GLSL before `main` of the vertex shader: attributes, varyings and `vec3 place()`, a point in the world. */
  vertex: string;
  /** GLSL before `main` of the fragment shader. */
  head: string;
  /** GLSL that may change `diffuseColor`, `normal`, `roughnessFactor` and `totalEmissiveRadiance`. */
  paint: string;
  uniforms: Record<string, T.IUniform>;
  roughness?: number;
  /** A mark that lies on the floor: `diffuseColor.a` says how much of it is covered. */
  mark?: boolean;
}

/**
 * A material the scene lights and shadows like any other, for a swarm whose shader places every
 * corner itself. `depth` draws the same shape into the shadows.
 */
export const solid = (options: SolidOptions) => {
  const { head, mark = false, paint, roughness = 0.94, uniforms, vertex } = options;

  const place = (shader: T.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${MATH}${RANDOM}${vertex}`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal=vec3(0.,1.,0.);")
      .replace("#include <begin_vertex>", "vec3 transformed=place();");
  };

  const material = new T.MeshStandardMaterial({
    depthWrite: !mark,
    forceSinglePass: true,
    flatShading: true,
    polygonOffset: mark,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    roughness,
    side: T.DoubleSide,
    transparent: mark,
  });

  material.onBeforeCompile = (shader) => {
    place(shader);

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${MATH}${RANDOM}${head}`)
      .replace("#include <emissivemap_fragment>", `{\n${paint}\n}`);
  };

  material.customProgramCacheKey = () => vertex + paint;
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide });
  depth.onBeforeCompile = place;
  depth.customProgramCacheKey = () => vertex;

  return { depth, material };
};

/** GLSL for fragments: stone, read from three sides so no face is smeared. */
export const STONE = `
vec4 threefold(sampler2D map,vec3 p,vec3 way){
  vec3 side=abs(way);side*=side;side/=side.x+side.y+side.z+1e-4;
  return texture2D(map,p.zy)*side.x+texture2D(map,p.xz)*side.y+texture2D(map,p.xy)*side.z;
}
`;
