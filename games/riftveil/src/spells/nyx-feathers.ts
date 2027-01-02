import * as T from "three";
import type { Burst } from "../fx/aim.ts";
import { scatter, throwAlong } from "../fx/aim.ts";
import type { Range } from "../fx/noise.ts";
import { pick } from "../fx/noise.ts";
import { solid } from "../fx/solid.ts";
import { shareSwarm, strip } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

/** GLSL: a feather `long` metres from quill to tip, for a strip with x 0 to 1 and y -1 to 1. */
export const PLUME = `
vec3 plume(float long_,float seed){
  float u=position.x,v=position.y;
  float wide=.13*ramp(0.,.3,u)*(1.-raise(u,5.))+.012;
  // The vane parts in one place, as on a worn feather.
  wide*=1.-.45*ramp(.07,0.,abs(u-.35-.4*rnd(seed,6.)))*step(0.,v*(rnd(seed,7.)-.5));
  float bow=(u-.5)*(u-.5)*(.25+.5*rnd(seed,8.));
  return vec3(u-.5,bow-abs(v)*.03,v*wide+bow*.35)*long_;
}
`;

/** GLSL for fragments: near black, a bone quill and a worn pale edge. */
export const VANE = `
float across=abs(vVane.y);
float barb=texture2D(noise,vec2(vVane.x*.7+across*.25,across*.06+vVane.z)).b;
float quill=ramp(.1,.03,across)*(1.-.7*vVane.x);
float worn=ramp(.62,1.,across+(barb-.5)*.3);
diffuseColor.rgb=mix(vec3(.007,.005,.012)+.02*barb,vec3(.5,.44,.34),quill*.75);
roughnessFactor=.55;
metalnessFactor=.6*(1.-quill);
vec3 eye=normalize(vViewPosition);
float rim=raise(1.-abs(dot(normal,eye)),2.);
totalEmissiveRadiance+=vec3(.34,.29,.4)*worn*.45+vec3(.14,.1,.3)*rim*.5;
`;

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2; // origin birth | velocity life | long seed fall drag
varying vec3 vVane;
vec3 turned(vec3 p,vec3 axis,float by){return p*cos(by)+cross(axis,p)*sin(by)+axis*dot(axis,p)*(1.-cos(by));}
${PLUME}
vec3 place(){
  float t=max(now-a0.w,0.),seed=a2.y,fall=max(a2.z,.05),drag=a2.w;
  // From here on it lies still.
  float lands=(max(a0.y-.02,0.)+a1.y/drag)/fall+1./drag;
  float s=min(t,max(lands,.05));
  float gone=(1.-exp(-drag*s))/drag;
  float high=max(a0.y+a1.y*gone-fall*(s-gone),.02);
  float free=ramp(.0,.45,high);
  float swing=s*(2.1+rnd(seed,2.))+seed*20.;
  vec3 at=plume(a2.x*ramp(0.,.06,t)*(1.-ramp(a1.w-.5,a1.w,t)),seed);
  at=turned(at,vec3(0.,0.,1.),(cos(swing)*.75+5.*exp(-2.6*s)*(rnd(seed,3.)-.3))*free);
  at=turned(at,vec3(1.,0.,0.),(sin(swing*.8)*.6+6.*exp(-2.2*s)*(rnd(seed,4.)-.5))*free);
  at=turned(at,vec3(0.,1.,0.),seed*40.+s*(rnd(seed,5.)-.5)*3.);
  float turn=seed*33.;
  vVane=vec3(position.xy,seed);
  vec3 to=vec3(a0.x+a1.x*gone,high,a0.z+a1.z*gone);
  to.xz+=vec2(cos(turn),sin(turn))*sin(swing)*.24*ramp(0.,.8,s);
  return now<a0.w||t>=a1.w?vec3(a0.x,-9.,a0.z):to+at;
}
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "nyx feathers", ({ low, uniforms }) => ({
    ...solid({
      head: "uniform sampler2D noise;\nvarying vec3 vVane;",
      paint: VANE,
      uniforms: { noise: uniforms.noise, now: uniforms.now },
      vertex: VERTEX,
    }),
    capacity: low ? 90 : 260,
    form: strip(6, 2),
    slots: ["a0", "a1", "a2"],
  }));

export interface FeathersOptions extends Burst {
  /** Metres from quill to tip. */
  size: Range;
  /** Metres a second it sinks at. Default 0.55 to 1. */
  fall?: Range;
  /** How quickly the air stops it. Default 2.6. */
  drag?: number;
}

const way = new T.Vector3();

/** Black feathers that are thrown, rock down through the air and lie on the floor for a while. */
export const feathers = (stage: Stage, options: FeathersOptions) => {
  const { at, count, delay = 0, drag = 2.6, over = 0, radius = 0, spread = 1 } = options;
  const swarm = system(stage);
  const many = Math.ceil(count * (stage.low ? 0.5 : 1));

  for (let i = 0; i < many; i += 1) {
    const birth = stage.now + delay + (over * i) / many;
    const life = pick(options.life);
    const one = swarm.claim(birth + life);
    const off = scatter();
    const y = Math.max(at.y + off.y * radius, 0.03);
    swarm.put(one, 0, at.x + off.x * radius, y, at.z + off.z * radius, birth);
    throwAlong(way, options.way, spread).multiplyScalar(pick(options.speed));
    swarm.put(one, 1, way.x, way.y, way.z, life);
    swarm.put(one, 2, pick(options.size), Math.random(), pick(options.fall ?? [0.55, 1]), drag);
  }
};
