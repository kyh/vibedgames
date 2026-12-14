import * as THREE from "three";

import { WORLD_H, WORLD_HALF_X, WORLD_HALF_Z, WORLD_W } from "../shared/constants.ts";
import type { GroundBlend, GroundBlendAt } from "../world/ground.ts";
import { lowDetailSurfaces, streetNight } from "../world/roads.ts";
import { GGP_LAKE, STOW_WATER_Y } from "../world/lake.ts";
import { PARK_TRAIL } from "./park-trail.ts";

export const TERRAIN_BLEND_SIZE = 512;
export const TERRAIN_BLEND_BYTES = TERRAIN_BLEND_SIZE * TERRAIN_BLEND_SIZE * 4;
const BARE_SAND = { sandFull: 0.98, sandStart: 0.72, turfFull: 0.12, turfStart: 0.02 };

/** Dune scrub uses turf detail even when loose sand still governs tire FX. */
export const bareSandWeight = (blend: Readonly<GroundBlend>) =>
  THREE.MathUtils.smoothstep(blend.sand, BARE_SAND.sandStart, BARE_SAND.sandFull) *
  (1 - THREE.MathUtils.smoothstep(blend.turf, BARE_SAND.turfStart, BARE_SAND.turfFull));

/** RGBA stores turf/sand/stone/loose, not color. Row zero is the north (-Z). */
export const createTerrainBlendTexture = (blendAt: GroundBlendAt) => {
  const data = new Uint8Array(TERRAIN_BLEND_BYTES);
  const blend = { loose: 0, sand: 0, stone: 0, turf: 0 };

  for (let row = 0; row < TERRAIN_BLEND_SIZE; row += 1) {
    const z = ((row + 0.5) / TERRAIN_BLEND_SIZE) * WORLD_H - WORLD_HALF_Z;

    for (let column = 0; column < TERRAIN_BLEND_SIZE; column += 1) {
      const x = ((column + 0.5) / TERRAIN_BLEND_SIZE) * WORLD_W - WORLD_HALF_X;
      blendAt(x, z, blend);
      const offset = (row * TERRAIN_BLEND_SIZE + column) * 4;
      data[offset] = Math.round(blend.turf * 255);
      data[offset + 1] = Math.round(blend.sand * 255);
      data[offset + 2] = Math.round(blend.stone * 255);
      data[offset + 3] = Math.round(blend.loose * 255);
    }
  }

  const texture = new THREE.DataTexture(data, TERRAIN_BLEND_SIZE, TERRAIN_BLEND_SIZE);
  texture.name = "terrain-material-weights";
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;

  return texture;
};

const TERRAIN_COMMON = `
${PARK_TRAIL}
uniform sampler2D uTerrainBlend;
uniform float uStreetNight;
uniform sampler2D uParkShade;
varying vec3 vTerrainPos;
varying vec3 vTerrainNormal;
float tmHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tmNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(tmHash(i), tmHash(i + vec2(1.0, 0.0)), u.x),
    mix(tmHash(i + vec2(0.0, 1.0)), tmHash(i + 1.0), u.x), u.y);
}
// Running-bond parcels. Fixed world-width seams fade before they alias.
vec2 tmCells(vec2 p, vec2 size, float px, float seamWidth) {
  vec2 g = p / size;
  float row = floor(g.y);
  g.x += tmHash(vec2(row, 13.0)) * 2.7;
  vec2 edge = min(fract(g), 1.0 - fract(g)) * size;
  float seam = (1.0 - smoothstep(0.0, seamWidth + px, min(edge.x, edge.y)))
    * (1.0 - smoothstep(seamWidth * 2.0, seamWidth * 7.0, px));
  return vec2(tmHash(floor(g)) - 0.5, seam);
}
`;

