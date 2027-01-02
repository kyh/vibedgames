import * as T from "three";
import type { Burst } from "./aim.ts";
import { scatter, throwAlong } from "./aim.ts";
import { CLEAR } from "./clear.ts";
import { glow } from "./glow.ts";
import type { Range } from "./noise.ts";
import { pick } from "./noise.ts";
import { card, shareSwarm } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now;
uniform vec3 sun;
${CLEAR}
attribute vec4 a0,a1,a2,a3,a4; // origin birth | velocity life | color size | inner density | rise drag grow seed
varying vec2 vAt;
varying vec4 vColor,vInner;
varying float vLife,vSeed,vClear,vThrough;
void main(){
  float t=now-a0.w,life=t/a1.w;
  bool dead=life<=0.||life>=1.;
  float drag=max(a4.y,.01);
  float air=exp(-drag*max(t,0.));
  vec3 at=a0.xyz+a1.xyz*(1.-air)/drag+vec3(0.,a4.x*max(t,0.),0.);
  float size=a2.w*(.3+.7*(1.-exp(-life*5.)))*(1.+a4.z*life);
  at.y=max(at.y,size*.25);
  vec4 view=viewMatrix*vec4(at,1.);
  // Drawn out along the way it was thrown, until the air has stopped it.
  vec2 thrown=(viewMatrix*vec4(a1.xyz,0.)).xy;
  float fast=length(thrown)*air;
  vec2 along=fast>1e-4?normalize(thrown):vec2(1.,0.);
  vec2 flat_=position.xy*size;
  view.xy+=flat_+along*dot(flat_,along)*min(fast*.14,.8);
  float away=-view.z;
  view.z+=min(size*.45,away*.4);
  vClear=(inverse(viewMatrix)*view).y/max(size*.55,.01);
  vThrough=raise(max(dot(normalize(at-cameraPosition),sun),0.),2.);
  vAt=position.xy;
  vLife=life;
  vSeed=a4.w;
  // What would fill the picture, or hide the fighter it follows, thins out.
  float seen=ramp(.7,2.2,away)*(1.-.8*ramp(.2,.55,size/away))*mix(.2,1.,clearOf(at,size*.5));
  vColor=vec4(a2.rgb,a3.w*seen);
  vInner=vec4(a3.rgb,1.);
  gl_Position=dead?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform vec3 sunlight,sky,sun;
varying vec2 vAt;
varying vec4 vColor,vInner;
varying float vLife,vSeed,vClear,vThrough;
float cloud(vec2 p){
  vec2 q=p*.2+vec2(vSeed*7.3,vSeed*3.1);
  return texture2D(noise,q+vLife*.03).g*.62+texture2D(noise,q*2.7+vec2(.3,-vLife*.09)).g*.38;
}
void main(){
  float r=length(vAt);
  if(r>1.)discard;
  float n=cloud(vAt);
  float shape=(1.-r)*1.15+(n-.62)*(1.05+1.9*vLife)-vLife*vLife*.6; // it tears open as it dies
  float amount=ramp(0.,.5,shape)*(1.-ramp(.82,1.,r));
  vec2 slope=vec2(cloud(vAt+vec2(.09,0.))-n,cloud(vAt+vec2(0.,.09))-n)*5.;
  vec3 facing=normalize(vec3(vAt*.9-slope,sqrt(max(1.-r*r,0.))+.25));
  vec3 lamp=normalize((viewMatrix*vec4(sun,0.)).xyz);
  float lit=clamp(dot(facing,lamp)*.6+.4,0.,1.);
  vec3 light=vColor.rgb*(sunlight*lit*1.25+sky*(.5+.4*facing.y))*(.5+.75*n);
  light+=vColor.rgb*sunlight*vThrough*(1.25-.6*amount)*.9; // the sun shines through it
  light+=vInner.rgb*exp(-vLife*6.)*amount*(1.2-n);
  float alpha=amount*ramp(-.35,.75,vClear+n*.5-.25)*vColor.a*ramp(0.,.06,vLife)*(1.-ramp(.5,1.,vLife));
  if(alpha<.004)discard;
  gl_FragColor=vec4(light*alpha,alpha);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "dust", ({ low, uniforms }) => ({
    capacity: low ? 110 : 340,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 4,
    form: card(),
    slots: ["a0", "a1", "a2", "a3", "a4"],
  }));

export interface DustOptions extends Burst {
  /** Left out: the floor's own stone. Dark for smoke, pale blue for frost. */
  color?: T.ColorRepresentation;
  /** Radius in metres when grown. */
  size: Range;
  /** How solid, 0 to 1. Default 0.5. */
  density?: number;
  /** Light from inside, gone in a fifth of its life: fire, magic. */
  inner?: T.ColorRepresentation;
  /** How bright that is. Default 1. */
  heat?: number;
  /** Metres per second it drifts up. Default 0.2. */
  rise?: number;
  /** How quickly the air stops it. Default 3.5. */
  drag?: number;
  /** How much it swells over its life. Default 0.5. */
  grow?: number;
}

const from = new T.Vector3();
const way = new T.Vector3();
const tone = new T.Color();
const inner = new T.Color();

const send = (stage: Stage, options: DustOptions, birth: number) => {
  const swarm = system(stage);
  const lasts = pick(options.life);
  const one = swarm.claim(birth + lasts);
  const shade = 0.85 + Math.random() * 0.3;
  swarm.put(one, 0, from.x, from.y, from.z, birth);
  swarm.put(one, 1, way.x, way.y, way.z, lasts);
  swarm.put(one, 2, tone.r * shade, tone.g * shade, tone.b * shade, pick(options.size));
  swarm.put(one, 3, inner.r, inner.g, inner.b, options.density ?? 0.5);
  const drag = options.drag ?? 3.5;
  swarm.put(one, 4, options.rise ?? 0.2, drag, options.grow ?? 0.5, Math.random());
};

const dip = (stage: Stage, { color, heat = 1, inner: light }: DustOptions) => {
  if (color === undefined) {
    tone.copy(stage.floor.raw);
  } else {
    tone.set(color);
  }

  inner.set(light ?? 0).multiplyScalar(heat);
};

/** Lit dust or smoke thrown along a direction, which hangs, tears and is gone. */
export const dust = (stage: Stage, options: DustOptions) => {
  const { at, count, delay = 0, over = 0, radius = 0, spread = 1 } = options;
  const many = Math.ceil(count * (stage.low ? 0.5 : 1));
  dip(stage, options);

  for (let i = 0; i < many; i += 1) {
    from.copy(scatter()).multiplyScalar(radius).add(at);
    throwAlong(way, options.way, spread).multiplyScalar(pick(options.speed));
    send(stage, options, stage.now + delay + (over * i) / many);
  }
};

/** Dust that runs out over the floor in a ring from `at`, starting `radius` metres away. */
export const dustRing = (stage: Stage, options: DustOptions) => {
  const { at, count, delay = 0, over = 0, radius = 0.3 } = options;
  const many = Math.ceil(count * (stage.low ? 0.5 : 1));
  const turn = Math.random() * 6;
  dip(stage, options);

  for (let i = 0; i < many; i += 1) {
    const angle = turn + ((i + Math.random() * 0.9) / many) * Math.PI * 2;
    way.set(Math.cos(angle), 0, Math.sin(angle));
    from.copy(at).addScaledVector(way, radius * (0.8 + Math.random() * 0.4));
    way.multiplyScalar(pick(options.speed)).setY(Math.random() * 0.5);
    send(stage, options, stage.now + delay + (over * i) / many);
  }
};
