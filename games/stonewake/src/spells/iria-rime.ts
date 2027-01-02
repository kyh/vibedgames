import type * as T from "three";
import { crackTexture, pick } from "../fx/noise.ts";
import type { Range } from "../fx/noise.ts";
import { solid } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2; // x z turn birth | radius length life spread | seed kind white cover (snow above 0, a wet dark skin below)
varying vec2 vAt,vWorld;
varying vec4 vForm,vKind;
varying float vAge;
vec3 place(){
  float t=now-a0.w,wide=a1.x*1.12;
  vec2 at=a1.y>0.?vec2(mix(-wide,a1.y+wide,position.x*.5+.5),position.y*wide):position.xy*wide;
  float c=cos(a0.z),s=sin(a0.z);
  vec3 world=vec3(a0.x+at.x*c-at.y*s,.012,a0.y+at.x*s+at.y*c);
  vAt=at;vWorld=world.xz;vForm=a1;vKind=a2;vAge=t;
  return t<0.||t>=a1.z?vec3(a0.x,-9.,a0.y):world;
}`;

const HEAD = `
uniform sampler2D noise,cracks;
uniform float ground;
uniform vec3 sky;
varying vec2 vAt,vWorld;
varying vec4 vForm,vKind;
varying float vAge;
// Needles of frost that grow along x, each with barbs of its own.
float fern(vec2 p,float seed){
  float spine=texture2D(noise,vec2(p.x*.13+seed,p.y*.62+seed*3.)).b;
  float left_=texture2D(noise,vec2(p.x*.5+p.y*.9,p.y*.5-p.x*.28+seed)).b;
  float right_=texture2D(noise,vec2(p.x*.5-p.y*.9,p.y*.5+p.x*.28-seed)).b;
  return clamp(raise(spine,1.5)*.9+max(raise(left_,2.),raise(right_,2.))*.6,0.,1.);
}`;

const PAINT = `
float edge=ground-length(vWorld);
if(edge<0.)discard;
bool lane=vForm.y>0.;
float r=length(vAt),seed=vKind.x,run=1.-raise(1.-clamp(vAge/max(vForm.w,.01),0.,1.),vKind.y>.5?1.5:2.2);
bool wet=vKind.w<0.;
vec4 n=texture2D(noise,vWorld*.17),fine=texture2D(noise,vWorld*.9+seed);
float far,front;
vec2 grain;
if(lane){
  float along=clamp(vAt.x,0.,vForm.y);
  far=length(vec2(vAt.x-along,vAt.y))/vForm.x;
  front=(clamp(vAge/max(vForm.w,.01),0.,1.2)*(vForm.y+vForm.x)-vAt.x)/vForm.x;
  grain=vec2(far*vForm.x,vAt.x*1.2);
}else{
  far=r/vForm.x;
  float a=atan(vAt.y,vAt.x);
  // Inwards from the rim for a trap that closes, outwards from the middle for the rest.
  front=vKind.y>.5?far-(1.-run)*1.02:run*1.08-far;
  float rays=floor(3.+vForm.x*2.2);
  grain=vec2(r,a*rays*.3183);
}
// Long and short needles at the rim, never a clean circle.
float spikes=texture2D(noise,vec2(grain.y*.31+seed,far*.06+seed)).b*.55+texture2D(noise,vec2(grain.y*.83-seed,far*.1)).b*.3;
float inside=1.-far+(wet?spikes*.2-.12:spikes*.42-.3+(n.g-.5)*.1);
float age=vAge/vForm.z,thaw=ramp(.62,1.,age+(n.g-.5)*.16);
float there=ramp(0.,.05,inside-thaw*.9)*ramp(0.,.12,front+(spikes-.3)*.25);
if(there<.01)discard;
// It grows in sheets that met and stopped each other, each with a way of its own.
vec4 sheet=texture2D(cracks,vWorld*.055+(n.rg-.5)*.05);
float turned=sheet.g*12.6+seed*6.;
vec2 own=vec2(vWorld.x*cos(turned)+vWorld.y*sin(turned),vWorld.y*cos(turned)-vWorld.x*sin(turned));
float leaf=fern(own*.8,seed+sheet.g),small=fern(own*2.3+7.,seed+.37)+.5*ramp(.05,.0,sheet.r);
float white=clamp(leaf*.95+small*.55*(.4+n.r)+fine.a*.12-.1,0.,1.);
white*=mix(.35,1.,ramp(.2,.62,n.g*.6+far*.4))*vKind.z;
white+=.5*ramp(.14,.0,inside-thaw*.9);
white=clamp(white,0.,1.)*(1.-thaw*.6);
// Blown snow fills the lee of every bump, in tongues along the wind, until little stone is left.
float bank=texture2D(noise,vAt*vec2(.1,.3)+seed).g*.6+texture2D(noise,vAt*vec2(.27,.8)-seed).r*.4;
float grown=clamp(vAge/2.4,0.,1.),low_=.66-.34*grown+thaw*.5;
float lies=ramp(low_,low_+.16,bank+.14*(1.-far))*max(vKind.w,0.);
white=mix(white,wet?white*.14+.8*ramp(.07,.0,inside):1.,wet?1.:lies*.9);
float fresh=exp(-abs(front)*(wet?14.:9.))*(wet?1.-run*run:exp(-vAge*2.));
// A skin of clear ice darkens the stone; the frost lies white on it.
vec3 dark=wet?vec3(.006,.03,.065):vec3(.06,.1,.14),snow=mix(vec3(.28,.41,.6),vec3(.16,.25,.38)*(.7+.6*bank),lies);
diffuseColor.rgb=mix(dark,snow*(.7+.4*fine.r),white);
diffuseColor.a=there*ramp(0.,.15,edge)*mix(wet?.96:.42,wet?.98:.94,white)*(1.-thaw*.35);
roughnessFactor=mix(wet?.95:.3,wet||lies>.1?.97:.75,white);
normal=normalize(normal+(viewMatrix*vec4(leaf-.4,0.,small-.4,0.)).xyz*(wet?.06:.22));
totalEmissiveRadiance+=snow*sky*white*.4+vec3(.55,.85,1.)*(fresh*.8+raise(fine.a,16.)*white*2.)+(wet?vec3(.0,.02,.05):vec3(0.));
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "iria rime", ({ low, uniforms }) => ({
    capacity: low ? 12 : 26,
    form: card(),
    material: solid({
      head: HEAD,
      mark: true,
      paint: PAINT,
      uniforms: {
        cracks: { value: crackTexture() },
        ground: uniforms.ground,
        noise: uniforms.noise,
        now: uniforms.now,
        sky: uniforms.sky,
      },
      vertex: VERTEX,
    }).material,
    order: 2,
    slots: ["a0", "a1", "a2"],
  }));