const TERRAIN_COLOR = `
// One semantic fetch. All derivatives run outside material-dependent branches.
vec2 tmWp = vTerrainPos.xz;
vec2 tmUv = (tmWp + vec2(${WORLD_HALF_X.toFixed(1)}, ${WORLD_HALF_Z.toFixed(1)}))
  / vec2(${WORLD_W.toFixed(1)}, ${WORLD_H.toFixed(1)});
vec4 tmWeight = texture2D(uTerrainBlend, tmUv);
float tmShade = texture2D(uParkShade, tmUv).r;
float tmBareSand = smoothstep(${BARE_SAND.sandStart}, ${BARE_SAND.sandFull}, tmWeight.g)
  * (1.0 - smoothstep(${BARE_SAND.turfStart}, ${BARE_SAND.turfFull}, tmWeight.r));
float tmPaved = max(0.0, 1.0 - dot(tmWeight, vec4(1.0)));
float tmGravel = min(1.0, min(tmWeight.b, tmWeight.a) * 3.3333);
float tmRock = max(0.0, tmWeight.b - tmGravel * 0.7);
vec2 tmPixel = fwidth(tmWp);
float tmPx = max(tmPixel.x, tmPixel.y);
float tmBroad = tmNoise(tmWp * 0.055);
float tmClump = tmNoise(tmWp * 0.72 + tmBroad * 2.0);
float tmClumpFade = 1.0 - smoothstep(0.45, 1.4, tmPx);
float tmGrainFade = 1.0 - smoothstep(0.05, 0.22, tmPx);
float tmGrain = 0.0;
#ifdef TERRAIN_FULL
  // Smooth, domain-shifted grain. A hash of floored world coordinates made
  // each close-up grass sample a tiny square, especially after the grade.
  tmGrain = (tmNoise(tmWp * 4.5 + vec2(tmClump, tmBroad) * 2.0) - 0.5) * tmGrainFade;
#endif
float tmRipplePhase = dot(tmWp, vec2(7.1, 4.2)) + tmBroad * 7.0 + tmClump * 2.6;
float tmRipple = sin(tmRipplePhase)
  * (1.0 - smoothstep(0.9, 2.8, fwidth(tmRipplePhase)));
float tmStrataPhase = vTerrainPos.y * 3.2 + tmWp.x * 0.8 + tmBroad * 3.0;
float tmStrata = sin(tmStrataPhase)
  * (1.0 - smoothstep(0.9, 2.8, fwidth(tmStrataPhase)));
float tmClumps = (smoothstep(0.28, 0.76, tmClump) - 0.5) * tmClumpFade;
float tmSoil = smoothstep(0.58, 0.78, tmBroad)
  * smoothstep(0.48, 0.76, tmClump) * tmClumpFade;
vec2 tmParcel = tmCells(tmWp + tmBroad * 2.0, vec2(8.0, 12.5), tmPx, 0.19);
float tmBlock = tmHash(floor(tmWp / vec2(55.0, 47.0))) - 0.5;
float tmTurfValue = tmClumps * 0.31 + tmGrain * 0.12 - tmSoil * 0.22;
float tmSandValue = tmGrain * 0.075;
float tmStoneValue = tmClumps * 0.18 + tmGrain * 0.24;
float tmLooseValue = tmClumps * 0.22 + tmGrain * 0.12;
float tmPavedValue = tmParcel.x * 0.15 - tmParcel.y * 0.08 + tmBlock * 0.14;
float tmVariation = dot(tmWeight, vec4(tmTurfValue, tmSandValue, tmStoneValue, tmLooseValue))
  + tmPaved * tmPavedValue + tmRock * tmStrata * 0.085 + tmBareSand * tmRipple * 0.035;
// A coarse baked vertex can bleed neighboring turf into a narrow beach. The
// semantic bare-sand mask restores its sandy chroma while retaining luminance.
float tmSandLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
diffuseColor.rgb = mix(diffuseColor.rgb, tmSandLum * vec3(1.13, 1.0, 0.72), tmBareSand * 0.7);
diffuseColor.rgb *= 1.0 + tmVariation + (tmBroad - 0.5) * 0.13;
// Alternate shaded clover and pale sunlit grasses across the same field
// as the clumps. Keep sand, exposed stone and the path weights intact.
float tmSun = smoothstep(0.19, 0.82, tmBroad + 0.32 * tmClumps);
vec3 tmGrass = mix(vec3(0.34,1.23,0.42), vec3(0.84,1.14,0.24), tmSun);
float tmTurfLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
diffuseColor.rgb = mix(diffuseColor.rgb, tmGrass * tmTurfLum,
  tmWeight.r * (1.0 - tmBareSand) * 0.72);
// Soil only changes turf's character. Golden grass stays golden, without sand bands.
diffuseColor.rgb *= mix(vec3(1.0), vec3(1.08, 0.88, 0.7), tmSoil * tmWeight.r * 0.6);
diffuseColor.rgb *= 1.0 - smoothstep(0.03, 0.5,
  1.0 - clamp(vTerrainNormal.y, 0.0, 1.0)) * 0.08;
diffuseColor.rgb = parkTrail(diffuseColor.rgb, tmWp, tmClumps + 0.5, tmShade,
  smoothstep(0.12,0.68,tmWeight.r));
diffuseColor.rgb *= 1.0 - 0.52 * tmShade;
if (tmUv.y < 0.032 && tmUv.x < 0.43 && tmUv.x > 0.08) {
  float ridge = tmNoise(tmWp * vec2(0.022,0.015) + vec2(vTerrainPos.y * 0.013,tmBroad * 0.29));
  float grass = smoothstep(0.27,0.78, ridge + (tmBroad - 0.5) * 0.45);
  float crag = 1.0 - smoothstep(0.29,0.62,vTerrainNormal.y + 0.36 * (tmBroad-0.5));
  vec3 slope = mix(vec3(0.024,0.17,0.026),vec3(0.56,0.61,0.065),grass);
  vec3 cliff = mix(vec3(0.16,0.107,0.065),vec3(0.36,0.26,0.15),ridge);
  vec3 hillside = mix(slope,cliff,crag*0.62) * (0.8 + tmBroad*0.4 + tmClumps*0.28);
  diffuseColor.rgb = mix(diffuseColor.rgb,hillside,smoothstep(0.25,3.8,vTerrainPos.y)*0.94);
}
// Downtown pedestrian square between two aligned street ends. The compass
// is inlaid in the ground, keeping drive height and collision unchanged.
vec2 plaza = tmWp - vec2(781.5,-772.0);
if (dot(plaza,plaza)<400.0 && tmPaved>0.01) {
  vec2 uv = vec2(plaza.x+plaza.y,plaza.x-plaza.y)*0.70710678;
  float radius = length(uv);
  float aa = max(0.018,tmPx*0.48);
  vec2 slab = tmCells(uv, vec2(1.35,0.71),tmPx,0.033);
  vec3 paver = vec3(0.51,0.418,0.32)*(1.0 + slab.x*0.22-slab.y*0.32);
  float rim = min(abs(radius-7.5),abs(radius-6.44));
  float trim = 1.0-smoothstep(0.12,0.16+aa,rim);
  vec2 axis = abs(uv);
  vec2 diagonal = abs(plaza);
  float longPoint = max(axis.x,axis.y)+min(axis.x,axis.y)*4.1;
  float shortPoint = max(diagonal.x,diagonal.y)+min(diagonal.x,diagonal.y)*3.5;
  float point = 1.0-smoothstep(5.4,5.4+aa*3.5,min(longPoint,shortPoint*1.34));
  vec3 brass = vec3(0.77,0.48,0.15);
  vec3 slate = vec3(0.085,0.16,0.21)*(1.0-slab.y*0.18);
  vec3 disk = mix(slate, mix(brass,vec3(0.79,0.7,0.48),step(0.0,uv.x*uv.y)),point);
  paver = mix(paver,disk,1.0-smoothstep(7.26-aa,7.26+aa,radius));
  paver = mix(paver,brass,trim);
  float apron = (1.0-smoothstep(13.0,19.0,radius))*tmPaved;
  diffuseColor.rgb = mix(diffuseColor.rgb,paver,apron);
  vec3 inlay = mix(vec3(0.018,0.065,0.109),vec3(0.61,0.32,0.073),max(point,trim));
  vec2 fromLamp = axis - vec2(6.6,6.6);
  float wash = 1.0-smoothstep(0.0,5.3,length(fromLamp));
  vec3 litStone = paver * (0.12 + vec3(0.61,0.44,0.26)*wash);
  totalEmissiveRadiance += uStreetNight * apron *
    mix(inlay,litStone,smoothstep(7.65,8.35,radius));
}
// The coarse bank triangles intersect the level pond along straight chords.
// Continue shallow colour across that seam and feather it into wet pebbles.
vec2 bank = (tmWp - vec2(${((GGP_LAKE.u - 0.5) * WORLD_W).toFixed(3)},${((GGP_LAKE.v - 0.5) * WORLD_H).toFixed(3)})) / vec2(${GGP_LAKE.ru},${GGP_LAKE.rv});
if (dot(bank,bank)<1.44) {
  float h = vTerrainPos.y - ${STOW_WATER_Y} + tmClumps*0.12 + tmGrain*0.04;
  float wavelet = 1.0 - smoothstep(0.01,0.048,abs(h-0.075));
  // The gravel apron covers the waterline. Keep exposed land on the
  // outside of the apron stone-coloured, even at the shallow launch gaps.
  vec3 shallows = mix(vec3(0.12,0.115,0.085),vec3(0.29,0.255,0.17),smoothstep(0.42,0.94,length(bank)));
  vec3 bankColor = mix(shallows,vec3(0.25,0.195,0.11)*(1.0+tmClumps*0.6),smoothstep(0.025,0.19,h));
  bankColor += vec3(0.09,0.075,0.055)*wavelet;
  diffuseColor.rgb=mix(bankColor,diffuseColor.rgb,max(smoothstep(0.14,0.57,h),smoothstep(0.99,1.2,length(bank))));
}
// Sand touching sea level is smoother; inland golden slopes cannot enter this term.
float tmWet = tmBareSand * (1.0 - smoothstep(0.1, 1.65, vTerrainPos.y));
float tmRelief = tmWeight.r * tmClumps * 0.045 + tmBareSand * tmRipple * 0.006
  + tmWeight.b * tmClumps * 0.028 + tmRock * tmStrata * 0.018
  + tmWeight.a * tmClumps * 0.025;
`;

