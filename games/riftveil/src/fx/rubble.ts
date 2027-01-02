import * as T from "three";
import type { Burst } from "./aim.ts";
import { scatter, throwAlong } from "./aim.ts";
import { CLEAR } from "./clear.ts";
import type { Range } from "./noise.ts";
import { pick } from "./noise.ts";
import { solid, STONE } from "./solid.ts";

import { shareSwarm } from "./swarm.ts";
import type { Stage } from "./types.ts";

const FLIGHT = `
uniform float now;
${CLEAR}
attribute vec4 a0,a1,a2,a3; // origin birth | velocity life | size long seed gravity | color glow
varying vec3 vBit;
varying vec4 vTone;
varying float vUp;
vec3 turned(vec3 p,vec3 axis,float by){return p*cos(by)+cross(axis,p)*sin(by)+axis*dot(axis,p)*(1.-cos(by));}
vec3 flight(vec3 at,float rest){
  float seed=a2.z,g=max(a2.w,.1),t=max(now-a0.w,0.),left_=t;
  float high=max(a0.y-rest,0.),up=a1.y,keep=1.;
  float fall=(up+sqrt(max(up*up+2.*g*high,0.)))/g,across=0.,y=high;
  bool moving=true;
  for(int i=0;i<3;i++){
    if(left_<=fall)break;
    left_-=fall;across+=fall*keep;keep*=.42;
    up=abs(up-g*fall)*.32;fall=2.*up/g;y=0.;
    if(i==2)moving=false;
  }
  if(moving)across+=left_*keep;else left_=0.;
  float spin=(3.+9.*rnd(seed,3.))*across+seed*6.;
  vec3 axis=normalize(vec3(rnd(seed,1.)-.5,rnd(seed,2.)-.5,rnd(seed,4.)-.5)+1e-3);
  float sink=ramp(a1.w-.55,a1.w,t);
  at=turned(at,axis,spin)*(1.-sink*.6);
  vec3 to=vec3(a0.x+a1.x*across,rest+max(moving?y+up*left_-.5*g*left_*left_:0.,0.)-sink*rest*3.,a0.z+a1.z*across);
  at*=mix(.1,1.,clearOf(to,a2.x));
  vUp=at.y+to.y;
  vTone=a3;
  return now<a0.w||t>=a1.w?vec3(a0.x,-9.,a0.z):to+at;
}
`;

const CHUNK = `${FLIGHT}
vec3 place(){
  // Cut by a few planes of its own, which leaves big faces and sharp edges.
  vec3 at=position;
  for(int i=0;i<6;i++){
    float k=float(i)+a2.z*11.;
    vec3 way=normalize(vec3(rnd(k,1.),rnd(k,2.),rnd(k,3.))-.5+1e-3);
    at-=way*max(0.,dot(at,way)-.34-.34*rnd(k,4.));
  }
  at*=vec3(1.,.62+.3*rnd(a2.z,7.),a2.y)*a2.x;
  vBit=at+a2.z*3.;
  return flight(at,a2.x*.32);
}
`;

const CHUNK_HEAD = `
uniform sampler2D noise;
varying vec3 vBit;
varying vec4 vTone;
varying float vUp;
${STONE}`;

const CHUNK_PAINT = `
vec3 way=normalize(cross(dFdx(vBit),dFdy(vBit)));
vec4 a=threefold(noise,vBit*2.3,way),b=threefold(noise,vBit*.9,way);
diffuseColor.rgb=vTone.rgb*(.55+.8*(a.g*.5+b.r*.5));
normal=normalize(normal+(viewMatrix*vec4(a.r-.5,a.g-.5,b.r-.5,0.)).xyz*.3);
totalEmissiveRadiance+=vec3(1.,.3,.06)*vTone.a*raise(a.b,2.)*1.6;
`;

const SHARD = `${FLIGHT}
vec3 place(){
  vec3 at=position;
  at.xz*=.55+.6*rnd(floor(position.y*3.)+a2.z*9.,2.);
  at*=vec3(1.,a2.y,.45)*a2.x;
  at.x+=at.y*(rnd(a2.z,8.)-.5)*.6;
  vBit=at+a2.z*3.;
  return flight(at,a2.x*.2);
}
`;

/** GLSL for fragments: ice and glass, whose light is the sky at their edges and the sun on a facet. */
export const CRYSTAL = `
uniform sampler2D noise;
uniform vec3 sun,sunlight,sky;
vec3 crystal(vec3 tone,vec3 normal_,vec3 eye,vec3 bit,out vec3 shine){
  float face=clamp(dot(normal_,eye),0.,1.),rim=raise(1.-face,2.4);
  vec3 lamp=normalize((viewMatrix*vec4(sun,0.)).xyz);
  float glint=raise(max(dot(reflect(-lamp,normal_),eye),0.),22.);
  float cloud_=texture2D(noise,bit.xy*.8+bit.z*.5).g,frost_=texture2D(noise,bit.yz*2.3).b;
  // Light that came through from behind.
  float through=raise(max(dot(-lamp,eye)*.5+.5,0.),2.);
  shine=tone*(.1+.3*through)+sky*rim*.55+sunlight*glint*.5+vec3(.85,.95,1.)*frost_*frost_*.16;
  return mix(tone*.38,vec3(.86,.95,1.),.18+.45*rim+.3*cloud_*cloud_);
}
`;

