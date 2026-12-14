import * as THREE from "three";

import { WORLD_W, WORLD_H } from "../shared/constants.ts";
import { Rng } from "../shared/rng.ts";
import { BOTANICAL_U, FOLIAGE_V, SHRUB_CENTERS } from "./park-grove.ts";
import { PARK_TRAIL } from "./park-trail.ts";

const paintSprays = (pixels: Uint8Array, size: number, rng: Rng) => {
  for (let i = 0; i < 68; i += 1) {
    const baseX = rng.int(size);
    const baseY = rng.int(size);
    const lean = rng.range(0, Math.PI * 2);

    for (let j = -1; j <= 1; j += 1) {
      const angle = lean + j * rng.range(0.83, 1.26);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const radius = rng.range(2.25, 4.4);
      const strength = rng.range(0.65, 1);

      for (let row = -8; row <= 8; row += 1) {
        for (let col = -8; col <= 8; col += 1) {
          const u = (dx * col + dy * row) / radius - 0.92;
          const v = (dx * row - dy * col) / radius;
          const bladeDistance = u * u + 2.45 * Math.abs(v);
          const coverage = 1 - THREE.MathUtils.smoothstep(bladeDistance, 0.55, 1.26);
          const x = (baseX + col + size) % size;
          const y = (baseY + row + size) % size;
          const k = (x + y * size) * 2 + 1;
          const ink = coverage * strength * (v > 0 ? 255 : 183);
          pixels[k] = Math.max(pixels[k] ?? 0, ink);
        }
      }
    }
  }
};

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
    }
  }

  paintSprays(data, size, rng);

  const field = new THREE.DataTexture(data, size, size, THREE.RGFormat);
  field.wrapS = THREE.RepeatWrapping;
  field.wrapT = THREE.RepeatWrapping;
  field.generateMipmaps = true;
  field.minFilter = THREE.LinearMipmapLinearFilter;
  field.magFilter = THREE.LinearFilter;
  field.needsUpdate = true;

  return field;
};

const roadsidePlant = (family: ParkFamily) => {
  if (family === "tree") {
    return `
  // The hillside templates use signed normalized coordinates, with roots at -1.
  float group = fract(dot(groveOrigin,vec2(0.016,0.011)));
  float clearing = smoothstep(0.22,0.52,fract(dot(groveOrigin,vec2(-0.047,0.033))));
  float spire = smoothstep(0.44,0.7,group+variation.x*0.48)*clearing;
  float layer = smoothstep(-0.38,0.86,position.y);
  transformed.xz *= 1.0 - spire*(0.21+0.59*layer);
  transformed.y += max(position.y+0.44,0.0)*(spire*(1.07+0.81*variation.y)-0.11);
  transformed.x += 0.12*layer*variation.x;`;
  }

  if (family === "planter") {
    return `
  float bed = smoothstep(-0.08,0.3,position.y);
  float lift = fract(dot(groveOrigin,vec2(0.314,0.573)));
  float spray = sin(dot(position.xz,vec2(7.0,4.0))+lift*6.28);
  float upright = smoothstep(0.28,0.83,lift);
  transformed.y += bed*mix(-0.21+0.06*spray,0.62+0.29*spray,upright);
  transformed.xz *= 1.0+bed*(0.21-0.29*upright);
  transformed.x += bed*variation.x*0.34;`;
  }

  return "";
};

