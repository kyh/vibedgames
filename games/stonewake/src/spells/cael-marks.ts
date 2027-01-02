import * as T from "three";
import { solid } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const LINGERS = 0.3;

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2; // x z turn birth | half the cut, shadow, seconds, seed | color
varying vec2 vAt,vWorld;
varying vec3 vTone;
varying vec4 vForm;
varying float vAge;
vec3 place(){
  vec2 at=position.xy*max(a1.x,a1.y)*1.08;
  float c=cos(a0.z),s=sin(a0.z);
  vec3 world=vec3(a0.x+at.x*c-at.y*s,.02,a0.y+at.x*s+at.y*c);
  vAt=at;
  vWorld=world.xz;
  vTone=a2.rgb;
  vForm=a1;
  vAge=now-a0.w;
  return vAge<0.||vAge>=a1.z+${LINGERS.toFixed(2)}?vec3(a0.x,-9.,a0.y):world;
}`;

const HEAD = `
uniform sampler2D noise;
uniform float ground;
varying vec2 vAt,vWorld;
varying vec3 vTone;
varying vec4 vForm;
varying float vAge;
`;

const PAINT = `
if(length(vWorld)>ground)discard;
float u=clamp(vAge/vForm.z,0.,1.),left_=1.-ramp(vForm.z,vForm.z+.3,vAge),born=ramp(0.,.07,vAge);
// The shadow of what falls: wide and faint, then small and black.
float size=vForm.y*mix(1.,.26,raise(u,1.5)),r=length(vAt*vec2(.82,1.2));
float shade=(1.-ramp(size*.78,size,r))*mix(.42,.85,u);
// The cut it will go into.
float run=vForm.x*ramp(0.,.14,vAge),taper=max(1.-abs(vAt.x)/max(run,.01),0.);
float wander=(texture2D(noise,vec2(vAt.x*.21+vForm.w*3.,vForm.w)).r-.5)*.16*min(taper*3.,1.);
float gap=abs(vAt.y-wander)-(.045+.05*u*u)*raise(taper,.5)*step(.001,taper);
float hole=(1.-ramp(-.008,.008,gap))*step(.001,taper);
float lip=exp(-max(gap,0.)*(24.-8.*u))*min(taper*4.,1.)*(1.-hole);
vec3 light=vTone*lip*(1.1+.8*u*u)*born*left_;
float cover=max(max(hole*.97,shade),lip*.5)*born*left_;
float shown=max(cover,min(max(light.r,max(light.g,light.b)),1.));
if(shown<.01)discard;
diffuseColor=vec4(vec3(.012,.016,.022)*cover/shown,shown);
totalEmissiveRadiance+=light/shown;
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "cael-marks", ({ uniforms }) => ({
    capacity: 24,
    form: card(),
    material: solid({
      head: HEAD,
      mark: true,
      paint: PAINT,
      uniforms: { ground: uniforms.ground, noise: uniforms.noise, now: uniforms.now },
      vertex: VERTEX,
    }).material,
    order: 3,
    slots: ["a0", "a1", "a2"],
  }));

export interface Mark {
  x: number;
  z: number;
  /** Angle on the ground that the cut runs along. */
  turn: number;
  /** Half the length of the cut, and the radius of the shadow as it appears. */
  cut: number;
  shadow: number;
  /** Seconds until the sword lands. */
  seconds: number;
  color: T.ColorRepresentation;
}

const tone = new T.Color();

/** Where a sword will fall: a thin cut, under a shadow that tightens until it lands. */
export const mark = (stage: Stage, one: Mark) => {
  const swarm = system(stage);
  tone.set(one.color);
  const at = swarm.claim(stage.now + one.seconds + LINGERS);
  swarm.put(at, 0, one.x, one.z, one.turn, stage.now);
  swarm.put(at, 1, one.cut, one.shadow, one.seconds, Math.random());
  swarm.put(at, 2, tone.r, tone.g, tone.b, 0);
};