const SHARD_HEAD = `
varying vec3 vBit;
varying vec4 vTone;
varying float vUp;
${CRYSTAL}`;

const SHARD_PAINT = `
vec3 shine;
diffuseColor.rgb=crystal(vTone.rgb,normal,normalize(vViewPosition),vBit*4.,shine);
roughnessFactor=.22;
totalEmissiveRadiance+=shine+vTone.rgb*vTone.a;
`;

const splinter = () => {
  const geometry = new T.CylinderGeometry(0.05, 0.05, 2, 5, 3).toNonIndexed();
  const position = geometry.getAttribute("position");

  for (let i = 0; i < position.count; i += 1) {
    const wide = Math.abs(position.getY(i)) < 0.5 ? 9 : 0.4;
    position.setX(i, position.getX(i) * wide);
    position.setZ(i, position.getZ(i) * wide);
  }

  return new T.BufferGeometry().setAttribute("position", position);
};

const SLOTS = ["a0", "a1", "a2", "a3"] as const;

const chunks = (stage: Stage) =>
  shareSwarm(stage, "rubble", ({ low, uniforms }) => ({
    ...solid({
      head: CHUNK_HEAD,
      paint: CHUNK_PAINT,
      uniforms: {
        eye: uniforms.eye,
        noise: uniforms.noise,
        now: uniforms.now,
        watched: uniforms.watched,
      },
      vertex: CHUNK,
    }),
    capacity: low ? 140 : 420,
    form: new T.BufferGeometry().setAttribute(
      "position",
      new T.IcosahedronGeometry(1, 1).getAttribute("position"),
    ),
    slots: SLOTS,
  }));

const splinters = (stage: Stage) =>
  shareSwarm(stage, "shards", ({ low, uniforms }) => ({
    ...solid({
      head: SHARD_HEAD,
      paint: SHARD_PAINT,
      roughness: 0.2,
      uniforms: {
        eye: uniforms.eye,
        noise: uniforms.noise,
        now: uniforms.now,
        sky: uniforms.sky,
        sun: uniforms.sun,
        sunlight: uniforms.sunlight,
        watched: uniforms.watched,
      },
      vertex: SHARD,
    }),
    capacity: low ? 120 : 360,
    form: splinter(),
    slots: SLOTS,
  }));

export interface RubbleOptions extends Burst {
  /** Left out: the floor's own stone. */
  color?: T.ColorRepresentation;
  /** Radius of a stone, or half the width of a shard, in metres. */
  size: Range;
  /** Length against width. Default 1 for stone, 2 to 4 for shards. */
  long?: Range;
  /** Stones: veins that still glow. Shards: light of their own. Default 0. */
  heat?: number;
  /** Left out: 14, or more for what would still fly above the knee after half a second. */
  gravity?: number;
}

const KNEE = 0.4;
const DOWN = 0.55;
const from = new T.Vector3();
const way = new T.Vector3();
const tone = new T.Color();

const hurl = (stage: Stage, kind: typeof chunks, options: RubbleOptions, long: Range) => {
  const { at, count, delay = 0, heat = 0, over = 0, radius = 0, spread = 1 } = options;
  const swarm = kind(stage);
  const many = Math.ceil(count * (stage.low ? 0.5 : 1));

  if (options.color === undefined) {
    tone.copy(stage.floor.raw);
  } else {
    tone.set(options.color);
  }

  for (let i = 0; i < many; i += 1) {
    const birth = stage.now + delay + (over * i) / many;
    const lasts = pick(options.life);
    from.copy(scatter()).multiplyScalar(radius).add(at);
    throwAlong(way, options.way, spread).multiplyScalar(pick(options.speed));
    const one = swarm.claim(birth + lasts);
    const falls = (from.y - KNEE + way.y * DOWN) / (DOWN ** 2 / 2);
    const gravity = options.gravity ?? Math.max(14, falls);
    const shade = 0.8 + Math.random() * 0.4;
    swarm.put(one, 0, from.x, Math.max(from.y, 0.02), from.z, birth);
    swarm.put(one, 1, way.x, way.y, way.z, lasts);
    swarm.put(one, 2, pick(options.size), pick(long), Math.random(), gravity);
    swarm.put(one, 3, tone.r * shade, tone.g * shade, tone.b * shade, heat);
  }
};

/** Broken stone that is thrown, bounces, lies there and sinks. Casts shadows. */
export const rubble = (stage: Stage, options: RubbleOptions) => {
  hurl(stage, chunks, options, options.long ?? [0.7, 1.2]);
};

/** Splinters of ice, glass or metal that glint as they turn. Casts shadows. */
export const shards = (stage: Stage, options: RubbleOptions) => {
  hurl(stage, splinters, options, options.long ?? [1.6, 3.6]);
};
