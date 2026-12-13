import * as THREE from "three";

import { WORLD_W, WORLD_H } from "../shared/constants.ts";
import { Rng } from "../shared/rng.ts";
import { PARK_TRAIL } from "./park-trail.ts";

const makeField = () => {
  const size = 128;
  const rng = new Rng(513);
  const data = new Uint8Array(size * size * 2);

  const noise = (n: number) => {
    const knots = Float32Array.from({ length: n * n }, () => rng.next());
    const at = (x: number, y: number) => knots[(y % n) * n + (x % n)] ?? 0;

    return (x: number, y: number) => {
      const u = (x * n) / size;
      const v = (y * n) / size;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const t = THREE.MathUtils.smoothstep(u - i, 0, 1);
      const row = (r: number) => THREE.MathUtils.lerp(at(i, r), at(i + 1, r), t);

      return THREE.MathUtils.lerp(row(j), row(j + 1), THREE.MathUtils.smoothstep(v - j, 0, 1));
    };
  };

  const broad = noise(4);
  const fine = noise(17);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 2;
      data[i] = 170 * broad(x, y) + 85 * fine(x, y);
      data[i + 1] = rng.next() * 255;
    }
  }

  const field = new THREE.DataTexture(data, size, size, THREE.RGFormat);
  field.wrapS = THREE.RepeatWrapping;
  field.wrapT = THREE.RepeatWrapping;
  field.generateMipmaps = true;
  field.minFilter = THREE.LinearMipmapLinearFilter;
  field.magFilter = THREE.LinearFilter;
  field.needsUpdate = true;

  return field;
};

let field: THREE.DataTexture | undefined;

type ParkFamily = "grove" | "hedge" | "tile" | "tree" | "planter";

export const parkFamily = (url: string) => {
  if (url.endsWith("/props/planter.glb")) {
    return "planter";
  }

  if (url.endsWith("park-base-decorated-trees.glb")) {
    return "grove";
  }

  if (url.endsWith("park-base-decorated-bushes.glb")) {
    return "hedge";
  }

  if (url.includes("/parks/park-")) {
    return "tile";
  }

  return /\/props\/kk-(?:tree|bush)-/u.test(url) ? "tree" : null;
};

