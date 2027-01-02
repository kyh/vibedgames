import * as T from "three";
import { scatter } from "./aim.ts";
import { glow } from "./glow.ts";
import type { Range } from "./noise.ts";
import { pick } from "./noise.ts";
import { shareSwarm, strip } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3,a4; // from birth | over life | to width | color solid | - share seed -
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vForm;
vec3 curve(float u){return mix(mix(a0.xyz,a1.xyz,u),mix(a1.xyz,a2.xyz,u),u);}
void main(){
  float t=now-a0.w,life=t/a1.w;
  // The stroke is drawn from end to end, and then its tail catches up.
  float head=1.-raise(1.-clamp(life*1.7,0.,1.),2.);
  float tail=max(0.,head-a4.y)*(1.-life)+head*life*life;
  float u=mix(tail,head,position.x);
  vec3 at=curve(u),way=curve(min(u+.02,1.02))-curve(u-.02);
  vec4 view=viewMatrix*vec4(at,1.);
  vec3 side=normalize(cross((viewMatrix*vec4(way,0.)).xyz,view.xyz)+vec3(1e-6));
  // Pressed down in the middle and lifted off at both ends, as a brush is.
  float press=raise(sin(3.14159*clamp(position.x*.96+.02,0.,1.)),.7)*mix(1.25,.8,position.x);
  float width=max(a2.w*press*(1.-life*.35),-view.z*.0009);
  view.xyz+=side*position.y*width;
  vAt=vec2(position.x,position.y);
  vForm=vec3(life,a4.z,length(a2.xyz-a0.xyz)/max(a2.w,.01));
  vColor=vec4(a3.rgb,a3.w*ramp(.5,1.6,-view.z));
  gl_Position=life<0.||life>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vForm;
void main(){
  float life=vForm.x,seed=vForm.y;
  float across=abs(vAt.y);
  // Hairs of a dry brush, which part more and more towards the tail and with age.
  float hair=texture2D(noise,vec2(vAt.x*vForm.z*.012+seed,vAt.y*.17+seed*3.)).b;
  float body=texture2D(noise,vec2(vAt.x*vForm.z*.02-seed,vAt.y*.06+seed)).r;
  float dry=mix(.25,.85,(1.-vAt.x)*.55+life*.6);
  float ink=ramp(dry-.3,dry+.18,hair*.62+body*.5+(1.-across)*.22);
  ink*=1.-ramp(.55,1.,across);
  ink*=ramp(0.,.16,vAt.x)*(1.-ramp(.9,1.,vAt.x))*(1.-ramp(.45,1.,life));
  float alpha=ink*vColor.a;
  if(alpha<.004)discard;
  gl_FragColor=vec4(vColor.rgb*alpha,alpha);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "streaks", ({ low, uniforms }) => ({
    capacity: low ? 90 : 240,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 5,
    form: strip(16),
    slots: ["a0", "a1", "a2", "a3", "a4"],
  }));

export interface StreakOptions {
  from: T.Vector3;
  to: T.Vector3;
  /** A point the stroke bends towards. Left out: straight. */
  over?: T.Vector3;
  color?: T.ColorRepresentation | undefined;
  /** Above 1 it glows. Default 1. */
  heat?: number | undefined;
  /** Half its width in metres. Default 0.03. */
  width?: number;
  /** Seconds from the first touch until it is gone. Default 0.3. */
  life?: number;
  /** How solid, 0 to 1. Default 0.7. */
  solid?: number;
  /** Share of the way one stroke covers as it moves. Default 0.6. */
  share?: number;
  delay?: number;
}

const tone = new T.Color();

/** One dry brush stroke of air along a path. */
export const streak = (stage: Stage, options: StreakOptions) => {
  const { from, heat = 1, life = 0.3, to } = options;
  const swarm = system(stage);
  const birth = stage.now + (options.delay ?? 0);
  tone.set(options.color ?? "#f3e6cf").multiplyScalar(heat);
  const at = swarm.claim(birth + life);
  const bend = options.over;
  swarm.put(at, 0, from.x, from.y, from.z, birth);
  swarm.put(
    at,
    1,
    bend?.x ?? (from.x + to.x) / 2,
    bend?.y ?? (from.y + to.y) / 2,
    bend?.z ?? (from.z + to.z) / 2,
    life,
  );
  swarm.put(at, 2, to.x, to.y, to.z, options.width ?? 0.03);
  swarm.put(at, 3, tone.r, tone.g, tone.b, options.solid ?? 0.7);
  swarm.put(at, 4, 0, options.share ?? 0.6, Math.random(), 0);
};

export interface RushOptions {
  /** The middle of the bundle where it begins. */
  at: T.Vector3;
  /** Where the air runs, as a unit vector. */
  way: T.Vector3;
  count: number;
  /** Metres one stroke runs. */
  length: Range;
  /** Metres around `at` they start in. */
  radius: number;
  /** How far they open out over their run, in metres. Default 0. */
  flare?: number;
  color?: T.ColorRepresentation;
  heat?: number;
  width?: Range;
  life?: Range;
  solid?: number;
  /** Seconds over which they come. Default 0.06. */
  over?: number;
  delay?: number;
}

const from = new T.Vector3();
const to = new T.Vector3();
const bend = new T.Vector3();

/** A bundle of strokes that run the same way: a dash, a blow, a gust. */
export const rush = (stage: Stage, options: RushOptions) => {
  const { at, count, delay = 0, flare = 0, over = 0.06, radius, way } = options;
  const many = Math.ceil(count * (stage.low ? 0.6 : 1));

  for (let i = 0; i < many; i += 1) {
    const off = scatter().multiplyScalar(radius);
    off.addScaledVector(way, -off.dot(way) * 0.6);
    from.copy(at).add(off);
    to.copy(from)
      .addScaledVector(way, pick(options.length))
      .addScaledVector(off, flare / Math.max(radius, 0.01));
    from.y = Math.max(from.y, 0.05);
    to.y = Math.max(to.y, 0.05);
    bend.lerpVectors(from, to, 0.5).addScaledVector(off, 0.35);

    streak(stage, {
      delay: delay + Math.random() * over,
      from,
      life: pick(options.life ?? [0.18, 0.34]),
      over: bend,
      solid: (options.solid ?? 0.6) * (0.5 + Math.random() * 0.5),
      to,
      width: pick(options.width ?? [0.012, 0.045]),
      color: options.color,
      heat: options.heat,
    });
  }
};

export interface SwirlOptions {
  at: T.Vector3;
  radius: number;
  count: number;
  /** Metres up and down `at` they are spread over. Default 1. */
  tall?: number;
  /** Metres each climbs as it goes round. Default 0.3. */
  climb?: number;
  color?: T.ColorRepresentation;
  heat?: number;
  width?: Range;
  life?: Range;
  solid?: number;
  over?: number;
  /** -1 turns the other way. Default 1. */
  turn?: number;
}

/** Strokes that curl around a point. */
export const swirl = (stage: Stage, options: SwirlOptions) => {
  const { at, climb = 0.3, count, over = 0.1, radius, tall = 1, turn = 1 } = options;
  const many = Math.ceil(count * (stage.low ? 0.6 : 1));

  for (let i = 0; i < many; i += 1) {
    const start = Math.random() * 6.28;
    const sweep = turn * (1.1 + Math.random() * 0.8);
    const r = radius * (0.75 + Math.random() * 0.5);
    const y = at.y + (Math.random() - 0.5) * tall;
    from.set(at.x + Math.cos(start) * r, y, at.z + Math.sin(start) * r);
    to.set(at.x + Math.cos(start + sweep) * r, y + climb, at.z + Math.sin(start + sweep) * r);
    const reach = r / Math.cos(Math.min(1.35, Math.abs(sweep) / 2));
    const half = start + sweep / 2;
    bend.set(at.x + Math.cos(half) * reach, y + climb / 2, at.z + Math.sin(half) * reach);

    streak(stage, {
      delay: Math.random() * over,
      from,
      life: pick(options.life ?? [0.25, 0.45]),
      over: bend,
      share: 0.8,
      solid: options.solid ?? 0.55,
      to,
      width: pick(options.width ?? [0.015, 0.05]),
      color: options.color,
      heat: options.heat,
    });
  }
};
