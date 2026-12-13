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
vec3 parkTrail(vec3 base, vec2 worldXZ, float grain, float shade, float grass) {
  vec2 p = worldXZ - vec2(${LAKE_X.toFixed(3)}, ${LAKE_Z.toFixed(3)});
  float endDist = min(p.x - ${WEST.toFixed(3)}, ${EAST.toFixed(3)} - p.x);
  if (endDist <= 0.0 || abs(p.y) > 40.0 || grass <= 0.0) return base;
  float turn = 7.0*sin(p.x*${BEND}) + 10.0*sin(p.x*${DRIFT});
  float fork = 1.0 - smoothstep(0.0,82.0,abs(p.x));
  float d = abs(abs(p.y - turn*(1.0 - fork)) - ${BANK.toFixed(3)}*fork);
  float r = d + 0.46 * (grain - 0.5) + 0.42 * shade;
  float wear = smoothstep(0.0,18.0,endDist) * grass;
  float verge = 1.0 - smoothstep(2.35,3.3,r);
  float tread = 1.0 - smoothstep(1.72,2.32,r);
  vec3 granite = mix(vec3(0.45,0.285,0.124),vec3(0.73,0.56,0.32),grain);
  // A pair of worn wheel tracks, darker shoulder and grassy centre.
  float grooves = 1.0 - smoothstep(0.12,0.39,abs(d - 0.86));
  granite *= 0.84 + 0.23 * grooves + 0.12 * grain;
  return mix(mix(base,base*vec3(1.23,0.87,0.59),wear*verge),granite,wear*tread);
}
`;
