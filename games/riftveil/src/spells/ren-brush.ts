import * as T from "three";
import { glow } from "../fx/glow.ts";
import { shareSwarm, strip } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3,a4,a5; // middle birth | start radius | aside life | color solid | sweep width climb grow | seed flat draw -
varying vec2 vAt;
varying vec4 vColor,vForm;
varying float vHead;
void main(){
  float t=now-a0.w,life=t/a2.w,u=position.x;
  float r=a1.w*(1.+a4.w*(1.-exp(-life*5.)));
  float angle=a4.x*(u*1.06-.03),c=cos(angle),s=sin(angle);
  vec3 out_=a1.xyz*c+a2.xyz*s,rise=cross(a2.xyz,a1.xyz);
  // Set down hard, pulled round, and lifted off as the brush runs dry.
  float press=ramp(0.,.05,u)*(1.12-.78*raise(u,1.6))*(.9+.12*sin(u*13.+a5.x*40.));
  float width=a4.y*press;
  vec3 at=a0.xyz+out_*r+rise*a4.z*u;
  vec4 view;
  if(a5.y>.5){
    view=viewMatrix*vec4(at+out_*position.y*width,1.);
  }else{
    view=viewMatrix*vec4(at,1.);
    vec3 way=(viewMatrix*vec4((a2.xyz*c-a1.xyz*s)*sign(a4.x),0.)).xyz;
    vec3 side=normalize(cross(way,view.xyz)+vec3(1e-6));
    view.xyz+=side*position.y*max(width,-view.z*.0012);
  }
  vHead=1.-raise(1.-clamp(t/a5.z,0.,1.),1.7);
  vAt=position.xy;
  vColor=vec4(a3.rgb,a3.w*ramp(.5,1.8,-view.z));
  vForm=vec4(life,a5.x,abs(a4.x)*r,a4.y);
  gl_Position=life<0.||life>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
  // Paint on the floor wins over the floor, however far away it lies.
  gl_Position.z-=a5.y*.0003*gl_Position.w;
}`;

const FRAGMENT = `
uniform sampler2D noise;
varying vec2 vAt;
varying vec4 vColor,vForm;
varying float vHead;
void main(){
  if(vAt.x>vHead)discard;
  float life=vForm.x,seed=vForm.y,run=vAt.x*vForm.z;
  float across=abs(vAt.y);
  float hair=texture2D(noise,vec2(run*.05+seed,vAt.y*.2+seed*3.)).b;
  float fine=texture2D(noise,vec2(run*.09-seed,vAt.y*.55+seed)).b;
  float pool=texture2D(noise,vec2(run*.35+seed,vAt.y*.3)).r;
  // Wet where it is set down; towards its end only some hairs still carry ink.
  float dry=mix(-.25,.62,raise(vAt.x,1.3))+.75*life*life;
  float body=ramp(dry-.12,dry+.16,hair*.6+fine*.35+pool*.2+(1.-across)*.12);
  float edge=1.-ramp(.72,1.,across+(pool-.5)*.35);
  float tip=1.-ramp(vHead-.05,vHead,vAt.x)*step(vHead,.995);
  float alpha=body*edge*tip*vColor.a*(1.-ramp(.55,1.,life))*(.82+.3*pool);
  alpha=clamp(alpha,0.,.97);
  if(alpha<.004)discard;
  gl_FragColor=vec4(vColor.rgb*(.85+.35*pool)*alpha,alpha);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "ren-brush", ({ low, uniforms }) => ({
    capacity: low ? 60 : 160,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 3,
    form: strip(40),
    slots: ["a0", "a1", "a2", "a3", "a4", "a5"],
  }));

export interface EnsoOptions {
  at: T.Vector3;
  radius: number;
  /** Radians round the circle where the brush touches down: on the ground, from x towards z. */
  from: number;
  /** Radians it runs, negative for the other way. */
  sweep: number;
  /** Half its width in metres where it is set down. */
  width: number;
  color?: string;
  /** Seconds until the last of it has dried away. */
  life?: number;
  delay?: number;
  /** Seconds the hand takes from end to end. Default a third of `life`. */
  draw?: number;
  /** Metres it climbs from end to end. Default 0. */
  climb?: number;
  /** How much wider the circle gets as it ages, as a share of `radius`. Default 0. */
  grow?: number;
  solid?: number;
  /** What the circle faces. Default up, so that it lies on the ground. */
  axis?: T.Vector3;
  /** Painted on a surface instead of hanging in the air and turning to the eye. */
  flat?: boolean;
}

const start = new T.Vector3();
const aside = new T.Vector3();
const facing = new T.Vector3();
const tone = new T.Color();

/** One round stroke of a loaded brush, the way a monk draws a circle: wet where it lands, dry where it leaves. */
export const enso = (stage: Stage, options: EnsoOptions) => {
  const { at, axis, climb = 0, delay = 0, life = 0.6, solid = 0.95, width } = options;
  const swarm = system(stage);
  const birth = stage.now + delay;
  const draw = options.draw ?? life / 3;

  if (axis) {
    facing.copy(axis).normalize();
    start.set(facing.z, 0, -facing.x);

    if (start.lengthSq() < 1e-4) {
      start.set(1, 0, 0);
    }

    start.normalize();
    aside.crossVectors(facing, start).normalize();
  } else {
    start.set(1, 0, 0);
    aside.set(0, 0, 1);
  }

  facing.copy(start);
  start.multiplyScalar(Math.cos(options.from)).addScaledVector(aside, Math.sin(options.from));
  aside.multiplyScalar(Math.cos(options.from)).addScaledVector(facing, -Math.sin(options.from));
  tone.set(options.color ?? "#0b4a45");
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, at.x, at.y, at.z, birth);
  swarm.put(one, 1, start.x, start.y, start.z, options.radius);
  swarm.put(one, 2, aside.x, aside.y, aside.z, life);
  swarm.put(one, 3, tone.r, tone.g, tone.b, solid);
  swarm.put(one, 4, options.sweep, width, climb, options.grow ?? 0);
  swarm.put(one, 5, Math.random(), options.flat === true ? 1 : 0, draw, 0);
};