export interface Rime {
  at: T.Vector3;
  /** Metres it reaches, or half the width of a lane. */
  radius: number;
  /** Makes it a lane this long, along `way`. */
  length?: number;
  way?: T.Vector3;
  /** Seconds until it has thawed. */
  life: Range;
  /** Seconds it takes to grow. Default 0.3. */
  spread?: number;
  /** It closes in from the rim. */
  closing?: boolean;
  /** How much of it is white, 0 to 1. Default 1. */
  white?: number;
  /** How much blown snow comes to lie on it, along `way`, 0 to 1. Default 0. */
  drift?: number;
  /** A dark wet skin with a bright rim, which stands out on pale stone: a warning. */
  wet?: boolean;
  delay?: number;
}

/** Frost that creeps over the stone in needles, over a dark skin of ice. */
export const rime = (stage: Stage, options: Rime) => {
  const { at, closing = false, drift = 0, length = 0, spread = 0.3, way, wet, white = 1 } = options;
  const swarm = system(stage);
  const birth = stage.now + (options.delay ?? 0);
  const life = pick(options.life);
  const turn = way ? Math.atan2(way.z, way.x) : Math.random() * 6.28;
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, at.x, at.z, turn, birth);
  swarm.put(one, 1, options.radius, length, life, spread);
  swarm.put(one, 2, Math.random(), Number(closing), white, wet === true ? -1 : drift);
};
