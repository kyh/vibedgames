import * as T from "three";
import { glow } from "./glow.ts";
import { shareSwarm, strip } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // from birth | to life | color width | run column seed solid
varying vec2 vAt;
varying vec3 vColor;
varying vec4 vForm;
varying float vLife,vLong,vRun,vNear;
void main(){
  float t=now-a0.w,life=t/a1.w,u=position.x;
  vec3 way=a1.xyz-a0.xyz;
  vec4 view=viewMatrix*vec4(a0.xyz+way*u,1.);
  vec3 side=normalize(cross((viewMatrix*vec4(way,0.)).xyz,view.xyz)+vec3(1e-6));
  // Snaps wide, breathes, and closes to a thread before it is gone.
  float open=1.-exp(-t*34.);
  float close_=1.-ramp(.55,1.,life);
  float width=a2.w*(open*(.25+.75*close_)+.35*exp(-t*16.));
  // A beam leaves its source as a cone, a column spreads where it stands.
  width*=a3.y>.5?1.+.5*raise(1.-u,6.):.35+.65*ramp(0.,.06,u);
  view.xyz+=side*position.y*max(width,-view.z*.002)*1.9;
  vAt=position.xy;
  vColor=a2.rgb;
  vForm=vec4(a2.w,a3.yzw);
  vLife=life;
  vLong=length(way);
  vRun=t/max(a3.x,.001);
  vNear=ramp(.3,1.6,-view.z);
  gl_Position=life<0.||life>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float now;
varying vec2 vAt;
varying vec3 vColor;
varying vec4 vForm;
varying float vLife,vLong,vRun,vNear;
void main(){
  bool column=vForm.y>.5;
  float along=vAt.x*vLong,y=vAt.y*1.9;
  float flow=now*(column?-2.2:-7.);
  vec4 a=texture2D(noise,vec2(along*.06+flow*.14,y*.09+vForm.z));
  vec4 b=texture2D(noise,vec2(along*.16+flow*.33,y*.21-vForm.z));
  float x=abs(y+(a.r-.5)*.5+(b.r-.5)*.22);
  float there=(1.-ramp(vRun-.06,vRun,column?1.-vAt.x:vAt.x));
  float strength=(1.-ramp(.5,1.,vLife))*there*vNear;
  float core=exp(-raise(x/.2,2.2)),sheath=exp(-raise(x/.6,2.));
  // Threads of light that run along it.
  float thread=raise(b.b,2.)*sheath+raise(a.b,3.)*sheath*.7;
  float halo=exp(-x*x*1.1)*(1.-ramp(1.3,1.9,abs(y)));
  vec3 hot=mix(vColor,vec3(1.,.98,.93),.6);
  vec3 light=hot*core*.95+vColor*(sheath*.22+thread*.75+halo*.07);
  float cover=clamp(core*.9+sheath*.42+thread*.3,0.,.92);
  if(column){
    // It stands on a round foot, not on a straight cut.
    float top=(1.-ramp(.45,1.,vAt.x))*ramp(0.,.3,along/max(vForm.x,.1)-y*y*.22+a.g*.12);
    light*=top;cover*=top;
  }else{
    float ends=ramp(0.,.02,vAt.x)*(1.-ramp(.97,1.,vAt.x));
    light*=ends;cover*=ends;
  }
  strength*=vForm.w;
  if((cover+light.r+light.b)*strength<.004)discard;
  gl_FragColor=vec4((light+vColor*.12*cover)*strength,cover*strength);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "beams", ({ uniforms }) => ({
    capacity: 16,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 6,
    form: strip(24, 2),
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface BeamOptions {
  from: T.Vector3;
  to: T.Vector3;
  color: T.ColorRepresentation;
  /** Radius in metres. */
  width: number;
  /** Seconds it stands, with its closing. Default 0.5. */
  life?: number;
  /** Seconds the light takes from end to end. Default 0.05. */
  run?: number;
  solid?: number;
  delay?: number;
}

const tone = new T.Color();
const top = new T.Vector3();

const write = (stage: Stage, options: BeamOptions, column: number) => {
  const { from, life = 0.5, to } = options;
  const swarm = system(stage);
  const birth = stage.now + (options.delay ?? 0);
  tone.set(options.color);
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, from.x, from.y, from.z, birth);
  swarm.put(one, 1, to.x, to.y, to.z, life);
  swarm.put(one, 2, tone.r, tone.g, tone.b, options.width);
  swarm.put(one, 3, options.run ?? 0.05, column, Math.random(), options.solid ?? 1);
};

/** A ray of light with a hot core that runs from one point to another and closes to a thread. */
export const beam = (stage: Stage, options: BeamOptions) => {
  write(stage, options, 0);
};

export interface ColumnOptions extends Omit<BeamOptions, "from" | "to"> {
  /** Its foot on the ground. */
  at: T.Vector3;
  /** Metres. Default 11. */
  tall?: number;
}

/** A pillar of light that comes down from the sky onto a point. */
export const column = (stage: Stage, { at, tall = 11, ...options }: ColumnOptions) => {
  write(stage, { ...options, from: at, to: top.copy(at).setY(at.y + tall) }, 1);
};
