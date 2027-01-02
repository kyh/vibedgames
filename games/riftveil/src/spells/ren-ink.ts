import * as T from "three";
import { scatter, throwAlong } from "../fx/aim.ts";
import type { Burst } from "../fx/aim.ts";
import { rush } from "../fx/index.ts";
import { solid } from "../fx/solid.ts";
import { shareSwarm, strip } from "../fx/swarm.ts";
import type { Range } from "../fx/noise.ts";
import { pick } from "../fx/noise.ts";
import type { Stage } from "../fx/types.ts";

/** Ren paints with four things: wet ink, rice paper, jade, and the pale gold of thunder. */
export const ink = "#0d1a1c";
export const paper = "#f1ead6";
export const jade = "#3f9a78";
export const pale = "#a9dcc4";
export const thunder = "#fff0b8";

const LEAF = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // origin birth | velocity life | size seed turn - | color
varying vec3 vTone;
varying vec2 vLeaf;
vec3 turned(vec3 p,vec3 axis,float by){return p*cos(by)+cross(axis,p)*sin(by)+axis*dot(axis,p)*(1.-cos(by));}
vec3 place(){
  float t=max(now-a0.w,0.),seed=a2.y,life=t/a1.w;
  float air=(1.-exp(-1.7*t))/1.7;
  vec3 at=a0.xyz+a1.xyz*air;
  at.y-=.95*(t-air);
  // The gust that took it still turns it, less and less.
  float curl=a2.z*air,c=cos(curl),s=sin(curl);
  vec2 off=at.xz-a0.xz;
  at.xz=a0.xz+vec2(off.x*c-off.y*s,off.x*s+off.y*c);
  float high=max(at.y-.03,0.),loose=ramp(0.,.35,high);
  at.xz+=vec2(sin(t*3.1+seed*20.),cos(t*2.7+seed*31.))*.16*min(t,1.);
  at.y=.03+high;
  float along=position.x-.5,half_=sin(3.14159*raise(position.x,.75))*.27;
  vec3 leaf=vec3(along,along*along*.5+position.y*position.y*.08,position.y*half_)*a2.x*(1.-ramp(.82,1.,life));
  vec3 axis=normalize(vec3(rnd(seed,1.)-.5,rnd(seed,2.)*.3+.1,rnd(seed,4.)-.5));
  leaf=turned(leaf,axis,(t*(5.+6.*rnd(seed,5.))+seed*6.)*loose);
  leaf=turned(leaf,vec3(0.,1.,0.),seed*40.);
  vTone=a3.rgb;
  vLeaf=position.xy;
  return now<a0.w||life>=1.?vec3(a0.x,-9.,a0.z):at+leaf;
}
`;

const LEAF_PAINT = `
float rib=1.-ramp(.02,.14,abs(vLeaf.y));
float veins=.5+.5*sin(vLeaf.x*52.-abs(vLeaf.y)*9.);
diffuseColor.rgb=vTone*(.72+.2*veins+.35*rib);
totalEmissiveRadiance+=vTone*.12;
roughnessFactor=.7;
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "ren-leaves", ({ low, uniforms }) => ({
    ...solid({
      head: "varying vec3 vTone;varying vec2 vLeaf;",
      paint: LEAF_PAINT,
      roughness: 0.7,
      uniforms: { now: uniforms.now },
      vertex: LEAF,
    }),
    capacity: low ? 70 : 220,
    form: strip(5, 2),
    slots: ["a0", "a1", "a2", "a3"],
  }));

const tones = ["#5f8f52", "#7c9a4c", "#b9953b", "#d2a845", "#3f7f63"].map(
  (hex) => new T.Color(hex),
);

const white = new T.Color(1, 1, 1);
const sheet = new T.Color(paper);
const way = new T.Vector3();
const from = new T.Vector3();

export const leafTone = (index: number) => tones[index % tones.length] ?? white;

export interface LeafOptions extends Burst {
  size?: Range;
  /** Share of them that are scraps of paper. Default 0. */
  scraps?: number;
  /** Radians the gust still turns them around `at`. Default 0. */
  turn?: number;
}

/** Bamboo and ginkgo leaves that the wind throws, lets go of, and lays on the floor. */
export const leaves = (stage: Stage, options: LeafOptions) => {
  const { at, count, delay = 0, over = 0, radius = 0, scraps = 0, spread = 1, turn = 0 } = options;
  const swarm = system(stage);
  const many = Math.ceil(count * (stage.low ? 0.5 : 1));

  for (let i = 0; i < many; i += 1) {
    const birth = stage.now + delay + (over * i) / many;
    const lasts = pick(options.life);
    const scrap = Math.random() < scraps;
    const tone = scrap ? sheet : leafTone(Math.floor(Math.random() * tones.length));
    from.copy(scatter()).multiplyScalar(radius).add(at);
    throwAlong(way, options.way, spread).multiplyScalar(pick(options.speed));
    const one = swarm.claim(birth + lasts);
    swarm.put(one, 0, from.x, Math.max(from.y, 0.05), from.z, birth);
    swarm.put(one, 1, way.x, way.y, way.z, lasts);
    swarm.put(one, 2, pick(options.size ?? [0.12, 0.24]), Math.random(), turn, 0);
    swarm.put(one, 3, tone.r, tone.g, tone.b, 0);
  }
};

interface BrushOptions {
  at: T.Vector3;
  way: T.Vector3;
  count: number;
  length: Range;
  radius: number;
  flare?: number;
  width?: readonly [number, number];
  life?: Range;
  over?: number;
  delay?: number;
}

/** Air as he paints it: one wet ink stroke to every two dry pale ones. */
export const brush = (stage: Stage, options: BrushOptions) => {
  const { count, width = [0.03, 0.1] } = options;
  const wide: Range = [width[0], width[1]];
  const thin: Range = [width[0] * 0.5, width[1] * 0.42];
  rush(stage, { ...options, color: ink, count: count / 3, solid: 0.95, width: wide });
  rush(stage, { ...options, color: paper, count: count / 2, heat: 1.1, solid: 0.75, width: thin });
  rush(stage, { ...options, color: pale, count: count / 6, heat: 1.1, solid: 0.8, width: thin });
};
