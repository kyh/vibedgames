import * as T from "three";
import { CLEAR } from "./clear.ts";
import { crackTexture } from "./noise.ts";
import { solid, STONE } from "./solid.ts";
import { shareSwarm } from "./swarm.ts";
import type { Stage } from "./types.ts";

const CORNERS = 7;
const AROUND = CORNERS * 2;
const RINGS = 5;

const brick = () => {
  const points: number[] = [];

  const add = (...corners: [around: number, ring: number][]) => {
    const top = corners.every(([, ring]) => ring <= 1) ? 1 : 0;

    for (const [around, ring] of corners) {
      points.push(around % AROUND, ring, top);
    }
  };

  for (let i = 0; i < AROUND; i += 1) {
    add([0, 0], [i + 1, 1], [i, 1]);

    for (let ring = 1; ring < RINGS - 1; ring += 1) {
      add([i, ring], [i + 1, ring], [i, ring + 1]);
      add([i + 1, ring], [i + 1, ring + 1], [i, ring + 1]);
    }

    add([i, RINGS - 1], [i + 1, RINGS - 1], [0, RINGS]);
  }

  return new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3));
};

const VERTEX = `
uniform float now;
${CLEAR}
attribute vec4 a0,a1,a2,a3; // x z yaw birth | width thick lift tilt | axis seed hold sinks | ember heat
varying vec3 vRest,vBit;
varying float vTop,vUp;
varying vec4 vEmber;
vec2 corner(float i,float seed){
  float turn=(i+.78*(rnd(i,seed)-.5))/float(CORNERS)*6.28318;
  return vec2(cos(turn),sin(turn))*(.66+.42*rnd(i+9.,seed));
}
vec3 place(){
  float seed=a2.y,k=position.x,ring=position.y;
  float c=floor(k*.5);
  vec2 rim=corner(c,seed);
  if(mod(k,2.)>.5){
    vec2 next=corner(mod(c+1.,float(CORNERS)),seed);
    rim=mix(rim,next,.3+.4*rnd(c+21.,seed))*(1.-.16*rnd(c+33.,seed)*step(.45,rnd(c+37.,seed)));
  }
  float chip=rnd(k+ring*17.,seed);
  float out_=ring<.5?0.:ring<1.5?.93-.05*chip:ring<2.5?1.:ring<3.5?.94-.3*chip:ring<4.5?.3+.45*chip:0.;
  float down=ring<.5?0.:ring<1.5?.0:ring<2.5?.1+.1*chip:ring<3.5?.4+.3*chip:ring<4.5?.75+.35*chip:1.1;
  // Broken unevenly: the face that was paving is not quite flat.
  float warp=ring<2.5?(rnd(k+51.,seed)-.5)*.09*ring*.5:0.;
  vec3 at=vec3(rim.x*out_*a1.x,warp*a1.x-down*a1.y,rim.y*out_*a1.x);
  vBit=at+vec3(seed*3.1,0.,seed*5.7);
  float cy=cos(a0.z),sy=sin(a0.z);
  at.xz=vec2(at.x*cy-at.z*sy,at.x*sy+at.z*cy);
  vRest=vec3(a0.x+at.x,at.y,a0.y+at.z);
  vTop=position.z;

  float t=now-a0.w;
  float sink=clamp((t-a2.z)/a2.w,0.,1.);
  // Thrown up past its place, then it drops back into it.
  float up=t<0.?0.:1.-exp(-t*19.)*(cos(t*27.)+.35*sin(t*27.));
  // It shudders before it gives way.
  float shake=sin(now*71.+seed*40.)*ramp(a2.z-.28,a2.z,t)*(1.-sink)*.018;
  // A moment later it has slumped below the knee, and it bows out of the camera's way.
  float top=a1.z+a1.x*abs(sin(a1.w));
  float stand=mix(1.,min(1.,.36/max(top,.01)),raise(clamp((t-.2)/.35,0.,1.),2.));
  stand*=mix(.25,1.,clearOf(vec3(a0.x,top*.5,a0.y),a1.x));
  float tilt=a1.w*up*stand*(1.+.25*sink)+shake;
  vec3 axis=vec3(cos(a2.x),0.,sin(a2.x));
  at=at*cos(tilt)+cross(axis,at)*sin(tilt)+axis*dot(axis,at)*(1.-cos(tilt));
  at*=1.-.35*sink*sink;
  at.y+=a1.z*up*stand-sink*sink*(a1.z+a1.x*abs(sin(a1.w))+a1.y*.4+.06);
  vec3 world=vec3(a0.x,-.006,a0.y)+at;
  vUp=world.y;
  vEmber=vec4(a3.rgb,a3.w*exp(-max(t,0.)*1.1)*(1.-sink));
  return t<0.||sink>=1.?vec3(a0.x,-9.,a0.y):world;
}
`;

