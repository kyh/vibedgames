import * as T from "three";
import { crackTexture } from "../fx/noise.ts";
import { slab } from "../fx/slabs.ts";
import type { Slab } from "../fx/slabs.ts";
import { solid, STONE } from "../fx/solid.ts";
import type { SolidOptions } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";
import { palette } from "../regalia.ts";
import { slate } from "./varr-stone.ts";

const grip = `#include <lights_physical_fragment>
material.specularColor*=.15;
material.specularColorBlended*=.15;
material.specularF90=.06;`;

const black = (options: SolidOptions) => {
  const made = solid(options);
  const compile = made.material.onBeforeCompile.bind(made.material);

  made.material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_physical_fragment>",
      grip,
    );
  };

  return made;
};

const POOL_VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2; // x z turn birth | radius length life seed | heat grow spread cool
varying vec2 vAt,vWorld;
varying vec4 vSize,vForm;
varying float vAge;
vec3 place(){
  float t=now-a0.w;
  vec2 at=a1.y>0.?vec2((position.x*.5+.5)*a1.y,position.y*a1.x):position.xy*a1.x;
  float c=cos(a0.z),s=sin(a0.z);
  vec3 world=vec3(a0.x+at.x*c-at.y*s,.019,a0.y+at.x*s+at.y*c);
  vAt=at;
  vWorld=world.xz;
  vSize=a1;
  vForm=a2;
  vAge=t;
  return t<0.||t>=a1.z?vec3(a0.x,-9.,a0.y):world;
}`;

const POOL_HEAD = `
uniform sampler2D noise,cracks;
uniform float ground;
varying vec2 vAt,vWorld;
varying vec4 vSize,vForm;
varying float vAge;
`;

const POOL_PAINT = `
  float edge=ground-length(vWorld);
  if(edge<0.)discard;
  vec4 n=texture2D(noise,vAt*.16+vSize.w),fine=texture2D(noise,vAt*.9+vSize.w);
  bool lane=vSize.y>0.,wakes=vForm.y>0.;
  float far,own;
  if(lane){
    // It is torn in at both ends and never wider than the blow.
    float ends=max(ramp(.9,0.,vAt.x),ramp(vSize.y-.7,vSize.y,vAt.x));
    far=abs(vAt.y)/vSize.x+ends*.75;
    own=vAge-vAt.x/vSize.y*vForm.z;
  }else{
    far=length(vAt)/vSize.x;
    own=vAge-far*vForm.z;
  }
  if(own<=0.)discard;
  float border=far+n.g*.16+fine.g*.06;
  float body=1.-ramp(.9,1.,border);
  float left_=1.-ramp(.75,1.,vAge/vSize.z+(n.r-.5)*.15);
  float warmth=wakes?min(vAge/vForm.y,1.):exp(-own/vForm.w);
  if(wakes)warmth*=warmth;
  float heat=vForm.x*warmth;
  // Plates of crust drift on it; as it cools they close up.
  vec2 q=vAt*.27+(n.rg-.5)*.09+vSize.w;
  vec4 cell=texture2D(cracks,q),chip=texture2D(cracks,q*2.1+.37);
  float middle=1.-ramp(.3,1.,border);
  float open_=wakes?.05+.2*warmth*n.b:(.04+.62*warmth*warmth)*(.5+.65*middle)*(.5+1.*n.b);
  float lava=ramp(open_,open_*.55,cell.r);
  float hair=ramp(.05+.05*warmth,.01,chip.b)*ramp(.35,.7,n.b+.2*middle);
  float flow=texture2D(noise,vAt*.35+vec2(vAge*.07,-vAge*.04)).b;
  float deep=clamp(1.-cell.r/max(open_,.01),0.,1.);
  float hot=heat*(lava*(.5+.35*deep+.75*flow)+hair*.45*(1.-lava));
  vec3 light=mix(vec3(.6,.03,.004),vec3(1.,.2,.018),ramp(.1,.6,hot));
  light=mix(light,vec3(1.,.55,.13),ramp(.6,1.25,hot))*min(hot*1.75,2.1);
  // The crust beside a seam still glows dull red.
  light+=vec3(.55,.05,.006)*exp(-max(cell.r-open_,0.)*16.)*heat*.3*(1.-lava);
  vec3 crust=vec3(.022,.02,.021)*(.5+.9*fine.r)*(.3+1.4*cell.g);
  crust*=1.-.7*ramp(open_+.05,open_,cell.r);
  float cover=body*(wakes?(.35+.5*min(vAge/vForm.y*1.6,1.)):.96)*left_*ramp(0.,.15,edge);
  cover*=ramp(0.,.06,own);
  light*=body*left_*ramp(0.,.05,own);
  float shown=max(cover,min(max(light.r,max(light.g,light.b)),1.));
  if(shown<.01)discard;
  diffuseColor=vec4(crust*cover/shown,shown);
  totalEmissiveRadiance+=light/shown;
