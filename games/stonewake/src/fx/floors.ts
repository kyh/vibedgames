import * as T from "three";
import { enamel, paving, turned } from "../world/paving.ts";
import type { Floor } from "./types.ts";

const list = (values: readonly number[]) => values.map((x) => x.toFixed(4)).join(",");
const rings = paving.length;

const tone = (hex: number) => {
  const { b, g, r } = new T.Color(hex);

  return `vec3(${list([r, g, b])})`;
};

/** The arena's own floor as its slabs see it: the same stones in the same rings, without the fine print. */
export const paved: () => Floor = () => ({
  paint: `
const float PAVED[${rings}]=float[](${list(paving.map(({ edge }) => edge))});
const float PAVED_COUNT[${rings}]=float[](${list(paving.map(({ count }) => count))});
const float PAVED_TURN[${rings}]=float[](${list(paving.map((_, i) => turned(i)))});
const float PAVED_BAND[${rings}]=float[](${list(paving.map(({ kind }) => Number(kind !== "stone")))});
const vec3 PAVED_TILE[4]=vec3[](${enamel.map(tone).join(",")});
float pavedDice(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 paving(vec2 p){
  float r=length(p),angle=atan(p.x,p.y);
  int ring=0;
  for(int i=0;i<${rings - 1};i++)if(r>PAVED[i])ring=i+1;
  float around=(angle/6.2831853+.5)*PAVED_COUNT[ring]+PAVED_TURN[ring];
  vec2 id=vec2(mod(floor(around),PAVED_COUNT[ring]),float(ring)*7.);
  float h1=pavedDice(id+.5),h2=pavedDice(id+31.7),h3=pavedDice(id+77.1);
  vec3 stone=mix(vec3(.455,.372,.3),vec3(.33,.287,.302),smoothstep(.25,.9,h2));
  stone=mix(stone,vec3(.53,.465,.39),step(.82,h3)*.7)*mix(.86,1.12,h1);
  if(PAVED_BAND[ring]<.5)return stone;
  int q=int(mod(angle/1.5707963+4.,4.));
  vec3 tile=ring>4?PAVED_TILE[q]:mix(PAVED_TILE[0],PAVED_TILE[3],.45)*.8;
  float gilt=step(.8,fract(r*3.1+around*.5));
  return mix(mix(tile,stone,.3),vec3(.6,.4,.17),gilt*.6);
}`,
  raw: new T.Color(0.43, 0.345, 0.275),
  uniforms: {},
});
