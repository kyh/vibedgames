import * as T from "three";
import { crackTexture } from "../fx/noise.ts";
import { solid, STONE } from "../fx/solid.ts";
import { shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";
import { brokenBlock, needleForm } from "./iria-form.ts";

const secondsToMelt = 1.9;

const SHOWN = `
varying vec3 vSpot,vBit,vEdge;
varying vec4 vState; // cracked, share of its height, rime, fresh
varying float vSize;
`;

const VERTEX = `
uniform float now;
attribute vec3 cell,edge;
attribute vec4 a0,a1,a2,a3,a4; // foot birth | tall wide deep taper | yaw tilt from bend | hold seed grows opens | push belly rime slant
${SHOWN}
vec3 form(vec3 p){
  float seed=a3.y,c=cos(seed*40.),s=sin(seed*40.);
  p.xz=vec2(p.x*c-p.z*s,p.x*s+p.z*c);
  float turn=atan(p.z,p.x),y=clamp(p.y,0.,1.);
  p.xz*=1.+.13*sin(turn*2.+seed*17.)+.09*sin(turn*3.+seed*31.);
  p.y+=(p.x*cos(seed*23.)+p.z*sin(seed*23.))*a4.w*y*y;
  p.xz*=mix(1.,a1.w,y)*(1.+a4.y*4.*y*(1.-y))*mix(1.,mix(.3,1.,ramp(0.,.45,y)),min(a4.y*2.,1.));
  return vec3(p.x*a1.z+a2.w*y*y,p.y*a1.x,p.z*a1.y);
}
vec3 pose(vec3 p,float tilt){
  float c=cos(tilt),s=sin(tilt);
  p=vec3(p.x*c+p.y*s,p.y*c-p.x*s,p.z);
  c=cos(a2.x);s=sin(a2.x);
  return vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c);
}
vec3 place(){
  float t=now-a0.w,hold=a3.x,seed=a3.y,own=rnd(cell.y*9.+cell.x*5.,seed);
  vState=vec4(ramp(hold-.5,hold-.05,t),position.y,a4.z,exp(-max(t,0.)*9.));
  vEdge=edge;
  vSize=(a1.y+a1.z)*.5*mix(1.,a1.w,clamp(position.y,0.,1.));
  // Driven up past its height, then it settles back.
  float beat=max(t,0.)/max(a3.z,.01);
  float up=t<0.?0.:1.-exp(-beat*3.4)*cos(beat*3.1);
  float open=1.-exp(-max(t,0.)/max(a3.w,.01)*3.2)*cos(max(t,0.)/max(a3.w,.01)*2.2);
  float tilt=mix(a2.z,a2.y,open)+sin(now*80.+seed*50.)*.012*ramp(hold-.16,hold,t)*step(t,hold);
  vec3 at=form(position);
  at.xz*=mix(.45,1.,min(up,1.));
  at.y-=(1.-up)*a1.x*1.1;
  at=pose(at,tilt);
  vBit=at+seed*vec3(7.,3.,5.);
  float q=t-hold-own*.16;
  if(q>0.){
    vec3 heart=pose(form(cell),tilt),arm=at-heart;
    float push=a4.x*(.35+rnd(own,2.));
    vec2 away=normalize(heart.xz+vec2(rnd(own,3.)-.5,rnd(own,4.)-.5)*.8+1e-4)*push;
    float lift=push*.55*rnd(own,5.),rest=min(a1.y,a1.z)*.16,high=max(heart.y-rest,0.);
    float land=(lift+sqrt(lift*lift+26.*high))/13.,air=min(q,land);
    float hop=min(.22*sqrt(lift*lift+26.*high),1.1),after=clamp(q-land,0.,hop/6.5);
    float slide=air+.3*(1.-exp(-4.*max(q-land,0.)));
    float y=q<land?high+lift*q-6.5*q*q:hop*after-6.5*after*after;
    vec3 axis=normalize(vec3(rnd(own,6.)-.5,(rnd(own,7.)-.5)*.4,rnd(own,8.)-.5)+1e-3);
    float spin=(rnd(own,9.)-.5)*7.*(min(q,land)+.25*(1.-exp(-6.*max(q-land,0.))));
    arm=arm*cos(spin)+cross(axis,arm)*sin(spin)+axis*dot(axis,arm)*(1.-cos(spin));
    // What stood only for a moment was thin: its pieces are gone as quickly.
    float left=1.-ramp(.55+.5*own,1.15+.6*own,q/mix(.27,1.,ramp(.36,.5,hold)));
    at=vec3(heart.x+away.x*slide,rest*left+max(y,0.),heart.z+away.y*slide)+arm*left;
    vState.x=1.;
    if(left<=0.)t=-1.;
  }
  vSpot=a0.xyz+at;
  return t<0.?vec3(a0.x,-9.,a0.z):vSpot;
}
`;

const NEEDLE = `
attribute vec3 edge;
${SHOWN}
vec3 place(){
  vState=vec4(0.,position.z*.5+.5,0.,.12);
  vEdge=edge;
  vSize=.34;
  vBit=position*vec3(.2,.2,.75);
  vSpot=(modelMatrix*vec4(position,1.)).xyz;
  return position;
}
`;

const HEAD = `
uniform sampler2D noise,cracks;
uniform vec3 sun,sky;
${SHOWN}
${STONE}
`;

const ICE = `
vec3 eye=normalize(cameraPosition-vSpot);
vec3 way=normalize(cross(dFdx(vSpot),dFdy(vSpot)));
way*=sign(dot(way,eye)+1e-5);
float face=clamp(dot(way,eye),0.,1.),rim=raise(1.-face,3.);
vec3 in_=refract(-eye,way,.76);
vec3 back=reflect(-eye,way);
vec4 skin=threefold(noise,vBit*.9,way);
// Sheets of old fractures and trapped air, seen a hand's breadth under the face.
float sheet=ramp(.13,.02,threefold(cracks,(vBit+in_*.22)*.2,way).r)*ramp(.42,.66,texture2D(noise,(vBit.xy+vBit.zz+in_.xy*.3)*.35).r);
float air=raise(threefold(noise,(vBit+in_*.45)*.5,way).g,3.);
float far=vEdge.x*vSize,thin=max(fwidth(far)*1.1,.009);
// An edge shines where it is turned to the light, and is chipped and dull elsewhere.
float line=(1.-ramp(thin*.3,thin,far))*(.12+.9*ramp(.35,.75,skin.r*.55+skin.b*.3+.25*dot(way,sun)));
float bevel=exp(-far*24.);
float cut=vEdge.y*vState.x,own=(1.-vEdge.y)+cut;
float rime=clamp(ramp(.3,.95,way.y)*(.25+.9*skin.g)+ramp(.3,.0,vSpot.y)*skin.b*1.3+vState.z*(.3+skin.r)+vEdge.z*.55,0.,1.);
rime=clamp(rime+cut*exp(-far*9.)*.6,0.,1.);
vec3 snow=vec3(.44,.66,1.);
// The sky in its faces, and the sun's own colour where it comes through.
vec3 mirrored=mix(vec3(.15,.22,.32),sky*.9+vec3(.12,.2,.3),ramp(-.2,.7,back.y));
float glint=raise(max(dot(back,sun),0.),60.)+.3*raise(max(dot(back,sun),0.),9.);
float through=raise(max(dot(in_,sun),0.),2.);
`;

const SOLID = `${ICE}
// The floor behind it, drowned a little more with every hand's breadth of ice.
float deep=clamp(in_.y<-.04?max(vSpot.y,0.)/-in_.y:3.,0.,3.);
vec3 under=paving(vSpot.xz+in_.xz*deep)*exp(-deep*vec3(2.6,1.1,.62));
vec3 heart=mix(vec3(.012,.04,.075),vec3(.05,.15,.24),air+.35*through);
vec3 glass=mix(heart,under,exp(-deep*.8)*.85);
// Each face has a depth of its own: one is a dark well, the next lets the day in.
glass*=mix(.35,1.1,ramp(0.,.75,vState.y))*(.5+1.1*ramp(-.35,.75,dot(way,normalize(sun+vec3(0.,.4,0.)))));
float white=clamp(rime*.8+sheet*.5+bevel*own*.1,0.,1.);
diffuseColor.rgb=mix(glass,snow*(.62+.5*skin.g),white);
roughnessFactor=mix(.16,.75,rime);
totalEmissiveRadiance+=glass*(.28+.42*face)+mirrored*(.05+.75*rim)*(1.-rime*.8);
totalEmissiveRadiance+=vec3(.1,.3,.42)*through*(1.-rime)*.65+snow*sky*white*.5;
totalEmissiveRadiance+=vec3(.75,.93,1.)*(line*own*.55+glint*.5*(1.-rime)+vState.w*.22);
`;

const CLEAR = `${ICE}
float white=clamp(rime*.6+sheet*.5,0.,1.);
float root=1.-clamp(vState.y,0.,1.);
float body=vEdge.z>.5?vState.x*.34:(.16+.2*air+.34*root*root)*(1.+min(vState.z,0.));
diffuseColor.rgb=mix(vec3(.02,.1,.19),snow*(.6+.5*skin.g),clamp(white+.12*air,0.,1.));
roughnessFactor=mix(.1,.7,rime);
vec3 light=mirrored*(.1+.9*rim)+vec3(.14,.34,.46)*through*.7+vec3(.75,.93,1.)*(line*own*.7+glint*.6+bevel*own*.1+vState.w*.3);
light*=vEdge.z>.5?vState.x:1.;
totalEmissiveRadiance+=light;
diffuseColor.a=clamp(max(body+rim*.5+white*.62+line*own*.8+vState.w*.4,max(light.g,light.b)*.8),0.,1.);
diffuseColor.a*=1.+.75*min(vState.z,0.)*(1.-vState.x)*(1.-line);
if(vEdge.z>.5)diffuseColor.a*=vState.x;
if(diffuseColor.a<.01)discard;
`;

const uniformsOf = ({ floor, uniforms }: Stage) => ({
  ...floor.uniforms,
  cracks: { value: crackTexture() },
  noise: uniforms.noise,
  now: uniforms.now,
  sky: uniforms.sky,
  sun: uniforms.sun,
});

const SLOTS = ["a0", "a1", "a2", "a3", "a4"] as const;
let pieces: T.BufferGeometry | undefined;

const block = ({ low }: Stage) => {
  pieces ??= brokenBlock(low ? 3 : 6);

  return pieces;
};

const packed = (stage: Stage) =>
  shareSwarm(stage, "iria ice", (one) => ({
    ...solid({
      head: `${one.floor.paint}\n${HEAD}`,
      paint: SOLID,
      roughness: 0.16,
      uniforms: uniformsOf(one),
      vertex: VERTEX,
    }),
    capacity: one.low ? 70 : 190,
    form: block(one),
    slots: SLOTS,
  }));

const clear = (stage: Stage) =>
  shareSwarm(stage, "iria clear", (one) => {
    const { depth, material } = solid({
      head: HEAD,
      paint: CLEAR,
      roughness: 0.1,
      uniforms: uniformsOf(one),
      vertex: VERTEX,
    });

    material.transparent = true;
    material.depthWrite = false;

    return {
      capacity: one.low ? 40 : 110,
      depth,
      form: block(one),
      material,
      order: 3,
      slots: SLOTS,
    };
  });

export interface Ice {
  at: T.Vector3;
  /** Metres. `wide` and `deep` are half its width across and along the way it leans. */
  tall: number;
  wide: number;
  deep?: number;
  /** Width at the top against the foot. Default 0.7; 0.1 is a spire. */
  taper?: number;
  /** Ground angle (from x towards z) it leans to, and the radians it ends up leaning. */
  yaw?: number;
  tilt?: number;
  /** Radians it leaned as it was born. Default `tilt`. */
  from?: number;
  /** Seconds it takes from one to the other. Default 0.2. */
  opens?: number;
  /** Metres its tip curls over. */
  bend?: number;
  /** How much wider it is in the middle, for a petal. */
  belly?: number;
  /** How steeply its top is cut. Default 0.25. */
  slant?: number;
  delay?: number;
  /** Seconds to shoot up. Default 0.12. */
  grows?: number;
  /** Seconds it stands before it breaks. */
  hold: number;
  /** Metres per second its pieces leave at. Default 1.2. */
  push?: number;
  /** White frost on it, 0 to 1. Default 0. Below 0 it is clearer than most. */
  rime?: number;
  /** Seen through like a window. Default false: it is dark inside. */
  window?: boolean;
}

/** A faceted block of ice that heaves up, stands, cracks and falls apart. None beyond the floor's edge, unless it is taken far below it to warm up. */
export const ice = (stage: Stage, one: Ice) => {
  const { at, tall, tilt = 0, wide } = one;
  const buried = at.y < -1;

  if (!buried && Math.hypot(at.x, at.z) > stage.ground.value - wide) {
    return;
  }

  const swarm = one.window === true ? clear(stage) : packed(stage);
  const birth = stage.now + (one.delay ?? 0);
  const place = swarm.claim(birth + one.hold + secondsToMelt);
  swarm.put(place, 0, at.x, at.y, at.z, birth);
  swarm.put(place, 1, tall, wide, one.deep ?? wide, one.taper ?? 0.7);
  swarm.put(place, 2, one.yaw ?? 0, tilt, one.from ?? tilt, one.bend ?? 0);
  swarm.put(place, 3, one.hold, Math.random(), one.grows ?? 0.12, one.opens ?? 0.2);
  swarm.put(place, 4, one.push ?? 1.2, one.belly ?? 0, one.rime ?? 0, one.slant ?? 0.25);
};

const splinter = needleForm();

const makeNeedle = (stage: Stage) => {
  const { depth, material } = solid({
    head: HEAD,
    paint: CLEAR,
    roughness: 0.1,
    uniforms: uniformsOf(stage),
    vertex: NEEDLE,
  });

  const object = new T.Mesh(splinter, material);
  object.customDepthMaterial = depth;
  object.castShadow = true;
  object.frustumCulled = false;
  let flying = false;

  return {
    object,
    end: () => {
      flying = false;
    },
    move: (at: T.Vector3, way: T.Vector3, turn: number, size: number) => {
      object.position.copy(at);
      object.lookAt(way.x + at.x, way.y + at.y, way.z + at.z);
      object.rotateZ(turn);
      object.scale.set(0.2 * size, 0.2 * size, 0.75 * size);
    },
    start: () => {
      flying = true;
      object.scale.setScalar(0);
    },
    update: () => flying,
  };
};

/** A spear of ice, 1.5 metres long. Held: `move` it every frame, then `end`. */
export const needle = (stage: Stage) => {
  const one = stage.take("iria needle", makeNeedle);
  one.start();

  return one;
};
