import { WORLD_H, WORLD_W } from "../shared/constants.ts";
import { GGP_LAKE } from "../world/lake.ts";

const LAKE_X = (GGP_LAKE.u - 0.5) * WORLD_W;
const LAKE_Z = (GGP_LAKE.v - 0.5) * WORLD_H;
const WEST = WORLD_W * (0.053 - GGP_LAKE.u);
const EAST = WORLD_W * (0.387 - GGP_LAKE.u);
const BANK = GGP_LAKE.rv + 13;
const BEND = 0.046;
const DRIFT = 0.018;

export const trailDistance = (x: number, z: number) => {
  const dx = x - LAKE_X;

  if (dx < WEST || dx > EAST || Math.abs(z - LAKE_Z) > 40) {
    return Infinity;
  }

  const bend = 7 * Math.sin(dx * BEND) + 10 * Math.sin(dx * DRIFT);
  const t = Math.max(0, 1 - Math.abs(dx) / 82);
  const fork = t * t * (3 - 2 * t);

  return Math.abs(Math.abs(z - LAKE_Z - bend * (1 - fork)) - BANK * fork);
};

export const PARK_TRAIL = `
vec3 parkTrail(vec3 base, vec2 worldXZ, vec2 field, float shade, float grass) {
  vec2 footprint = fwidth(worldXZ);
  float pixel = max(footprint.x,footprint.y);
  vec2 p = worldXZ - vec2(${LAKE_X.toFixed(3)}, ${LAKE_Z.toFixed(3)});
  float endDist = min(p.x - ${WEST.toFixed(3)}, ${EAST.toFixed(3)} - p.x);
  if (endDist <= 0.0 || abs(p.y) > 40.0 || grass <= 0.0) return base;
  float turn = 7.0*sin(p.x*${BEND}) + 10.0*sin(p.x*${DRIFT});
  float fork = 1.0 - smoothstep(0.0,82.0,abs(p.x));
  float d = abs(abs(p.y - turn*(1.0 - fork)) - ${BANK.toFixed(3)}*fork);
  if (d > 3.4) return base;
  // Speckled decomposed granite, with occasional pale rounded chips.
  vec2 stones = mat2(0.8,0.6,-0.6,0.8)*worldXZ*5.2;
  vec3 seed = fract(floor(stones).xyx*vec3(0.1031,0.1030,0.0973));
  seed += dot(seed,seed.yzx+33.33);
  vec3 scatter = fract((seed.xxy+seed.yzz)*seed.zyx);
  vec2 chip = fract(stones)-0.5+(scatter.xy-0.5)*0.42;
  chip.y *= 1.52;
  float fine = 1.0-smoothstep(0.035,0.14,pixel);
  float gravel = fine*(1.0-smoothstep(0.07,0.24+pixel*3.0,length(chip)));
  float grit = (scatter.z-0.5)*gravel;
  float grain = field.r;
  // The leaf mask also paints tiny incursions of grass into the gravel.
  float sprigs = smoothstep(0.16,0.54,field.g);
  float r = d + 0.18*sprigs + 0.39*(grain-0.5) + 0.38*shade + 0.33*grit;
  float wear = smoothstep(0.0,18.0,endDist) * grass;
  float aa = min(pixel*0.72,0.48);
  float verge = 1.0 - smoothstep(2.03-aa,2.58+aa,r);
  float tread = 1.0 - smoothstep(1.88-aa,2.13+aa,r);
  vec3 granite = mix(vec3(0.48,0.315,0.143),vec3(0.67,0.50,0.286),grain);
  // The verge darkens toward the outer edge and is flecked with loose stones.
  float grooves = 1.0 - smoothstep(0.16-aa,0.32+aa,abs(d-0.86+0.08*(grain-0.5)));
  float margin = smoothstep(1.43,2.12,r);
  granite *= 0.93 + 0.16*grooves + grit*0.68 - margin*0.24;
  vec3 vergeGrass = base*mix(vec3(1.08,0.83,0.56),vec3(1.34,1.22,0.88),sprigs);
  vec3 shoulder = mix(vergeGrass,granite,gravel*0.66);
  return mix(mix(base,shoulder,wear*verge),granite,wear*tread);
}

vec3 parkTrail(vec3 base, vec2 worldXZ, float grain, float shade, float grass) {
  return parkTrail(base, worldXZ, vec2(grain,0.0), shade, grass);
}
`;
