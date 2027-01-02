import * as T from "three";
import { solid } from "../fx/solid.ts";
import type { Body, Stage } from "../fx/types.ts";
import { STEEL } from "./cael-steel.ts";

const COUNT = 12;
const AROUND = 1.3;

const FALLS = 0.45;

const VERTEX = `
uniform vec3 middle;
uniform vec4 state; // seconds, grown, blow, turn of the blow
attribute vec4 shard; // turn, height, size, seed
varying vec3 vBit;
varying float vBlow,vEdge;
vec3 spun(vec3 p,vec3 axis,float by){return p*cos(by)+cross(axis,p)*sin(by)+axis*dot(axis,p)*(1.-cos(by));}
vec3 place(){
  float seed=shard.w,ring=step(1.,shard.z);
  float apart=max(state.y-1.,0.),grown=clamp(min(state.y,1.)*1.7-.7*seed,0.,1.);
  grown=grown*(1.+.35*sin(grown*3.14159));
  float turn=shard.x+state.x*mix(-2.1,3.3,ring);
  float off=atan(sin(turn-state.w),cos(turn-state.w));
  // A blow drives the near shards out and turns them flat against it.
  vBlow=state.z*exp(-off*off*2.2);
  vec3 at=position*shard.z;
  // No two are alike: each is skewed, drawn out and bitten in its own way.
  at.x*=.62+.7*fract(seed*7.3);
  at.y*=.85+.5*fract(seed*3.7);
  at.x+=at.y*(fract(seed*5.1)-.5)*.62;
  vBit=position*shard.z+seed*5.;
  vEdge=uv.x;
  at=spun(at,vec3(0.,1.,0.),(1.-vBlow)*(.5*sin(state.x*3.+seed*20.)+.35));
  at=spun(at,vec3(0.,0.,1.),(1.-vBlow)*(.28*sin(seed*31.)+.1*sin(state.x*4.+seed*9.)));
  // At the end they are flung out, and fall as they shrink.
  at=spun(at,normalize(vec3(seed-.5,.3,fract(seed*9.)-.5)),apart*(4.+5.*seed));
  at*=grown*(1.-apart*apart);
  float r=mix(.35,ROUND,min(grown,1.))+.16*sin(seed*17.)+.3*vBlow+apart*(1.1+1.3*seed);
  float c=cos(turn),s=sin(turn);
  vec3 out_=vec3(c,0.,s),side=vec3(-s,0.,c);
  float high=shard.y+.06*sin(state.x*2.6+seed*12.)+apart*(.7*seed-1.1*apart);
  return middle+out_*(r+at.z)+side*at.x+vec3(0.,at.y+high,0.);
}
`;

const HEAD = `
uniform vec3 color;
varying vec3 vBit;
varying float vBlow,vEdge;
${STEEL}`;

const PAINT = `
vec3 eye=normalize(vViewPosition),shine;
float grain=texture2D(noise,vBit.xy*.55).r,line=texture2D(noise,vec2(vBit.x*.4+vBit.y*.5,vBit.y*.06)).a-.5;
diffuseColor.rgb=steel(color*(.5+.6*grain),normal,eye,line*.5,shine);
roughnessFactor=.2;
float chip=texture2D(noise,vBit.xy*1.3).a;
shine+=vec3(.85,.97,1.)*ramp(.84,.98,vEdge+(chip-.5)*.2)*(.16+.6*vBlow);
// A bar of light slides over the face as the shard turns.
vec3 to=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
float slide=fract(vBit.y*.55+vBit.x*.9+to.x*.8+to.z*.5);
shine+=(sunlight*.5+sky*.5)*ramp(.42,.46,slide)*ramp(.66,.6,slide)*.55+sky*ramp(.72,.74,slide)*ramp(.8,.78,slide)*.4;
float split=abs(texture2D(noise,vBit.xy*.34+.2).b-.5);
shine=mix(shine,vec3(.01,.02,.028),(1.-ramp(.0,.05,split))*.7);
totalEmissiveRadiance+=shine+color*vBlow*.8;
`;