const TERRAIN_NORMAL = `
#ifdef TERRAIN_FULL
  vec3 tmDx = dFdx(-vViewPosition), tmDy = dFdy(-vViewPosition);
  vec3 tmR1 = cross(tmDy, normal), tmR2 = cross(normal, tmDx);
  float tmDet = dot(tmDx, tmR1) * faceDirection;
  vec3 tmGradient = sign(tmDet) * (dFdx(tmRelief) * tmR1 + dFdy(tmRelief) * tmR2);
  normal = normalize(abs(tmDet) * normal - tmGradient + normal * 0.000001);
#endif
`;

/** One shared ground material for live and baked tiles. It owns its sole texture. */
export const createTerrainMaterial = (blendAt: GroundBlendAt, shade: THREE.DataTexture) => {
  const texture = createTerrainBlendTexture(blendAt);
  const lowDetail = lowDetailSurfaces();

  const material = new THREE.MeshStandardMaterial({
    color: 0xff_ff_ff,
    roughness: 1,
    vertexColors: true,
  });

  material.name = "semantic-terrain";
  material.customProgramCacheKey = () => `semantic-terrain-v4-${lowDetail ? "phone" : "full"}`;
  material.addEventListener("dispose", () => {
    texture.dispose();
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uParkShade = { value: shade };
    shader.uniforms.uTerrainBlend = { value: texture };
    shader.uniforms.uStreetNight = streetNight;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vTerrainPos;\nvarying vec3 vTerrainNormal;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vTerrainPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTerrainNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n${lowDetail ? "" : "#define TERRAIN_FULL 1"}\n${TERRAIN_COMMON}`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${TERRAIN_COLOR}`)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor - tmWet * 0.28 - tmWeight.b * 0.055, 0.7, 1.0);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>\n${TERRAIN_NORMAL}`,
      );
  };

  return material;
};