`;

const pools = (stage: Stage) =>
  shareSwarm(stage, "varr-lava", ({ uniforms }) => ({
    capacity: 12,
    form: card(),
    material: black({
      head: POOL_HEAD,
      mark: true,
      paint: POOL_PAINT,
      uniforms: {
        cracks: { value: crackTexture() },
        ground: uniforms.ground,
        noise: uniforms.noise,
        now: uniforms.now,
      },
      vertex: POOL_VERTEX,
    }).material,
    order: 3,
    slots: ["a0", "a1", "a2"],
  }));

export interface LavaOptions {
  at: T.Vector3;
  way?: T.Vector3;
  /** Metres it reaches, or half the width of a lane. */
  radius: number;
  /** Makes it a lane this long, from `at`. */
  length?: number;
  life: number;
  heat: number;
  /** Seconds it takes to grow hot under the floor. Left out: it starts molten and crusts over. */
  grow?: number;
  /** Seconds it takes to run out to its end. */
  spread: number;
  /** Seconds in which it loses two thirds of its heat. */
  cool?: number;
}

/** Molten stone on the floor, under plates of crust that close as it cools. */
export const molten = (stage: Stage, options: LavaOptions) => {
  const { at, cool = 1.3, grow = 0, heat, length = 0, life, radius, spread, way } = options;
  const swarm = pools(stage);
  const one = swarm.claim(stage.now + life);
  const turn = way ? Math.atan2(way.z, way.x) : Math.random() * 6.28;
  swarm.put(one, 0, at.x, at.z, turn, stage.now);
  swarm.put(one, 1, radius, length, life, Math.random());
  swarm.put(one, 2, heat, grow, spread, cool);
};

const CRUST_VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // x z yaw birth | width thick lift tilt | axis seed hold life | heat
varying vec3 vBit;
varying float vUp,vHeat;
vec3 place(){
  float t=now-a0.w;
  vec3 at=position.xzy*vec3(1.55,1.,1.55);
  at.xz*=.8+.4*rnd(floor(atan(at.z,at.x)*1.3),a2.y);
  at=vec3(at.x*a1.x,at.y*a1.y*4.,at.z*a1.x);
  vBit=at+vec3(a2.y*3.1,0.,a2.y*5.7);
  float cy=cos(a0.z),sy=sin(a0.z);
  at.xz=vec2(at.x*cy-at.z*sy,at.x*sy+at.z*cy);
  float up=t<0.?0.:1.-exp(-t*19.)*(cos(t*27.)+.35*sin(t*27.));
  // It stands for a moment, drops flat and rides on the lava.
  float fall=clamp((t-a2.z)/.26,0.,1.);fall*=fall;
  float jolt=exp(-max(t-a2.z-.26,0.)*9.)*step(1.,fall)*sin((t-a2.z)*40.)*.05;
  float sink=ramp(a2.w-.7,a2.w,t);
  float tilt=mix(a1.w,min(a1.w,.1+.14*rnd(a2.y,5.)),fall)*up+jolt;
  float lift=mix(a1.z,min(a1.z,.05),fall)*up;
  vec3 axis=vec3(cos(a2.x),0.,sin(a2.x));
  at=at*cos(tilt)+cross(axis,at)*sin(tilt)+axis*dot(axis,at)*(1.-cos(tilt));
  at.y+=lift-sink*(.16+a1.y*2.);
  vUp=at.y;
  vHeat=a3.x*exp(-max(t,0.)*a3.y);
  return t<0.||t>=a2.w?vec3(a0.x,-9.,a0.y):vec3(a0.x,0.,a0.y)+at;
}
`;

const CRUST_HEAD = `
uniform sampler2D noise,cracks;
varying vec3 vBit;
varying float vUp,vHeat;
${STONE}`;

const CRUST_PAINT = `
vec3 way=normalize(cross(dFdx(vBit),dFdy(vBit)));
vec4 a=threefold(noise,vBit*.7,way),b=threefold(noise,vBit*2.3+.3,way);
vec4 split_=texture2D(cracks,vBit.xz*.3+vBit.y*.4);
float side=ramp(.75,.3,abs(way.y));
vec3 crust=vec3(.04,.035,.034)*(.45+1.1*(a.g*.5+b.r*.5));
float wide=.03+.09*ramp(.4,.7,a.r);
float vein=ramp(wide,wide*.3,split_.r);
crust*=1.-.7*vein;
diffuseColor.rgb=crust;
normal=normalize(normal+(viewMatrix*vec4(a.r-.5,b.g-.5,a.g-.5,0.)).xyz*.45);
roughnessFactor=.9;
// The torn sides are still soft; they drip and go dark from the top.
float low_=exp(-max(vUp,0.)*1.1);
float hot=vHeat*(side*(.35+.9*b.b)*(.45+.75*low_)+vein*(.35+.8*b.b));
vec3 light=mix(vec3(.6,.03,.004),vec3(1.,.2,.018),ramp(.1,.6,hot));
light=mix(light,vec3(1.,.55,.13),ramp(.6,1.25,hot))*min(hot*1.6,1.9);
totalEmissiveRadiance+=light;
`;

