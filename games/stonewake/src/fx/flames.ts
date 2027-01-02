import * as T from "three";
import type { Burst } from "./aim.ts";
import { scatter, throwAlong } from "./aim.ts";
import { glow } from "./glow.ts";
import type { Range } from "./noise.ts";
import { pick } from "./noise.ts";
import { card, shareSwarm } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // origin birth | velocity life | color size | rise drag tall seed
varying vec2 vAt;
varying vec3 vColor;
varying float vLife,vSeed,vNear,vClear;
void main(){
  float t=now-a0.w,life=t/a1.w;
  bool dead=life<=0.||life>=1.;
  float drag=max(a3.y,.01),air=exp(-drag*max(t,0.));
  vec3 at=a0.xyz+a1.xyz*(1.-air)/drag+vec3(0.,a3.x*max(t,0.),0.);
  float size=a2.w*(.45+.55*(1.-exp(-life*7.)))*(1.+.35*life);
  vec4 view=viewMatrix*vec4(at,1.);
  // It leans along its flight, and stands up as the air stops it.
  vec2 lean=(viewMatrix*vec4(a1.xyz*air+vec3(0.,a3.x+.25,0.),0.)).xy;
  vec2 up=length(lean)>1e-3?normalize(lean):vec2(0.,1.);
  float tall=1.+(a3.z-1.)*(.6+.4*life);
  view.xy+=vec2(up.y,-up.x)*position.x*size+up*(position.y+.35)*size*tall;
  float away=-view.z;
  view.z+=min(size*.4,away*.4);
  vClear=(inverse(viewMatrix)*view).y/max(size*.5,.01);
  vAt=position.xy;
  vLife=life;
  vSeed=a3.w;
  vNear=ramp(.7,2.,away);
  vColor=a2.rgb;
  gl_Position=dead?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform vec3 sunlight,sky;
varying vec2 vAt;
varying vec3 vColor;
varying float vLife,vSeed,vNear,vClear;
void main(){
  vec2 p=vAt;
  float low=p.y*.5+.5;
  vec2 q=p*vec2(.19,.13)+vec2(vSeed*5.7,vSeed*3.3-vLife*.22);
  vec2 warp=texture2D(noise,q*.6).rg-.5;
  float n=texture2D(noise,q+warp*.12).g*.6+texture2D(noise,q*2.3+warp*.2+vec2(0.,-vLife*.3)).b*.25+texture2D(noise,q*3.1).g*.15;
  // Round at the foot, drawn to points at the top.
  float body=1.-length(vec2(p.x*(1.+.9*low*low),p.y));
  float heat=body*1.25+(n-.55)*1.5-vLife*.85-low*.18;
  float cover=ramp(0.,.26,heat);
  if(cover<.01)discard;
  // Its rim is the dark of the color, then the color, and only the heart runs pale.
  vec3 deep=vColor*vec3(.62,.3,.22),pale=mix(vColor,vec3(1.,.9,.62),.72);
  vec3 light=mix(deep*.5,vColor*1.15,ramp(.05,.34,heat));
  light=mix(light,pale*1.45,ramp(.5,1.,heat));
  // What is burnt out is smoke.
  float ash=ramp(.35,.9,vLife+(.5-n)*.5)*(1.-ramp(.3,.6,heat));
  light=mix(light,vec3(.045,.038,.036)*(sunlight+sky),ash*.85);
  float alpha=cover*mix(.9,.5,ash)*(1.-ramp(.72,1.,vLife))*vNear*ramp(-.1,.5,vClear+n*.4);
  gl_FragColor=vec4(light*alpha,alpha*mix(.5,1.,ash));
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "flames", ({ low, uniforms }) => ({
    capacity: low ? 110 : 300,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 5,
    form: card(),
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface FlamesOptions extends Burst {
  /** Default a real fire's orange. */
  color?: T.ColorRepresentation;
  /** Half its width in metres. */
  size: Range;
  /** Metres per second it climbs. Default 1.2. */
  rise?: number;
  /** How quickly the air stops it. Default 4. */
  drag?: number;
  /** Height against width. Default 1.5. */
  tall?: number;
}

const from = new T.Vector3();
const way = new T.Vector3();
const tone = new T.Color();

/** Tongues and balls of fire that burn out into a little smoke. */
export const flames = (stage: Stage, options: FlamesOptions) => {
  const { at, count, delay = 0, over = 0, radius = 0, spread = 1 } = options;
  const swarm = system(stage);
  const many = Math.ceil(count * (stage.low ? 0.55 : 1));
  tone.set(options.color ?? "#ff6a1c");

  for (let i = 0; i < many; i += 1) {
    const birth = stage.now + delay + (over * i) / many;
    const lasts = pick(options.life);
    from.copy(scatter()).multiplyScalar(radius).add(at);
    throwAlong(way, options.way, spread).multiplyScalar(pick(options.speed));
    const one = swarm.claim(birth + lasts);
    swarm.put(one, 0, from.x, Math.max(from.y, 0.03), from.z, birth);
    swarm.put(one, 1, way.x, way.y, way.z, lasts);
    swarm.put(one, 2, tone.r, tone.g, tone.b, pick(options.size));
    swarm.put(one, 3, options.rise ?? 1.2, options.drag ?? 4, options.tall ?? 1.5, Math.random());
  }
};