const HEAD = `
uniform sampler2D noise,cracks;
uniform vec3 floorRaw;
varying vec3 vRest,vBit;
varying float vTop,vUp;
varying vec4 vEmber;
${STONE}
`;

const PAINT = `
vec3 way=normalize(cross(dFdx(vBit),dFdy(vBit)));
vec4 a=threefold(noise,vBit*.55,way),b=threefold(noise,vBit*2.1+.4,way);
float grain=a.r*.4+b.g*.35+b.a*.25;
vec3 paving=paving(vRest.xz);
vec3 torn=floorRaw*(.5+.85*grain)*(1.-.35*raise(a.b,2.));
// Dust lies on the paving, and its edges have lost their face.
float worn=.2+.45*ramp(.45,.75,a.g*.6+b.r*.4);
vec3 stone=mix(torn*.82,mix(paving*(.8+.4*grain),torn*1.25,worn),vTop);
// The cleft it stands in keeps the light out.
stone*=mix(.3,1.,ramp(-.05,.2,vUp));
diffuseColor.rgb=stone;
normal=normalize(normal+(viewMatrix*vec4(a.r-.5,b.g-.5,a.g-.5,0.)).xyz*.34);
roughnessFactor=.95;
float vein=raise(1.-texture2D(cracks,vBit.xz*.33+vBit.y*.5).r,9.);
float near_=exp(-max(vUp,0.)*6.5)*(1.-vTop*.75);
totalEmissiveRadiance+=vEmber.rgb*vEmber.a*(near_*(.08+.75*b.b*b.b)+vein*(1.-vTop)*.9);
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "slabs", ({ floor, low, uniforms }) => {
    const { depth, material } = solid({
      head: `${floor.paint}\n${HEAD}`,
      paint: PAINT,
      uniforms: {
        ...floor.uniforms,
        cracks: { value: crackTexture() },
        eye: uniforms.eye,
        floorRaw: { value: floor.raw },
        noise: uniforms.noise,
        now: uniforms.now,
        watched: uniforms.watched,
      },
      vertex: VERTEX.replaceAll("CORNERS", String(CORNERS)),
    });

    return {
      capacity: low ? 160 : 460,
      depth,
      material,
      form: brick(),
      slots: ["a0", "a1", "a2", "a3"],
    };
  });

export interface Slab {
  x: number;
  z: number;
  /** Seconds from now until it breaks out. */
  delay: number;
  /** Radius in metres. */
  width: number;
  thick: number;
  /** Metres it is raised. */
  lift: number;
  /** Radians it is tipped, towards `lean`. */
  tilt: number;
  /** Angle on the ground (from x towards z) that its face is turned to. */
  lean: number;
  /** Seconds it stands, from the moment it breaks out. */
  hold: number;
  /** Seconds it takes to sink. */
  sinks: number;
  ember: T.Color;
  heat: number;
}

/** One slab of the floor itself, torn up, which stands for a while and sinks. */
export const slab = (stage: Stage, one: Slab) => {
  if (Math.hypot(one.x, one.z) > stage.ground.value - one.width * 0.5) {
    return;
  }

  const swarm = system(stage);
  const birth = stage.now + one.delay;
  const at = swarm.claim(birth + one.hold + one.sinks);
  swarm.put(at, 0, one.x, one.z, Math.random() * 6.28, birth);
  swarm.put(at, 1, one.width, one.thick, one.lift, one.tilt);
  swarm.put(at, 2, one.lean - Math.PI / 2, Math.random() * 7, one.hold, one.sinks);
  swarm.put(at, 3, one.ember.r, one.ember.g, one.ember.b, one.heat);
};