const grovePalette = `
float shrubId(float u) {
  return floor(fract(u*50.0+0.015)*20.0);
}

float patchSeed(float id, vec2 origin) {
  return fract(dot(origin,vec2(0.0131,0.0193)) + id*0.61803);
}

const vec2 shrubCenters[${SHRUB_CENTERS.length}] = vec2[](
  ${SHRUB_CENTERS.map(([x, z]) => `vec2(${x},${z})`).join(",")}
);

vec3 gardenColor(vec2 atlas, float seed) {
  vec3 bottom = vec3(0.04,0.12,0.038);
  vec3 top = vec3(0.47,0.66,0.08);
  if (atlas.x < ${BOTANICAL_U.blossom + 0.01}) {
    bottom = vec3(1.0,0.48,0.018);
    float hue=fract(seed*5.73);
    top = mix(vec3(0.94,0.18,0.45), vec3(1.0,0.81,0.36),smoothstep(0.16,0.42,hue));
    top = mix(top,vec3(0.91,0.84,1.0),smoothstep(0.54,0.7,hue));
    float bud=smoothstep(0.77,0.81,hue);
    top=mix(top,vec3(0.46,0.71,0.19),bud);
    bottom=mix(bottom,vec3(0.12,0.43,0.07),bud);
  } else if (atlas.x < ${BOTANICAL_U.cypress + 0.01}) {
    bottom = vec3(0.019,0.10,0.062);
    top = vec3(0.28,0.54,0.117);
  } else if (atlas.x < ${BOTANICAL_U.eucalyptus + 0.01}) {
    bottom = vec3(0.028,0.145,0.11);
    top = vec3(0.195,0.56,0.218);
  } else if (atlas.x < ${BOTANICAL_U.fern + 0.01}) {
    bottom = vec3(0.014,0.117,0.058);
    top = vec3(0.477,0.78,0.158);
  } else if (atlas.x < ${BOTANICAL_U.oak + 0.01}) {
    top = mix(vec3(0.36,0.58,0.055),vec3(0.90,0.53,0.073),smoothstep(0.60,0.96,seed));
  } else if (atlas.x < ${BOTANICAL_U.pine + 0.01}) {
    bottom = vec3(0.012,0.087,0.066);
    top = vec3(0.115,0.425,0.208);
  } else {
    bottom = vec3(0.038,0.138,0.112);
    top = vec3(0.245,0.535,0.103);
  }
  if (atlas.x > 0.13 || (atlas.x > 0.07 && atlas.x < 0.09)) {
    float cool = smoothstep(0.35,0.92,seed);
    bottom = mix(vec3(0.026,0.09,0.025), vec3(0.018,0.115,0.104),cool);
    top = mix(vec3(0.57,0.78,0.095),vec3(0.147,0.57,0.33),cool);
    top = mix(top,vec3(0.94,0.315,0.15),1.0-smoothstep(0.015,0.12,seed));
  } else if (atlas.x > 0.09 && atlas.x < 0.11) {
    float blush = smoothstep(0.73,0.86,seed);
    bottom = mix(bottom,vec3(0.4,0.067,0.11),blush);
    top = mix(top,vec3(1.0,0.665,0.655),blush);
  }
  return mix(bottom,top,atlas.y / ${FOLIAGE_V});
}
`;

let field: THREE.DataTexture | undefined;

