import * as T from "three";
import { CRYSTAL } from "./rubble.ts";
import { solid } from "./solid.ts";
import { shareSwarm } from "./swarm.ts";
import type { Stage } from "./types.ts";

const SIDES = 6;

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // foot birth | tall wide tilt lean | hold melts seed glow | color grows
varying vec3 vBit;
varying vec4 vTone;
varying float vAlong,vBreak;
vec3 place(){
  float t=now-a0.w,seed=a2.z;
  float up=t<0.?0.:1.-exp(-t/max(a3.w,.01)*3.2)*cos(t/max(a3.w,.01)*3.4);
  float gone=clamp((t-a2.x)/a2.y,0.,1.);
  float side=rnd(position.x+seed*13.),ring=position.y;
  float turn=(position.x+.7*(side-.5))/float(SIDES)*6.28318+seed*6.;
  // A prism that leans to one side and is cut off at a slant, as real crystals are.
  float wide=ring<.5?.82:ring<1.5?1.:ring<2.5?.78:0.;
  float high=ring<.5?-.18:ring<1.5?.22:ring<2.5?.68+.16*side:1.;
  vec3 at=vec3(cos(turn)*wide*a1.y,high*a1.x,sin(turn)*wide*a1.y*(.7+.4*rnd(seed,5.)));
  if(ring>2.5)at.xz+=vec2(cos(seed*40.),sin(seed*40.))*a1.y*.35;
  vBit=at+seed*3.;
  vAlong=high;
  at.y*=up;
  at.xz*=mix(.4,1.,min(up,1.));
  at*=1.-gone*gone;
  float c=cos(a1.z),s=sin(a1.z);
  at=vec3(at.x*c+at.y*s,at.y*c-at.x*s,at.z);
  c=cos(a1.w);s=sin(a1.w);
  at.xz=vec2(at.x*c-at.z*s,at.x*s+at.z*c);
  vTone=vec4(a3.rgb,a2.w*exp(-max(t,0.)*5.));
  vBreak=gone;
  return t<0.||gone>=1.?vec3(a0.x,-9.,a0.z):a0.xyz+at;
}
`;

const HEAD = `
varying vec3 vBit;
varying vec4 vTone;
varying float vAlong,vBreak;
${CRYSTAL}`;

const PAINT = `
vec3 shine;
diffuseColor.rgb=crystal(vTone.rgb,normal,normalize(vViewPosition),vBit*1.6,shine);
// Deep and dark at the foot, clear towards the point.
float clear_=ramp(-.1,.9,vAlong);
diffuseColor.rgb*=mix(.45,1.1,clear_);
roughnessFactor=.18;
totalEmissiveRadiance+=shine*mix(.4,1.1,clear_)+vTone.rgb*vTone.a;
`;

const crystal = () => {
  const points: number[] = [];

  const add = (...corners: [around: number, ring: number][]) => {
    for (const [around, ring] of corners) {
      points.push(around % SIDES, ring, 0);
    }
  };

  for (let i = 0; i < SIDES; i += 1) {
    for (let ring = 0; ring < 2; ring += 1) {
      add([i, ring], [i, ring + 1], [i + 1, ring]);
      add([i + 1, ring], [i, ring + 1], [i + 1, ring + 1]);
    }

    add([i, 2], [0, 3], [i + 1, 2]);
  }

  return new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3));
};

const system = (stage: Stage) =>
  shareSwarm(stage, "spikes", ({ low, uniforms }) => ({
    ...solid({
      head: HEAD,
      paint: PAINT,
      roughness: 0.18,
      uniforms: {
        noise: uniforms.noise,
        now: uniforms.now,
        sky: uniforms.sky,
        sun: uniforms.sun,
        sunlight: uniforms.sunlight,
      },
      vertex: VERTEX.replaceAll("SIDES", String(SIDES)),
    }),
    capacity: low ? 120 : 320,
    form: crystal(),
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface Spike {
  /** Its foot. */
  at: T.Vector3;
  /** Metres. */
  tall: number;
  /** Radius in metres. */
  wide: number;
  /** Radians it leans over, towards the ground angle `lean` (from x towards z). */
  tilt?: number;
  lean?: number;
  color: T.ColorRepresentation;
  delay?: number;
  /** Seconds to shoot up. Default 0.1. */
  grows?: number;
  /** Seconds it stands. Default 1.5. */
  hold?: number;
  /** Seconds to shrink away. Default 0.3. Add `shards` at that moment if it should burst. */
  melts?: number;
  /** Light of its own as it is born. Default 0.5. */
  glow?: number;
}

const tone = new T.Color();

/** One crystal of ice, glass or jade that shoots up, stands and shrinks away. Casts a shadow. */
export const spike = (stage: Stage, one: Spike) => {
  const { at, delay = 0, hold = 1.5, melts = 0.3 } = one;
  const swarm = system(stage);
  const birth = stage.now + delay;
  tone.set(one.color);
  const place = swarm.claim(birth + hold + melts);
  swarm.put(place, 0, at.x, at.y, at.z, birth);
  swarm.put(place, 1, one.tall, one.wide, one.tilt ?? 0, one.lean ?? 0);
  swarm.put(place, 2, hold, melts, Math.random(), one.glow ?? 0.5);
  swarm.put(place, 3, tone.r, tone.g, tone.b, one.grows ?? 0.1);
};