const crusts = (stage: Stage) =>
  shareSwarm(stage, "varr-crust", ({ low, uniforms }) => ({
    ...black({
      head: CRUST_HEAD,
      paint: CRUST_PAINT,
      uniforms: {
        cracks: { value: crackTexture() },
        noise: uniforms.noise,
        now: uniforms.now,
      },
      vertex: CRUST_VERTEX,
    }),
    capacity: low ? 70 : 200,
    form: slate(),
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface Crust {
  x: number;
  z: number;
  delay: number;
  width: number;
  thick: number;
  lift: number;
  tilt: number;
  /** Angle on the ground that its face is turned to. */
  lean: number;
  /** Seconds it stands before it drops flat. */
  hold: number;
  life: number;
  heat: number;
  /** Share of the heat lost a second. */
  cools: number;
}

const seats = palette.length;
const chest = new T.Vector3();

const headroom = (
  { body, camera: { position }, local }: Stage,
  x: number,
  z: number,
  width: number,
) => {
  let most = Infinity;

  for (let seat = 0; seat < seats; seat += 1) {
    const one = body(seat);

    if (one.alive) {
      one.chest(chest);
      const [farX, farZ] = [chest.x - position.x, chest.z - position.z];
      const [ownX, ownZ] = [x - position.x, z - position.z];
      const away = Math.max(0.1, Math.hypot(farX, farZ));
      const share = (ownX * farX + ownZ * farZ) / (away * away);
      const thrown = seat === local ? 0 : 2.6;
      const aside = Math.hypot(ownX - farX * share, ownZ - farZ * share);

      if (share > 0 && share < 1.05 + thrown / away && aside < 0.35 + width * 1.3) {
        most = Math.min(
          most,
          position.y + (Math.min(0.95, chest.y - 0.3) - position.y) * Math.min(1, share),
        );
      }
    }
  }

  return Math.max(0.2, most * 0.72);
};

const bowed = (stage: Stage, one: Crust) => {
  const rise = 1.12 * (one.lift + one.width * 1.2 * Math.sin(one.tilt)) + one.thick * 0.5;
  const share = Math.min(1, headroom(stage, one.x, one.z, one.width) / rise);

  return {
    ...one,
    lift: one.lift * share,
    thick: one.thick * (0.4 + 0.6 * share),
    tilt: Math.asin(Math.min(1, Math.sin(one.tilt) * share)),
    width: one.width * (0.6 + 0.4 * share),
  };
};

/** One dark plate with molten sides: it rears up, drops flat within `hold` and a quarter second, and sinks. It never covers the chest of a fighter behind it. */
export const crust = (stage: Stage, wanted: Crust) => {
  if (Math.hypot(wanted.x, wanted.z) > stage.ground.value - wanted.width * 0.5) {
    return;
  }

  const one = bowed(stage, wanted);
  const swarm = crusts(stage);
  const birth = stage.now + one.delay;
  const at = swarm.claim(birth + one.life);
  swarm.put(at, 0, one.x, one.z, Math.random() * 6.28, birth);
  swarm.put(at, 1, one.width, one.thick, one.lift, one.tilt);
  swarm.put(at, 2, one.lean - Math.PI / 2, Math.random() * 7, one.hold, one.life);
  swarm.put(at, 3, one.heat, one.cools, 0, 0);
};

/** Uses both systems for an instant, so the first cast compiles nothing. */
export const warmLava = (stage: Stage) => {
  molten(stage, { at: stage.scene.position, heat: 0, life: 0.01, radius: 0.01, spread: 0.01 });

  crust(stage, {
    cools: 1,
    delay: 0,
    heat: 0,
    hold: 0,
    lean: 0,
    life: 0.01,
    lift: 0,
    thick: 0.01,
    tilt: 0,
    width: 0.01,
    x: 0,
    z: 0,
  });
};

const knee = 0.4;

const lowered = (one: Slab) => {
  const share = Math.min(1, knee / (one.lift + one.width * 1.08 * Math.sin(one.tilt)));

  return {
    ...one,
    lift: one.lift * share,
    thick: one.thick * (0.5 + 0.5 * share),
    tilt: Math.asin(Math.min(1, Math.sin(one.tilt) * share)),
  };
};

/**
 * A slab of the floor that leaves fighters in sight: a `landmark` stands as long as it holds, any
 * other drops away at once and leaves a low one, under knee height, in its place.
 */
export const settle = (stage: Stage, one: Slab, landmark: boolean) => {
  if (landmark) {
    slab(stage, one);

    return;
  }

  const after = lowered(one);
  slab(stage, after);

  if (after.tilt < one.tilt * 0.85) {
    slab(stage, { ...one, hold: 0.26 + Math.random() * 0.06, sinks: 0.34 });
  }
};