type ParkFamily = "grove" | "hedge" | "tile" | "tree" | "bush" | "planter";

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

  if (url.includes("/props/kk-bush-")) {
    return "bush";
  }

  return url.includes("/props/kk-tree-") ? "tree" : null;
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
  const grove = planted || thicket;
  const hillside = family === "tree" || family === "bush";
  const paletteVarying = grove || hillside ? "varying vec3 vGarden;" : "";
  mat.roughness = 0.95;
  mat.customProgramCacheKey = () => `park-${family}`;
  mat.onBeforeCompile = (shader) => {
    field ??= makeField();
    shader.uniforms.uParkShade = { value: shade };
    shader.uniforms.uParkField = { value: field };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec4 vPark;\n${paletteVarying}\n${grove ? grovePalette : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        `
#include <begin_vertex>
// Bend in local space before both Three's projection and the texture lookup.
${
  family === "tile"
    ? ""
    : `
#if defined(USE_BATCHING) || defined(USE_INSTANCING)
  #ifdef USE_BATCHING
    vec2 groveOrigin = batchingMatrix[3].xz;
  #else
    vec2 groveOrigin = instanceMatrix[3].xz;
  #endif
  vec2 variation = fract(groveOrigin * vec2(0.137,0.279) + groveOrigin.yx*0.347) - 0.5;
${
  grove
    ? `
  float shrub = shrubId(uv.x);
  if (uv.x < 0.15 && shrub > 0.5 && shrub < 6.5) {
    float seed = patchSeed(shrub,groveOrigin);
    vec2 pivot = shrubCenters[int(shrub)-1];
    float reach = 0.59 + 0.48*fract(seed*4.31);
    transformed.xz = pivot + (transformed.xz-pivot)*vec2(reach,1.52-reach*0.68);
    transformed.y = 0.1 + (transformed.y-0.1)*(0.44+0.64*fract(seed*2.61));
    transformed.xz += 0.205*variation;
  } else if (uv.x > 0.035 && uv.x < 0.13) {
    // Stretch the pine layers from below the crown, leaving trunks fixed.
    float ridge = smoothstep(0.18,0.81,fract(groveOrigin.x*0.008 + groveOrigin.y*0.005));
    if (uv.x > 0.11) {
      float fir = ridge * (0.64 + 0.36*variation.x);
      transformed.xz = mix(transformed.xz,vec2(-0.49,-0.53),0.48*fir);
      transformed.y += max(0.0,position.y-0.46)*fir;
    } else if (uv.x < 0.05) {
      transformed.y -= max(0.0,position.y-0.49)*0.43*ridge;
    } else if (uv.x < 0.07) {
      transformed.xz = mix(transformed.xz,vec2(-0.4,0.41),0.35*(1.0-ridge));
      transformed.y += max(0.0,position.y-0.5)*(0.33-ridge*0.61);
    }
  }
`
    : roadsidePlant(family)
}
  // A continuous local gradient keeps seams joined across shared crowns.
  float habit = dot(variation,transformed.xz);
  float tip = max(transformed.y - ${thicket ? "0.105" : "0.36"},0.0);
  transformed += tip*vec3(variation.x*0.21,variation.y*0.39+habit*0.41,variation.y*0.17);
#endif`
}
vec4 parkPos = vec4(transformed,1.0);
#ifdef USE_BATCHING
  parkPos = batchingMatrix * parkPos;
#endif
#ifdef USE_INSTANCING
  parkPos = instanceMatrix * parkPos;
#endif
${
  grove
    ? `float treeSeed = 0.5;
#if defined(USE_BATCHING) || defined(USE_INSTANCING)
  treeSeed = patchSeed(shrub,groveOrigin);
#endif
vGarden = gardenColor(uv,treeSeed);`
    : ""
}
${
  hillside
    ? `vGarden = vec3(1.0);
#if defined(USE_BATCHING) || defined(USE_INSTANCING)
vGarden = mix(vec3(0.64,0.96,1.86),vec3(1.46,1.06,0.75),variation.y+0.5);
#endif`
    : ""
}
// The park kit's base is 0.10 high in template space.
vPark = vec4((modelMatrix * parkPos).xyz, ${tile ? "smoothstep(0.101, 0.16, position.y)" : "1.0"});
`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec4 vPark;\nuniform sampler2D uParkField;\nuniform sampler2D uParkShade;\n${paletteVarying}\n${tile ? PARK_TRAIL : ""}`,
      )
      .replace(
        "#include <color_fragment>",
        `
#include <color_fragment>
// Palette greens only. Paths, lamps, flowers and bark keep their authored colors.
float plant = smoothstep(0.035, 0.105, diffuseColor.g - max(diffuseColor.r, 0.69 * diffuseColor.b));
${grove ? "if (vMapUv.x < 0.16) plant = 1.0;" : ""}
vec2 patchUV = vPark.xz + vPark.y * vec2(0.51, 0.73);
float patchField = texture2D(uParkField, patchUV / 24.0).r;
vec2 leafField = texture2D(uParkField, patchUV / 3.7).rg;
float warm = smoothstep(0.23, 0.78, patchField);
vec3 foliageNormal = transformDirectionByInverseViewMatrix(vNormal, viewMatrix);
float up = foliageNormal.y;
vec3 grass = mix(vec3(0.095,0.265,0.048), vec3(0.36,0.52,0.095), warm);
vec3 leaves = mix(vec3(0.035,0.155,0.086), vec3(0.21,0.43,0.044),
  smoothstep(-0.43,1.18,up + 0.65 * (warm - 0.5)));
// Cool coastal stands and warm exposed crowns, with small leaf clusters
// using the same filtered field. No additional samples at either tier.
leaves *= mix(vec3(0.78,0.96,1.12),vec3(1.23,1.06,0.84),warm);
leaves *= 0.88 + 0.24 * smoothstep(0.37,0.63,leafField.r);
// Change projection as the crown turns away from the overhead leaf field.
// Bark and the side view of each spray share a texture fetch.
vec2 sideUV = vec2(dot(vPark.xz,vec2(0.84,-0.54)),vPark.y) / 3.1;
vec2 barkUV = vec2(dot(vPark.xz,vec2(1.36,1.71)) + 0.043*vPark.y, vPark.y*0.105);
vec2 sideField = texture2D(uParkField,mix(barkUV,sideUV,plant)).rg;
float topWeight = smoothstep(0.08,0.61,abs(dot(foliageNormal,vec3(-0.38,0.75,-0.55))));
float fleck = mix(sideField.g,leafField.g,topWeight);
${
  grove
    ? `if (vMapUv.x < 0.16) {
  // Keep cool reflected light beneath the canopy and give groups of
  // leaves a soft value step along their painted edges.
  float cluster = smoothstep(0.37,0.53,mix(sideField.r,leafField.r,topWeight));
  leaves = vGarden * (0.85 + 0.17*warm + 0.12*cluster);
  leaves += vec3(0.009,0.026,0.024)*(1.0-smoothstep(-0.55,0.33,up));
}`
    : ""
}
${hillside ? "leaves *= vGarden;" : ""}
// Highlight only the sun-facing tips; the mip chain retires small marks.
float glint = smoothstep(0.11,0.67,fleck) * smoothstep(-0.27,0.56,up);
leaves += (leaves*0.42 + vec3(0.119,0.139,0.042))*glint;
vec3 green = mix(grass, leaves, vPark.w);
green *= 0.82 + 0.36 * leafField.r;
${
  planter
    ? `// Warm floral accents on low cool-coloured shrubs break up roadside rows.
float variationTint = smoothstep(0.33,0.72,patchField);
float shrub = plant * smoothstep(-0.18,0.45,up);
float flower = smoothstep(0.43,0.67,leafField.r+0.14*variationTint);
green = mix(green, mix(vec3(1.0,0.22,0.34),vec3(1.0,0.76,0.21),variationTint),shrub*flower);
`
    : ""
}
float wood = smoothstep(0.04,0.16,diffuseColor.r-diffuseColor.g) * vPark.w;
vec3 bark = mix(vec3(0.117,0.061,0.037), vec3(0.33,0.194,0.083),leafField.r);
${
  planted || hillside
    ? `// Vertically stretched grain is stable in world space at every LOD.
float furrow = sideField.r;
bark *= 0.52 + 0.86*furrow + 0.19*smoothstep(0.38,0.49,furrow);`
    : ""
}
diffuseColor.rgb = mix(diffuseColor.rgb, bark, wood*0.88);
diffuseColor.rgb = mix(diffuseColor.rgb, green, plant);
${
  tile
    ? `float occlusion = texture2D(uParkShade, vPark.xz / vec2(${WORLD_W.toFixed(1)}, ${WORLD_H.toFixed(1)}) + 0.5).r;
float turf = plant * (1.0 - vPark.w);
float blades = smoothstep(0.095,0.53,leafField.g);
float dryTips = smoothstep(0.32,0.69,leafField.r);
vec3 stroke = mix(vec3(-0.044,-0.08,-0.015),vec3(0.17,0.156,0.036),dryTips);
diffuseColor.rgb += turf*(0.75*blades*stroke + (dryTips-0.5)*vec3(0.037,0.055,0.005));
diffuseColor.rgb = parkTrail(diffuseColor.rgb, vPark.xz, leafField, occlusion, turf);
float shade = occlusion * (1.0 - vPark.w);
diffuseColor.rgb *= 1.0 - vec3(0.7,0.62,0.41)*shade;`
    : ""
}
`,
      );
  };
};
