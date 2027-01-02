import * as T from "three";
import { glow } from "../fx/glow.ts";
import { RANDOM } from "../fx/noise.ts";
import { card, shareSwarm, strip } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const TEAR_VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // middle birth | half its length as a vector, half width | color life | way it faces, seed
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vForm;
void main(){
  float t=now-a0.w,life=t/a2.w;
  // Torn open from the middle outwards, then it heals from both ends.
  float open=ramp(0.,.14,life)*(1.+.22*sin(min(life*9.,3.14159)))*(1.-ramp(.38,1.,life));
  float run=ramp(-.02,.1,life)*(1.-.4*ramp(.5,1.,life));
  vec3 long_=a1.xyz*run*1.08,middle=a0.xyz;
  vec3 eye=cameraPosition-middle;
  vec3 side=dot(a3.xyz,a3.xyz)>.01?normalize(cross(a3.xyz,long_)):normalize(cross(long_,eye)+1e-5);
  vec3 at=middle+long_*position.y+side*position.x*a1.w*2.2;
  vAt=position.xy;
  vColor=vec4(a2.rgb,life);
  vForm=vec3(a3.w,open,length(a1.xyz)/a1.w);
  vec4 view=viewMatrix*vec4(at,1.);
  vColor.rgb*=ramp(.4,1.4,-view.z);
  gl_Position=life<0.||life>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const TEAR_FRAGMENT = `
${RANDOM}
float zigzag(float at){float i=floor(at);return mix(rnd(i),rnd(i+1.),at-i);}
uniform sampler2D noise;
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vForm;
void main(){
  float v=vAt.y*1.06,x=vAt.x*2.2,life=vColor.a,seed=fract(vForm.x),full=step(1.5,vForm.x),hand=step(0.,vAt.x);
  if(abs(v)>1.)discard;
  float along=v*vForm.z;
  // Both lips follow one ragged seam, as torn cloth does, and it ends in long needles.
  float taper=raise(1.-abs(v),.8);
  float seam=(zigzag(v*2.3+seed*61.)-.5)*1.25+(zigzag(v*6.3+seed*23.)-.5)*.5+(zigzag(v*19.+seed*41.)-.5)*.16;
  seam*=min(taper*1.6,1.)*mix(1.,.35,full);
  float side=step(0.,x-seam);
  float half_=taper*vForm.y*(.42+.6*zigzag(v*1.9+seed*97.)+.3*(zigzag(v*17.+side*31.+seed*11.)-.5));
  float gap=abs(x-seam)-half_;
  float hole=(1.-ramp(-.06,.03,gap))*step(.02,half_);
  float veil=texture2D(noise,vec2(x*.06+seed,along*.035-life*.25)).r;
  float lit=mix(.16,1.,abs(side-step(.5,seed)))*(.45+.9*texture2D(noise,vec2(along*.06+seed*4.,side*.6)).g);
  // The thickness of the air shows inside the darker lip; past it the other side is cold mist.
  float flesh=ramp(-.34,-.02,gap)*(1.-lit)*.5;
  vec3 dark=vec3(.006,.014,.022)+vColor.rgb*(raise(max(veil-.35,0.),1.6)*.3+flesh*.4);
  float edge=exp(-abs(gap)*17.)*step(.02,half_)*lit;
  float thread=texture2D(noise,vec2(x*.05+seed,along*.3+x*.16+seed)).a;
  float loose=ramp(.5,.74,thread)*exp(-max(gap,0.)*2.6)*step(0.,gap)*taper*(1.-ramp(.15,.7,life))*ramp(2.2,1.5,abs(x));
  vec3 pale=mix(vColor.rgb,vec3(1.,.99,.95),.45);
  float cover=max(hole*.96,max(min(edge,1.)*.85,loose*.5));
  vec3 light=dark*hole*(1.-min(edge,1.))+pale*edge*(.42+.55*raise(1.-life,2.))+vColor.rgb*loose*.5;
  // Opened on the rift itself: light to its very lips, palest in the middle.
  float core=1.-clamp(abs(x-seam)/max(half_,.01),0.,1.);
  vec3 inside=vColor.rgb*(.75+.9*veil+1.1*core*core)+vec3(.5,.75,.8)*raise(core,3.);
  light=mix(light,inside*hole+vColor.rgb*(edge*.9+exp(-max(gap,0.)*3.4)*taper*.3*vForm.y)+vColor.rgb*loose*.4,full);
  cover=mix(cover,hole*.9,full);
  if(cover+light.g*full<.006)discard;
  gl_FragColor=vec4(light,cover);
}`;

const tears = (stage: Stage) =>
  shareSwarm(stage, "cael-tears", ({ low, uniforms }) => ({
    capacity: low ? 40 : 90,
    form: card(),
    material: glow({
      fragmentShader: TEAR_FRAGMENT,
      uniforms: { ...uniforms },
      vertexShader: TEAR_VERTEX,
    }),
    order: 5,
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface Tear {
  at: T.Vector3;
  /** Half its length: from the middle to one end. */
  long: T.Vector3;
  /** Half its width in metres, where it gapes most. */
  wide: number;
  /** The way it faces. Left out: towards the camera. */
  way?: T.Vector3;
  color: T.ColorRepresentation;
  life: number;
  delay?: number;
  /** How strongly its lips are lit. Default 1. */
  heat?: number;
  /** Light shines through it, where others are dark inside. */
  open?: boolean;
}

const tone = new T.Color();

/** A rip in the air: dark inside, ragged pale lips, healed again in `life` seconds. */
export const tear = (stage: Stage, options: Tear) => {
  const { at, color, delay = 0, heat = 1, life, long, open = false, way, wide } = options;
  const swarm = tears(stage);
  const birth = stage.now + delay;
  tone.set(color).multiplyScalar(heat);
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, at.x, at.y, at.z, birth);
  swarm.put(one, 1, long.x, long.y, long.z, wide);
  swarm.put(one, 2, tone.r, tone.g, tone.b, life);
  swarm.put(one, 3, way?.x ?? 0, way?.y ?? 0, way?.z ?? 0, Math.random() * 0.99 + (open ? 2 : 0));
};

const WAKE_VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2; // middle birth | heading arc reach sweep | color life
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vForm;
void main(){
  float t=now-a0.w,u=position.x,v=position.y*.5+.5;
  float own=t-u*a1.w,age=max(own,0.);
  float turn=a1.x+a1.y*(1.-2.*u);
  float run=1.-exp(-age*7.);
  float ends=raise(max(sin(3.14159*clamp(u*.94+.03,0.,1.)),0.),.5);
  float front=a1.z*mix(.66,1.,run),back=a1.z*mix(.24,.72,run);
  float rough=.5+texture2D(NOISE,vec2(turn*.35+a0.w,.3)).r;
  // A sheet low over the floor whose front stands up and curls, like the lip of a wave.
  float rise=raise(max(v-.38,0.)/.62,1.9);
  float r=mix(back,front,min(v*1.25,1.));
  vec3 at=vec3(cos(turn)*r,.28+rise*1.15*ends*rough*ramp(0.,.09,age)*(1.-.45*ramp(.15,a2.w-a1.w,age)),sin(turn)*r);
  vAt=vec2(u,v);
  vForm=vec3(own/max(a2.w-a1.w,.01),a1.y*2.*r,fract(a0.w*.37));
  vec4 view=viewMatrix*vec4(a0.xyz+at,1.);
  vColor=vec4(a2.rgb,ramp(.6,2.2,-view.z));
  gl_Position=t<0.||t>a2.w?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const WAKE_FRAGMENT = `
uniform sampler2D noise;
uniform vec3 sunlight,sky;
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vForm;
void main(){
  float old=vForm.x,u=vAt.x,v=vAt.y;
  if(old<0.||old>1.)discard;
  float along=vForm.y*u;
  // Brushed round the cut, and combed upwards in the lip.
  float round_=texture2D(noise,vec2(along*.05+vForm.z+old*.14,v*1.15+vForm.z)).b*.55
    +texture2D(noise,vec2(along*.09+old*.2,v*2.9+.4)).a*.45;
  float up_=texture2D(noise,vec2(along*.33+v*.22+vForm.z,v*.16-old*.25)).b*.5
    +texture2D(noise,vec2(along*.71+v*.3,v*.3-old*.3)).a*.5;
  float lip=ramp(.45,.8,v);
  float ink=mix(round_,up_,lip*.35);
  float body=ramp(0.,.3,v)*(1.-ramp(.86,1.,v))*ramp(0.,.05,u)*(1.-ramp(.95,1.,u));
  float torn=ramp(.24+old*.62,.5+old*.62,ink+.16*(1.-abs(v-.72)*2.)+.1);
  float fresh=exp(-old*7.);
  float alpha=torn*body*mix(.3,.86,lip)*vColor.a*(1.-ramp(.55,1.,old));
  float crest=ramp(.6,.9,ink)*lip;
  vec3 shade=vColor.rgb*(.12+1.9*ink*ink+.45*fresh)+vColor.rgb*sunlight*.12;
  vec3 light=shade+mix(vColor.rgb*1.5,vec3(.8,1.,1.),.35)*crest*(.3+.8*fresh);
  if(alpha<.006)discard;
  gl_FragColor=vec4(light*alpha,alpha);
}`;

const wakes = (stage: Stage) =>
  shareSwarm(stage, "cael-wakes", ({ uniforms }) => ({
    capacity: 10,
    form: strip(64, 12),
    material: glow({
      fragmentShader: `${RANDOM}${WAKE_FRAGMENT}`,
      uniforms: { ...uniforms },
      vertexShader: `uniform sampler2D noise;\n${WAKE_VERTEX.replace("NOISE", "noise")}`,
    }),
    order: 4,
    slots: ["a0", "a1", "a2"],
  }));

export interface Wake {
  at: T.Vector3;
  /** Angle on the ground (from x towards z) of its middle, and the radians to each side. */
  heading: number;
  arc: number;
  reach: number;
  /** Seconds the blade took from end to end, and how long ago it began. */
  sweep: number;
  since: number;
  color: T.ColorRepresentation;
  life: number;
}

/** The air behind one huge cut: a low sheet whose front stands up like a wave and blows apart. */
export const wake = (stage: Stage, options: Wake) => {
  const { arc, at, color, heading, life, reach, since, sweep } = options;
  const swarm = wakes(stage);
  tone.set(color);
  const one = swarm.claim(stage.now + life);
  swarm.put(one, 0, at.x, 0, at.z, stage.now - since);
  swarm.put(one, 1, heading, arc, reach, sweep);
  swarm.put(one, 2, tone.r, tone.g, tone.b, life);
};
