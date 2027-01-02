import * as T from "three";
import { solid } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // x z turn birth | length, half width, round, life | color glow | spread seed
varying vec2 vAt,vWorld;
varying vec3 vWay;
varying vec4 vSize,vColor;
varying vec3 vTime;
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
  vTime=vec3(t,a3.xy);
  return t<0.||t>=a1.w?vec3(a0.x,-9.,a0.y):world;
}`;

const HEAD = `
uniform sampler2D noise;
uniform float ground;
uniform vec3 raw,sun;
varying vec2 vAt,vWorld;
varying vec3 vWay;
varying vec4 vSize,vColor;
varying vec3 vTime;
float zigzag(float at){float i=floor(at);return mix(rnd(i),rnd(i+1.),at-i);}
`;

const PAINT = `
  float edge=ground-length(vWorld);
  if(edge<0.)discard;
  float along=vAt.x,across=vAt.y,seed=vTime.z;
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
  float heals=ramp(0.,.45,left_-.22*abs(u*2.-1.)*ramp(.6,.2,left_));
  float open=there*heals;
  if(open<=.001)discard;
  float taper=raise(max(4.*u*(1.-u),0.),.42),span=max(vSize.y*2.2,.35);
  // It runs in strokes from corner to corner, and its two sides do not quite match.
  float bend=(zigzag(along*.85/span+seed*37.)-.5)*1.5+(zigzag(along*2.7/span+seed*11.)-.5)*.55;
  if(vSize.z>0.)bend*=.35;
  float y=across-bend*vSize.y*min(taper*1.5,1.);
  float whole=vSize.y*taper*open;
  vec2 half_=whole*(vec2(.34)+.5*vec2(zigzag(along*1.3/span+seed*19.),zigzag(along*1.3/span+seed*53.))
    +.34*(vec2(zigzag(along*4.7+seed*7.),zigzag(along*4.7+seed*29.))-.4));
  float near_=y>0.?half_.x:half_.y,gap=abs(y)-near_;
  vec4 stone=texture2D(noise,vWorld*.7);
  float hole=1.-ramp(-.012,.008,gap);
  // A wedge: the eye goes down until it meets one wall or the other.
  float pit=clamp(vSize.y*2.6,.16,1.3),slope=-way.y/max(way.z,.2);
  vec2 walls=vec2(half_.x-y,half_.y+y)/max(vec2(slope,-slope)+half_/pit,vec2(.02));
  walls=mix(walls,vec2(9.),step(walls,vec2(0.)));
  float deep=clamp(min(walls.x,walls.y)/pit,0.,1.),side_=walls.x<walls.y?1.:-1.;
  vec4 layers=texture2D(noise,vec2(along*.42+seed,deep*pit*.55+side_*.3));
  float ledge=.55+.75*ramp(.38,.6,texture2D(noise,vec2(along*.09+side_,deep*pit*1.9)).r);
  float face_=.75+.45*side_*(vSize.z>0.?0.:sin(sun.x*2.+seed));
  vec3 rock=raw*(.34+.9*layers.r)*ledge*face_*(1.-.86*ramp(.0,.5,deep));
  // The rift shines up from the bottom and colors the walls above it.
  float flow=texture2D(noise,vec2(along*.22-vTime.x*.16+seed,vTime.x*.1)).b;
  float power=vColor.a*exp(-vTime.x*1.25)*(.55+.9*flow);
  vec3 light=rock*hole*.8;
  light+=hole*power*(vColor.rgb*(raise(deep,3.2)*1.5+.22*raise(deep,1.5)*layers.r*layers.r)+vec3(.55,.8,.85)*ramp(.8,1.,deep)*ramp(.35,.7,flow)*1.1);
  // No sun down there: turned away from it, the pit takes none, not even at a grazing angle.
  if(hole>.5)normal=normalize((viewMatrix*vec4(-sun,0.)).xyz);
  // The lip: chipped stone in the floor's own color, its powder, and a little light that spills out.
  float lip=exp(-max(gap,0.)*(5./max(vSize.y,.1)))*(1.-hole);
  float chip=lip*ramp(.42,.7,stone.a*.5+stone.b*.3+lip*.4);
  float powder=exp(-max(gap,0.)*2.2/max(vSize.y,.12))*(1.-hole)*(.25+.5*stone.g)*open;
  vec3 matter=raw*(.75+.6*stone.r)*(1.-hole);
  float cover=max(hole*.98,max(chip*.9,powder*.6))*ramp(0.,.15,edge)*min(open*4.,1.);
  light+=vColor.rgb*exp(-max(gap,0.)*3.2/max(vSize.y,.12))*(1.-hole)*power*.12*there*min(taper*2.,1.);
  light*=min(open*4.,1.);
  float shown=max(cover,min(max(light.r,max(light.g,light.b)),1.));
  if(shown<.01)discard;
  diffuseColor=vec4(matter*cover/shown,shown);
  totalEmissiveRadiance+=light/shown;
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "cael-rifts", ({ floor, low, uniforms }) => ({
    capacity: low ? 18 : 40,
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
  swarm.put(at, 3, one.spread, Math.random(), 0, 0);
};
