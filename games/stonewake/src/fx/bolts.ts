import * as T from "three";
import { glow } from "./glow.ts";
import { RANDOM } from "./noise.ts";
import { shareSwarm, strip } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
${RANDOM}
uniform float now,calm;
attribute vec4 a0,a1,a2,a3; // from birth | to life | color width | seed stray branch run
varying vec2 vAt;
varying vec3 vColor;
varying float vHeat,vRun,vThin;
float jag(float x,float seed){
  float i=floor(x),f=x-i;
  return mix(rnd(i,seed),rnd(i+1.,seed),f)-.5;
}
vec3 path(float u,float seed,vec3 from_,vec3 to,float stray){
  vec3 way=to-from_;
  float long_=length(way);
  way/=max(long_,1e-4);
  vec3 x=normalize(cross(way,abs(way.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),y=cross(way,x);
  // Broken in half again and again, each break half as far out.
  vec2 off=vec2(jag(u*3.,seed),jag(u*3.,seed+3.))+.55*vec2(jag(u*7.,seed+5.),jag(u*7.,seed+8.))+.3*vec2(jag(u*17.,seed+11.),jag(u*17.,seed+13.))+.16*vec2(jag(u*37.,seed+17.),jag(u*37.,seed+19.));
  return mix(from_,to,u)+(x*off.x+y*off.y)*stray*long_*min(1.,min(u,1.-u)*7.);
}
void main(){
  float t=now-a0.w,life=t/a1.w;
  // It strikes again along new ways while it lasts.
  float beat=calm>.5?0.:floor(t/.055);
  float seed=a3.x+beat*3.7,u=position.x;
  vec3 from_=a0.xyz,to=a1.xyz;
  float branch=a3.z,thin=1.;
  vec3 at,next;
  if(branch>0.){
    float fork=.12+.7*rnd(branch,seed);
    vec3 root=path(fork,seed,from_,to,a3.y);
    vec3 way=to-from_;
    vec3 aside=vec3(rnd(branch+1.,seed),rnd(branch+2.,seed),rnd(branch+3.,seed))-.5;
    vec3 tip=root+way*(.12+.22*rnd(branch+4.,seed))+aside*length(way)*.5;
    at=path(u,seed+branch*9.,root,tip,a3.y*1.2);
    next=path(u+.02,seed+branch*9.,root,tip,a3.y*1.2);
    thin=.45*(1.-u*.7);
  }else{
    at=path(u,seed,from_,to,a3.y);
    next=path(min(u+.02,1.),seed,from_,to,a3.y)+(to-from_)*1e-4;
  }
  at.y=max(at.y,.03);
  vec4 view=viewMatrix*vec4(at,1.);
  vec3 side=normalize(cross((viewMatrix*vec4(next-at,0.)).xyz,view.xyz)+vec3(1e-6));
  float width=max(a2.w*thin,-view.z*.004);
  view.xyz+=side*position.y*width;
  vAt=position.xy;
  vThin=thin;
  float flicker=calm>.5?1.:.55+.45*rnd(beat,a3.x);
  vHeat=flicker*(1.-ramp(.35,1.,life));
  vRun=t/max(a3.w,.001);
  vColor=a2.rgb;
  gl_Position=life<0.||life>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const FRAGMENT = `
varying vec2 vAt;
varying vec3 vColor;
varying float vHeat,vRun,vThin;
void main(){
  float x=abs(vAt.y);
  float there=1.-ramp(vRun-.05,vRun,vAt.x);
  float core=exp(-raise(x/.11,2.)),near_=exp(-raise(x/.3,1.5)),halo=raise(1.-x,3.);
  float tip=exp(-abs(vRun-vAt.x)*12.)*step(vRun,1.05);
  float heat=vHeat*there;
  vec3 light=mix(vColor,vec3(1.),.8)*core*(1.5+.8*tip)*heat+vColor*(near_*.95+halo*.2)*heat;
  // The dark of its color under the light, so it also cuts into a bright sky.
  float dark=near_*clamp(heat*.75,0.,.6);
  light+=vColor*vec3(.12,.12,.2)*dark;
  if(dark+light.b+light.r<.004)discard;
  gl_FragColor=vec4(light,dark);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "bolts", (one) => ({
    capacity: 90,
    material: glow({
      fragmentShader: FRAGMENT,
      uniforms: {
        ...one.uniforms,
        calm: {
          get value() {
            return Number(one.reduced);
          },
        },
      },
      vertexShader: VERTEX,
    }),
    order: 6,
    form: strip(44),
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface BoltOptions {
  from: T.Vector3;
  to: T.Vector3;
  color: T.ColorRepresentation;
  /** Radius of the light around it in metres; the white core is about a tenth. Default 0.16. */
  width?: number;
  /** Seconds it keeps striking. Default 0.22. */
  life?: number;
  /** Default 3. */
  branches?: number;
  /** How far it strays, as a share of its length. Default 0.16. */
  stray?: number;
  /** Seconds from end to end. Default 0.04. */
  run?: number;
  delay?: number;
}

const tone = new T.Color();

/** Forked lightning that strikes again and again along new ways while it lasts. */
export const bolt = (stage: Stage, options: BoltOptions) => {
  const { branches = 3, from, life = 0.22, to } = options;
  const swarm = system(stage);
  const birth = stage.now + (options.delay ?? 0);
  const seed = Math.random() * 50;
  tone.set(options.color);

  for (let i = 0; i <= (stage.low ? Math.min(1, branches) : branches); i += 1) {
    const one = swarm.claim(birth + life);
    swarm.put(one, 0, from.x, from.y, from.z, birth);
    swarm.put(one, 1, to.x, to.y, to.z, life);
    swarm.put(one, 2, tone.r, tone.g, tone.b, options.width ?? 0.16);
    swarm.put(one, 3, seed, options.stray ?? 0.16, i, options.run ?? 0.04);
  }
};
