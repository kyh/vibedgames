import * as T from "three";
import { crackTexture } from "../fx/noise.ts";
import { solid } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";
import { violet } from "./nyx-ink.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1; // x z turn birth | radius life spread length
varying vec2 vAt,vWorld;
varying vec4 vForm;
varying float vAge,vOwn;
vec3 place(){
  float t=now-a0.w,c=cos(a0.z),s=sin(a0.z);
  vec2 at=vec2(mix(-a1.x,a1.w+a1.x,position.x*.5+.5),position.y*a1.x);
  vec3 world=vec3(a0.x+at.x*c-at.y*s,.018,a0.y+at.x*s+at.y*c);
  vAt=at;vWorld=world.xz;vForm=a1;vAge=t;vOwn=fract(a0.w*3.7+a0.x*1.3+a0.y);
  return t<0.||t>=a1.y?vec3(a0.x,-9.,a0.y):world;
}`;

const HEAD = `
uniform sampler2D noise,cracks;
uniform float ground;
uniform vec3 murk,sky,sun,sunlight;
varying vec2 vAt,vWorld;
varying vec4 vForm;
varying float vAge,vOwn;
// How deep the ink stands here: below 0 there is none.
float depth(vec2 at){
  float along=clamp(at.x,0.,vForm.w),r=length(at-vec2(along,0.))/vForm.x;
  float turn=atan(at.y,at.x-along);
  vec4 wide=texture2D(noise,(at+vWorld-vAt)*.13+vOwn),fine=texture2D(noise,(at+vWorld-vAt)*.6);
  // Thrown outwards it runs into a few long fingers and many short ones.
  float a=turn*.1592+vOwn;
  float fingers=texture2D(noise,vec2(a*2.,vOwn)).b*.6+texture2D(noise,vec2(a*5.,vOwn+.4)).r*.45;
  float edge=.3+.62*fingers*step(vForm.w,.01)+.3*step(.01,vForm.w)+(wide.g-.5)*.5+(fine.r-.5)*.12;
  float there=1.-exp(-vAge/vForm.z*3.5);
  if(vForm.w>.01)there=ramp(0.,.3,vAge/vForm.z*(vForm.w+1.)-along);
  float old=vAge/vForm.y;
  float pool=edge*there-r-.75*ramp(.55,1.,old);
  // Drops that flew further.
  vec4 cell=texture2D(cracks,(at+vWorld-vAt)*.16+vOwn);
  float drop=(cell.r-.62-.3*r)*step(.72,cell.g)*step(r,.95*there)-.5*ramp(.5,.9,old);
  return max(pool,drop*.5)*clamp((1.-r)*12.,0.,1.);
}
`;

const PAINT = `
  if(length(vWorld)>ground)discard;
  float d=depth(vAt);
  if(d<=0.)discard;
  vec2 slope=vec2(depth(vAt+vec2(.05,0.))-d,depth(vAt+vec2(0.,.05))-d)*6.;
  float body=ramp(0.,.045,d);
  vec3 eye=normalize(cameraPosition-vec3(vWorld.x,0.,vWorld.y));
  vec4 wet=texture2D(noise,vWorld*.35+vAge*.012);
  // It stands a finger deep: rounded at the lip and a mirror further in.
  float lip=ramp(.11,.0,d);
  vec3 facing=normalize(vec3(-slope.x*lip+(wet.r-.5)*.16,1.,-slope.y*lip+(wet.g-.5)*.16));
  float glance=raise(1.-max(dot(eye,facing),0.),3.);
  float glint=raise(max(dot(reflect(-sun,facing),eye),0.),240.)*ramp(.45,.9,wet.b);
  diffuseColor=vec4(vec3(.004,.003,.007),body*.96);
  roughnessFactor=1.;
  // Turned from the sun: ink takes no light but what is added below.
  normal=normalize((viewMatrix*vec4(-sun,0.)).xyz);
  totalEmissiveRadiance+=(sky*glance*.5*raise(wet.b,2.)+sky*lip*glance*.12+sunlight*glint*.3+murk*lip*lip*1.1*exp(-vAge*.7)+murk*lip*.06)*body;
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "nyx stains", ({ low, uniforms }) => ({
    capacity: low ? 20 : 48,
    form: card(),
    material: solid({
      head: HEAD,
      mark: true,
      paint: PAINT,
      uniforms: {
        cracks: { value: crackTexture() },
        ground: uniforms.ground,
        murk: { value: new T.Color(violet) },
        noise: uniforms.noise,
        now: uniforms.now,
        sky: uniforms.sky,
        sun: uniforms.sun,
        sunlight: uniforms.sunlight,
      },
      vertex: VERTEX,
    }).material,
    order: 3,
    slots: ["a0", "a1"],
  }));

export interface StainOptions {
  at: T.Vector3;
  /** Metres to the tip of its longest finger, or half the width of a lane. */
  radius: number;
  life: number;
  /** Seconds it takes to run out. Default 0.14. */
  spread?: number;
  /** Makes it a trickle this long along `way`. */
  length?: number;
  way?: T.Vector3;
  delay?: number;
}

/** Wet ink on the floor, black with the sky in it. It dries from the rim inwards. */
export const stain = (
  stage: Stage,
  { at, delay = 0, length = 0, life, radius, spread = 0.14, way }: StainOptions,
) => {
  const swarm = system(stage);
  const birth = stage.now + delay;
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, at.x, at.z, way ? Math.atan2(way.z, way.x) : Math.random() * 6.28, birth);
  swarm.put(one, 1, radius, life, spread, length);
};