export const finishParkMaterial = (
  mat: THREE.MeshStandardMaterial,
  family: ParkFamily,
  shade: THREE.DataTexture,
) => {
  const planted = family === "grove";
  const thicket = family === "hedge";
  const planter = family === "planter";
  const tile = planted || thicket || family === "tile";
  mat.roughness = 0.95;
  mat.customProgramCacheKey = () => `park-${family}`;
  mat.onBeforeCompile = (shader) => {
    field ??= makeField();
    shader.uniforms.uParkShade = { value: shade };
    shader.uniforms.uParkField = { value: field };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vPark;")
      .replace(
        "#include <begin_vertex>",
        `
#include <begin_vertex>
// Bend in local space before both Three's projection and the texture lookup.
${
  planted || thicket || (!tile && !planter)
    ? `
#if defined(USE_BATCHING) || defined(USE_INSTANCING)
  #ifdef USE_BATCHING
    vec2 groveOrigin = batchingMatrix[3].xz;
  #else
    vec2 groveOrigin = instanceMatrix[3].xz;
  #endif
  vec2 variation = fract(groveOrigin * vec2(0.137,0.279) + groveOrigin.yx*0.347) - 0.5;
  // A continuous local gradient keeps seams joined across shared crowns.
  float habit = dot(variation,transformed.xz);
  float tip = max(transformed.y - ${thicket ? "0.105" : "0.36"},0.0);
  transformed += tip*vec3(variation.x*0.21,variation.y*0.39+habit*0.41,variation.y*0.17);
#endif`
    : ""
}
vec4 parkPos = vec4(transformed,1.0);
#ifdef USE_BATCHING
  parkPos = batchingMatrix * parkPos;
#endif
#ifdef USE_INSTANCING
  parkPos = instanceMatrix * parkPos;
#endif
// The park kit's base is 0.10 high in template space.
vPark = vec4((modelMatrix * parkPos).xyz, ${tile ? "smoothstep(0.101, 0.16, position.y)" : "1.0"});
`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec4 vPark;\nuniform sampler2D uParkField;\nuniform sampler2D uParkShade;\n${tile ? PARK_TRAIL : ""}`,
      )
      .replace(
        "#include <color_fragment>",
        `
#include <color_fragment>
// Palette greens only. Paths, lamps, flowers and bark keep their authored colors.
float plant = smoothstep(0.035, 0.105, diffuseColor.g - max(diffuseColor.r, 0.69 * diffuseColor.b));
vec2 patchUV = vPark.xz + vPark.y * vec2(0.51, 0.73);
float patchField = texture2D(uParkField, patchUV / 24.0).r;
vec2 leafField = texture2D(uParkField, patchUV / 3.7).rg;
float warm = smoothstep(0.23, 0.78, patchField);
float up = transformDirectionByInverseViewMatrix(vNormal, viewMatrix).y;
vec3 grass = mix(vec3(0.095,0.265,0.048), vec3(0.36,0.52,0.095), warm);
vec3 leaves = mix(vec3(0.035,0.155,0.086), vec3(0.21,0.43,0.044),
  smoothstep(-0.43,1.18,up + 0.65 * (warm - 0.5)));
// Cool coastal stands and warm exposed crowns, with small leaf clusters
// using the same filtered field. No additional samples at either tier.
leaves *= mix(vec3(0.78,0.96,1.12),vec3(1.23,1.06,0.84),warm);
leaves *= 0.88 + 0.24 * smoothstep(0.37,0.63,leafField.r);
// Warmer high foliage and layered, scalloped highlights on nearby crowns.
vec2 leafUV = patchUV * vec2(1.85,2.7);
leafUV.x += 0.5*mod(floor(leafUV.y),2.0);
vec2 leaf = fract(leafUV) - 0.5;
float fleck = 1.0 - smoothstep(0.28,0.47,length(leaf*vec2(0.86,1.36)));
float closeLeaf = 1.0-smoothstep(0.12,0.58,length(fwidth(leafUV)));
leaves *= 1.0 + closeLeaf*(fleck-0.32)*0.31;
${
  thicket || planted
    ? `// Ochre tips along the sunniest parts of the grove.
float gold = smoothstep(0.64,0.9,patchField+leafField.r*0.08);
leaves = mix(leaves, vec3(0.56,0.38,0.046)*(0.73+0.48*up),gold*0.74);`
    : ""
}
${
  thicket
    ? `// Small clusters of coastal pinks sit on the hedge canopy.
float buds = smoothstep(0.61,0.74,leafField.r)*smoothstep(-0.05,0.72,up);
leaves = mix(leaves,vec3(0.95,0.32,0.42),buds*fleck*closeLeaf);`
    : ""
}
vec3 green = mix(grass, leaves, vPark.w);
green *= 0.77 + 0.46 * leafField.r + 0.23 * (leafField.g - 0.5);
${
  planter
    ? `// Warm floral accents on low cool-coloured shrubs break up roadside rows.
float shrub = smoothstep(0.025,0.12,diffuseColor.b - diffuseColor.r)*plant*vPark.w;
float flower = smoothstep(0.64,0.81,leafField.r);
green = mix(green, mix(vec3(0.8,0.19,0.18),vec3(1.0,0.62,0.13),warm),shrub*flower);
`
    : ""
}
float wood = smoothstep(0.04,0.16,diffuseColor.r-diffuseColor.g) * vPark.w;
vec3 bark = mix(vec3(0.117,0.061,0.037), vec3(0.33,0.194,0.083),leafField.r);
${
  planted || (!tile && !planter)
    ? `// Vertically stretched grain is stable in world space at every LOD.
vec2 barkUv = vec2(dot(vPark.xz,vec2(1.36,1.71)) + 0.043*vPark.y, vPark.y*0.105);
float furrow = texture2D(uParkField,barkUv).r;
bark *= 0.52 + 0.86*furrow + 0.19*smoothstep(0.38,0.49,furrow);`
    : ""
}
diffuseColor.rgb = mix(diffuseColor.rgb, bark, wood*0.88);
diffuseColor.rgb = mix(diffuseColor.rgb, green, plant);
${
  tile
    ? `float occlusion = texture2D(uParkShade, vPark.xz / vec2(${WORLD_W.toFixed(1)}, ${WORLD_H.toFixed(1)}) + 0.5).r;
diffuseColor.rgb = parkTrail(diffuseColor.rgb, vPark.xz, leafField.r, occlusion, plant * (1.0 - vPark.w));
diffuseColor.rgb *= 1.0 - 0.52 * occlusion * (1.0 - vPark.w);`
    : ""
}
`,
      );
  };
};
