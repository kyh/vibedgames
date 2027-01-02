import * as T from "three";
import { solid } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // x z turn birth | length, half width, round, life | color glow | spread seed clean
varying vec2 vAt,vWorld;
varying vec3 vWay;
varying vec4 vSize,vColor;
varying vec4 vTime;
vec3 place(){
  float t=now-a0.w,pad=a1.y*2.6;
  vec2 at=a1.z>0.
    ?position.xy*(a1.z+pad)
    :vec2((position.x*.5+.5)*(a1.x+pad)-pad*.5,position.y*pad);
  float c=cos(a0.z),s=sin(a0.z);
  vec3 world=vec3(a0.x+at.x*c-at.y*s,.017,a0.y+at.x*s+at.y*c);
  vec3 eye=cameraPosition-world;
  vWay=vec3(eye.x*c+eye.z*s,-eye.x*s+eye.z*c,eye.y);
  vAt=at;
  vWorld=world.xz;
  vSize=a1;
  vColor=a2;
  vTime=vec4(t,a3.xyz);
  return t<0.||t>=a1.w?vec3(a0.x,-9.,a0.y):world;
}`;

const HEAD = `
uniform sampler2D noise;
uniform float ground;
uniform vec3 raw,sun;
varying vec2 vAt,vWorld;
varying vec3 vWay;
varying vec4 vSize,vColor;
varying vec4 vTime;
float zigzag(float at){float i=floor(at);return mix(rnd(i),rnd(i+1.),at-i);}
`;

const PAINT = `
  float edge=ground-length(vWorld);
  if(edge<0.)discard;
  float along=vAt.x,across=vAt.y,seed=vTime.z,clean=vTime.w;
  vec3 way=vWay;
  if(vSize.z>0.){
    // Bent round a circle: measured along its arc, from one end to the other.
    float turn=atan(vAt.y,vAt.x),r=length(vAt);
    along=vSize.x*.5-turn*vSize.z;
    across=r-vSize.z;
    vec2 out_=vAt/max(r,.01);
    way=vec3(dot(vWay.xy,vec2(out_.y,-out_.x)),dot(vWay.xy,out_),vWay.z);
  }
  float u=along/vSize.x;
  if(u<-.04||u>1.04)discard;
  float left_=1.-vTime.x/vSize.w;
  float there=ramp(0.,.09,vTime.x-clamp(u,0.,1.)*vTime.y);
  // It heals from both ends towards the middle.
  float heals=ramp(0.,.3,left_-.22*abs(u*2.-1.)*ramp(.6,.2,left_));
  float open=there*heals;
  if(open<=.001)discard;
  float taper=raise(max(4.*u*(1.-u),0.),.42);
  float bend=(texture2D(noise,vec2(along*.045+seed,.31)).r-.5)*1.3+(texture2D(noise,vec2(along*.19+seed,.7)).r-.5)*.5;
  // A clean cut runs in straight strokes from corner to corner.
  bend=mix(bend,(zigzag(along*.62+seed*37.)-.5)*.95,clean);
  float y=across-bend*vSize.y*taper;
  float hand=step(0.,y);
  vec4 wall=texture2D(noise,vec2(along*.11+seed*2.,.13+hand*.41));
  vec4 fine=texture2D(noise,vec2(along*.6+seed,.3+hand*.27));
  float near_=vSize.y*taper*open*mix(.42+.62*wall.r+.22*(fine.r-.5)+.1*fine.a,.5+.42*zigzag(along*.9+seed*19.+hand*7.),clean);
  float other=vSize.y*taper*open*(.42+.62*texture2D(noise,vec2(along*.11+seed*2.,.13+(1.-hand)*.41)).r);
  float gap=abs(y)-near_;
  vec4 stone=texture2D(noise,vWorld*.7);
  float hole=1.-ramp(-.02,.012,gap);
  // Look down into it: how deep the eye has sunk before it meets the far wall.
  float slope=-way.y/max(way.z,.2);
  float run=slope*sign(y)>0.?max(near_-abs(y),0.):abs(y)+other;
  float deep=run/max(abs(slope),.04);
  float layers=texture2D(noise,vec2(along*.35+seed,deep*.9)).r;
  vec3 wall_=raw*(.12+.6*layers)*exp(-deep*6.-run*13.);
  float fog_=texture2D(noise,vec2(along*.16-vTime.x*.1,deep*.3+vTime.x*.22)).b;
  vec3 light=vColor.rgb*vColor.a*hole*(raise(fog_,2.)*exp(-abs(deep-.9)*1.5)*.5)*(1.-.8*clean);
  light+=wall_*hole*.55*(1.-clean);
  // No sun down there: turned away from it, the pit takes none, not even at a grazing angle.
  if(hole>.5)normal=normalize((viewMatrix*vec4(-sun,0.)).xyz);
  // The lip: chipped bright stone, powder and a thread of light for a moment.
  float lip=exp(-max(gap,0.)*(9./max(vSize.y,.12)*.5))*(1.-hole);
  float chip=lip*ramp(.42,.7,stone.a*.5+stone.b*.3+lip*.4)*(1.-clean);
  float powder=exp(-max(gap,0.)*2.6/max(vSize.y,.15))*(1.-hole)*(.2+.5*stone.g)*open*(1.-.8*clean);
  vec3 matter=mix(raw,vec3(.05,.06,.075),clean)*(.62+.55*stone.r)*(1.-hole);
  float cover=max(hole*.98,max(chip*.9,powder*.55))*ramp(0.,.15,edge)*min(open*4.,1.);
  light+=vColor.rgb*exp(-abs(gap)*40.)*vColor.a*exp(-vTime.x*1.4)*there*taper*(1.-clean);
  float hot=exp(-abs(gap)*32.)+.08*exp(-abs(gap)*7.);
  light+=mix(vColor.rgb,vec3(1.),.3*ramp(.7,1.1,hot))*hot*clean*vColor.a*(.45+.75*exp(-vTime.x*1.6))*there*min(taper*2.,1.);
  light*=min(open*4.,1.);
  float shown=max(cover,min(max(light.r,max(light.g,light.b)),1.));
  if(shown<.01)discard;
  diffuseColor=vec4(matter*cover/shown,shown);
  totalEmissiveRadiance+=light/shown;
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "cael-rifts", ({ floor, low, uniforms }) => ({
    capacity: low ? 10 : 24,
    form: card(),
    material: solid({
      head: HEAD,
      mark: true,
      paint: PAINT,
      uniforms: {
        ground: uniforms.ground,
        noise: uniforms.noise,
        now: uniforms.now,
        raw: { value: floor.raw },
        sun: uniforms.sun,
      },
      vertex: VERTEX,
    }).material,
    order: 3,
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface Rift {
  /** Where it begins, or the middle it bends around. */
  at: T.Vector3;
  /** Angle on the ground, from x towards z: where it runs, or where the middle of the bend lies. */
  turn: number;
  /** Metres along it. */
  length: number;
  /** Half its width in metres. */
  wide: number;
  /** Radius of the circle it follows, from the right end to the left. Left out: straight. */
  round?: number;
  /** Seconds it takes to run from end to end. */
  spread: number;
  life: number;
  color: T.ColorRepresentation;
  /** How much shines up out of it. */
  glow: number;
  /** Cut by the rift itself: straight strokes, no powder, and lips that stay lit. */
  clean?: boolean;
  delay?: number;
}

const tone = new T.Color();

/** The floor pulled apart: a cleft one can look down into, which heals from its ends. */
export const rift = (stage: Stage, one: Rift) => {
  const swarm = system(stage);
  const birth = stage.now + (one.delay ?? 0);
  tone.set(one.color);
  const at = swarm.claim(birth + one.life);
  swarm.put(at, 0, one.at.x, one.at.z, one.turn, birth);
  swarm.put(at, 1, one.length, one.wide, one.round ?? 0, one.life);
  swarm.put(at, 2, tone.r, tone.g, tone.b, one.glow);
  swarm.put(at, 3, one.spread, Math.random(), one.clean === true ? 1 : 0, 0);
};
