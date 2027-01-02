import * as T from "three";
import { glow } from "./glow.ts";
import { RANDOM } from "./noise.ts";
import { shareSwarm, strip } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3,a4; // middle birth | turn | radius arc width life | color solid | sweep seed push cup
varying vec2 vAt;
varying float vOld,vHead,vLong,vSeed,vNear;
varying vec4 vColor;
vec3 spun(vec3 p,vec4 q){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
void main(){
  float t=now-a0.w;
  float head=1.-raise(1.-clamp(t/a4.x,0.,1.),1.6);
  float u=position.x,v=position.y*.5+.5;
  float turn=(u-.5)*2.*a2.y;
  // Fat a little past its middle, a point at each end.
  float fat=raise(sin(3.14159*raise(u,1.25)),.85);
  float r=a2.x-a2.z*fat*(1.-v)+.02*a2.x*sin(turn);
  // Cupped like a blade's path through the air, so it is never seen edge on.
  vec3 at=vec3(cos(turn)*r,(v-.6)*a2.z*fat*a4.w,sin(turn)*r);
  at.x+=a4.z*t;
  vec4 view=viewMatrix*vec4(a0.xyz+spun(at,a1),1.);
  vAt=vec2(u,v);
  vOld=clamp((t-a4.x*.6)/(a2.w-a4.x*.6),0.,1.);
  vHead=head;
  vLong=a2.x*a2.y*2.;
  vSeed=a4.y;
  vColor=a3;
  vNear=ramp(.4,1.4,-view.z);
  gl_Position=t<0.||t>=a2.w?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const FRAGMENT = `
${RANDOM}
uniform sampler2D noise;
varying vec2 vAt;
varying float vOld,vHead,vLong,vSeed,vNear;
varying vec4 vColor;
// Many strokes side by side, each with its own start, end, width and heat.
vec3 strands(float rows,float salt){
  float along=vAt.x*vLong;
  float bend=(texture2D(noise,vec2(along*.05+salt+vSeed,.31)).r-.5)*.07*(1.-vAt.y);
  float y=(vAt.y+bend)*rows,row=floor(y),in_=fract(y)-.5;
  float fine_=1.-ramp(.25,.7,fwidth((vAt.y+bend)*rows));
  float a=rnd(row+salt*17.+vSeed),b=rnd(row*1.7+salt*5.+9.),c=rnd(row*2.3+salt+4.);
  float from_=.02+(1.-vAt.y)*.3*a+.08*b+vOld*(.4+.7*c)*(1.15-.35*vAt.y);
  float to=vHead*(1.02-(1.-vAt.y)*.16*b);
  float run=ramp(from_,from_+.14+.2*a,vAt.x)*(1.-ramp(to-.05,to,vAt.x));
  float thick=max((.2+.36*c)*run*(1.-vOld*.6),.002);
  float grain=texture2D(noise,vec2(along*.2-vOld*.12+a,row*.37+salt)).b;
  float body=mix(run*.45*(1.-vOld),(1.-ramp(thick*.3,thick,abs(in_)))*step(.01,run),fine_);
  return vec3(body,body*(.35+.9*b)*(.45+grain),run);
}
void main(){
  if(vAt.x>vHead+.01)discard;
  float v=clamp(vAt.y,0.,1.);
  vec3 wide=strands(5.,.13),fine=strands(13.,.71),hair=strands(31.,.37);
  float torn=texture2D(noise,vec2(vAt.x*vLong*.3+vSeed,.83)).r;
  float left_=(1.-vOld)*(1.-vOld);
  float edge=exp(-(1.-v)*22.)*left_*ramp(vOld*1.1-.1,vOld*1.1+.12,vAt.x+(torn-.5)*.4);
  float lead=exp(-abs(vHead-vAt.x)*16.)*(1.-ramp(.9,1.,vHead));
  float mass=clamp(wide.x*.8+fine.x*.5+hair.x*.16,0.,1.)*ramp(0.,.3,v);
  float heat=(wide.y*.62+fine.y*.42+hair.y*.12)*(.35+.85*v*v)*(1.-vOld*.6);
  vec3 tone=vColor.rgb,shade=tone*vec3(.3,.32,.38),hot=mix(tone,vec3(1.,.98,.94),.8);
  vec3 light=shade*(.5+1.2*heat)*mass;
  light+=tone*(.9*ramp(.12,.75,heat)+.35*edge)*mass;
  light+=hot*(edge*1.15+lead*mass*.5*v+.45*ramp(.75,1.1,heat));
  float veil=ramp(0.,.9,v)*.18*left_*wide.z;
  light+=tone*veil*.3;
  float alpha=clamp(mass*.8+edge+veil*.5,0.,.93);
  float all=vColor.a*vNear;
  if((alpha+light.b)*all<.006)discard;
  gl_FragColor=vec4(light*all,alpha*all);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "slashes", ({ uniforms }) => ({
    capacity: 24,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 6,
    form: strip(56, 6),
    slots: ["a0", "a1", "a2", "a3", "a4"],
  }));

export interface SlashOptions {
  /** The shoulder it turns around. */
  at: T.Vector3;
  /** Where its middle points, as a unit vector. */
  way: T.Vector3;
  /** Metres to its edge. */
  radius: number;
  /** Radians to each side of `way`. Default 1.1. */
  arc?: number;
  /** Radians its plane is rolled around `way`: 0 cuts level, PI / 2 downwards. Default 0.25. */
  roll?: number;
  /** Metres from the edge to the back at its widest. Default 0.4 of `radius`. */
  width?: number;
  color: T.ColorRepresentation;
  /** Seconds the edge takes from end to end. Default 0.11. */
  sweep?: number;
  /** Seconds until the last of it is torn away. Default 0.42. */
  life?: number;
  solid?: number;
  /** How far its edge stands above its back, as a share of `width`. Default 0.75. */
  cup?: number;
  /** Metres per second the whole cut flies on along `way`. Default 0. */
  push?: number;
  /** Cuts from the other side. */
  flip?: boolean;
  delay?: number;
}

const basis = new T.Matrix4();
const turn = new T.Quaternion();
const up = new T.Vector3();
const side = new T.Vector3();
const tone = new T.Color();

/** A crescent cut through the air: a hot outer edge, strands behind it, a tail that tears away. */
export const slash = (stage: Stage, options: SlashOptions) => {
  const { arc = 1.1, at, life = 0.42, radius, roll = 0.25, way } = options;
  const swarm = system(stage);
  const birth = stage.now + (options.delay ?? 0);
  up.set(0, 1, 0);

  if (Math.abs(way.y) > 0.95) {
    up.set(1, 0, 0);
  }

  side.crossVectors(way, up).normalize();
  up.crossVectors(side, way).normalize();
  up.applyAxisAngle(way, roll + (options.flip === true ? Math.PI : 0));
  side.crossVectors(way, up);
  turn.setFromRotationMatrix(basis.makeBasis(way, up, side));
  tone.set(options.color);
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, at.x, at.y, at.z, birth);
  swarm.put(one, 1, turn.x, turn.y, turn.z, turn.w);
  swarm.put(one, 2, radius, arc, options.width ?? radius * 0.4, life);
  swarm.put(one, 3, tone.r, tone.g, tone.b, options.solid ?? 1);
  swarm.put(
    one,
    4,
    options.sweep ?? 0.11,
    Math.random() * 9,
    options.push ?? 0,
    options.cup ?? 0.75,
  );
};