const OUTLINE = [
  [0.04, -0.72],
  [0.13, -0.34],
  [0.2, -0.2],
  [0.17, 0.28],
  [0.08, 0.34],
  [0.11, 0.7],
  [-0.03, 0.44],
  [-0.14, 0.5],
  [-0.19, 0.02],
  [-0.1, -0.24],
] as const;

const shardForm = () => {
  const points: number[] = [];
  const edges: number[] = [];

  for (const flat of [-1, 1]) {
    for (const [i, [x, y]] of OUTLINE.entries()) {
      const [u, v] = OUTLINE[(i + 1) % OUTLINE.length] ?? OUTLINE[0];
      points.push(-0.05, 0.05, flat * 0.07, x, y, 0, u, v, 0);
      edges.push(0, 0, 1, 0, 1, 0);
    }
  }

  const form = new T.InstancedBufferGeometry();
  form.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  form.setAttribute("uv", new T.Float32BufferAttribute(edges, 2));
  const seats: number[] = [];

  for (let i = 0; i < COUNT; i += 1) {
    const large = i < 7;
    const turn = large ? (i / 7) * 6.283 : ((i - 7) / 5) * 6.283 + 0.4;
    const high = large ? 1.08 + 0.16 * Math.sin(i * 2.4) : 0.55 + 1.35 * ((i * 0.618) % 1);
    const size = large ? 1.05 + 0.28 * ((i * 0.43) % 1) : 0.42 + 0.3 * ((i * 0.37) % 1);
    seats.push(turn, high, size, (i * 0.618) % 1);
  }

  form.setAttribute("shard", new T.InstancedBufferAttribute(new Float32Array(seats), 4));
  form.instanceCount = COUNT;

  return form;
};

export interface Guard {
  body: Body;
  seconds: number;
  color: T.ColorRepresentation;
  /** It comes apart: called once, as it ends. */
  over: (body: Body) => void;
}

const make = (stage: Stage) => {
  const { noise, now, sky, sun, sunlight } = stage.uniforms;

  const own = {
    color: { value: new T.Color() },
    middle: { value: new T.Vector3() },
    state: { value: new T.Vector4() },
  };

  const { depth, material } = solid({
    head: HEAD,
    paint: PAINT,
    roughness: 0.2,
    uniforms: { noise, now, sky, sun, sunlight, ...own },
    vertex: VERTEX.replace("ROUND", AROUND.toFixed(2)),
  });

  const object = new T.Mesh(shardForm(), material);
  object.customDepthMaterial = depth;
  object.castShadow = true;
  object.frustumCulled = false;
  let guard: Guard | undefined;
  let left = 0;
  let apart = 0;
  let whole = false;

  return {
    object,
    body: () => (whole ? guard?.body : undefined),
    blow: (turn: number) => {
      own.state.value.z = 1;
      own.state.value.w = turn;
      left = Math.max(left, 0.22);
    },
    start: (options: Guard) => {
      guard = options;
      left = options.seconds;
      apart = 0;
      whole = true;
      own.color.value.set(options.color);
      own.state.value.set(Math.random() * 6, 0, 0, 0);
    },
    update: (dt: number) => {
      if (!guard) {
        return false;
      }

      left -= dt;
      const { value } = own.state;
      const { body } = guard;
      value.x += dt;
      value.y = Math.min(1, value.y + dt * 6);
      value.z = Math.max(0, value.z - dt * 4.5);
      body.foot(own.middle.value);

      if (left > 0 && body.alive) {
        return true;
      }

      if (whole) {
        whole = false;
        guard.over(body);
      }

      apart += dt / FALLS;
      value.y = 1 + apart;

      if (apart < 1) {
        return true;
      }

      guard = undefined;

      return false;
    },
  };
};

const raised = new Map<number, ReturnType<typeof make>>();

/** Shards of a broken blade that turn about the fighter for `seconds`. */
export const guard = (stage: Stage, options: Guard) => {
  const one = stage.take("cael-guard", make);
  one.start(options);
  raised.set(options.body.index, one);
};

/** A bolt is thrown back: the shards on that side meet it. False when no guard is up. */
export const parry = (body: Body, way: T.Vector3) => {
  const one = raised.get(body.index);

  if (one?.body() !== body) {
    return false;
  }

  one.blow(Math.atan2(way.z, way.x));

  return true;
};
