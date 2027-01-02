import * as T from "three";
import { glow } from "../fx/glow.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
varying vec3 vEye,vRay;
void main(){
  vEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
  vRay=position-vEye;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float now,power,seed,age;
uniform vec3 ink,paper,jade,sunlight,sky,lamp;
varying vec3 vEye,vRay;
float limb(vec3 p,vec3 a,vec3 b,float ra,float rb){
  vec3 pa=p-a,ba=b-a;
  float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  return length(pa-ba*h)-mix(ra,rb,h);
}
float join(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
// A right hand, fingers up, pushed along +z: a wall of air with the shape of a palm.
float hand(vec3 p){
  p.z-=.1*p.y*p.y;
  vec3 q=p-vec3(0.,-.16,0.);
  vec3 w=abs(q)-vec3(.2-.05*ramp(.1,-.3,q.y),.19,.01);
  float d=length(max(w,0.))+min(max(w.x,max(w.y,w.z)),0.)-.1;
  // Tendons that fan from the wrist to the knuckles.
  d-=.012*cos((p.x/(.8+p.y*.5))*42.)*ramp(.3,.05,abs(p.y));
  d=join(d,limb(p,vec3(-.21,.08,0.),vec3(-.33,.44,.07),.08,.062),.07);
  d=join(d,limb(p,vec3(-.07,.1,0.),vec3(-.105,.6,.06),.085,.066),.06);
  d=join(d,limb(p,vec3(.075,.1,0.),vec3(.1,.57,.06),.084,.064),.06);
  d=join(d,limb(p,vec3(.21,.06,0.),vec3(.3,.4,.08),.074,.056),.06);
  d=join(d,limb(p,vec3(-.2,-.24,.02),vec3(-.5,.05,.13),.105,.072),.1);
  return d;
}
void main(){
  vec3 ray=normalize(vRay);
  vec3 a=(vec3(-.62,-.52,-2.6)-vEye)/ray,b=(vec3(.62,.76,.4)-vEye)/ray;
  vec3 lo=min(a,b),hi=max(a,b);
  float from_=max(max(lo.x,lo.y),max(lo.z,0.)),until=min(hi.x,min(hi.y,hi.z));
  if(until<=from_)discard;
  float t=from_,body=0.,wake=0.,hairs=0.,nearest=9.;
  vec3 p=vec3(0.);
  bool met=false;
  for(int i=0;i<STEPS;i++){
    p=vEye+ray*t;
    float d=hand(p);
    nearest=min(nearest,d);
    if(d<.004){met=true;body=t;break;}
    t+=max(d*.82,.008);
    if(t>until)break;
  }
  // Behind the palm the same outline is drawn out into hairs of a dry brush.
  float last=met?body:until;
  if(ray.z>.02)last=min(last,-vEye.z/ray.z);
  float stride=(last-from_)/8.;
  for(int i=0;i<8&&stride>0.;i++){
    p=vEye+ray*(from_+stride*(float(i)+.5));
    float back=max(-p.z,0.);
    vec3 q=vec3(p.xy*(1.+back*.16),-.02);
    float d=hand(q)+back*.02;
    if(d<.05){
      vec2 at=vec2(atan(q.y,q.x)*1.3+length(q.xy)*1.7+seed,p.z*.16-now*1.3);
      float hair=texture2D(noise,at).b*.7+texture2D(noise,at*vec2(2.7,1.6)).r*.45;
      float there=ramp(.25+back*.2,.55+back*.2,hair)*ramp(.05,0.,d)*mix(.5,ramp(-.1,-.02,d),ramp(.02,.3,back));
      wake+=there*stride*1.5*(1.-ramp(1.4,2.55,back));
      hairs=max(hairs,there*hair);
    }
  }
  vec2 edge=(vEye+ray*t).xy;
  float wet=texture2D(noise,edge*.55+seed).r*.6+texture2D(noise,edge*vec2(1.9,.7)-seed).b*.5;
  float line=met?0.:ramp(.012+.06*wet,.05*wet,nearest)*ramp(.3,.42,wet);
  if(wake<.01&&!met&&line<.01)discard;
  float cover=(1.-exp(-wake*1.9)),rim=0.,lit=.6;
  vec3 tone=mix(ink,paper,ramp(.38,.72,hairs));
  if(met){
    vec3 s=vEye+ray*body;
    vec2 e=vec2(.012,0.);
    vec3 n=normalize(vec3(hand(s+e.xyy)-hand(s-e.xyy),hand(s+e.yxy)-hand(s-e.yxy),hand(s+e.yyx)-hand(s-e.yyx)));
    float face=abs(dot(n,ray));
    float stroke=texture2D(noise,vec2(s.x*.9+seed,s.y*.28-now*.25)).b*.6+texture2D(noise,s.xy*1.4+seed).r*.5;
    rim=1.-ramp(.3,.72,face+(stroke-.5)*.3);
    lit=dot(n,lamp)*.45+.55;
    vec3 skin=mix(jade,paper,ramp(.5,.85,stroke+lit*.3));
    // Drawn as a brush would: a wet dark contour round dry, pale flesh.
    tone=mix(skin,ink,max(rim*.97,ramp(.42,.3,stroke)*.35));
    cover=max(cover*.7,mix(.62+.32*ramp(.3,.55,stroke),.97,rim));
  }
  // The ink runs on round the outside, so the hand is read before its flesh is.
  tone=mix(tone,ink*.7,line);
  cover=max(cover,line*.95);
  float alpha=clamp(cover,0.,.97)*power*ramp(.9,2.4,length(vEye));
  if(alpha<.005)discard;
  gl_FragColor=vec4(tone*(sunlight*lit*.62+sky*.5)*alpha,alpha);
}`;

const box = new T.BoxGeometry(1.24, 1.28, 3).translate(0, 0.12, -1.1);
const front = new T.Vector3(0, 0, 1);
const facing = new T.Quaternion();

const make = (stage: Stage) => {
  const own = {
    age: { value: 0 },
    ink: { value: new T.Color("#0d1a1c") },
    jade: { value: new T.Color("#5fae90") },
    lamp: { value: new T.Vector3() },
    paper: { value: new T.Color("#efe7d2") },
    power: { value: 0 },
    seed: { value: 0 },
  };

  const object = new T.Mesh(
    box,
    glow({
      defines: { STEPS: stage.low ? 16 : 24 },
      fragmentShader: FRAGMENT,
      side: T.BackSide,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 5;
  let ending = false;
  let size = 1;

  return {
    object,
    end: () => {
      ending = true;
    },
    move: (at: T.Vector3, way: T.Vector3) => {
      object.position.copy(at);
      object.quaternion.setFromUnitVectors(front, way);
      own.lamp.value.copy(stage.sun).applyQuaternion(facing.copy(object.quaternion).invert());
    },
    start: (scale: number) => {
      ending = false;
      size = scale;
      own.age.value = 0;
      own.power.value = 0;
      own.seed.value = Math.random();
    },
    update: (dt: number) => {
      own.age.value += dt;
      own.power.value = T.MathUtils.damp(own.power.value, ending ? 0 : 1, ending ? 26 : 34, dt);
      object.scale.setScalar(
        size * (1 - 0.68 * Math.exp(-own.age.value * 17)) * (ending ? 1.12 : 1),
      );

      return !ending || own.power.value > 0.03;
    },
  };
};

/** An open hand of wind, drawn in ink, that flies palm first. Held: `move(at, way)` and `end()`. */
export const palm = (stage: Stage, size: number) => {
  const one = stage.take("ren-palm", make);
  one.start(size);

  return one;
};
