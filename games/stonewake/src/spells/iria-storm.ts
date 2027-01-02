import * as T from "three";
import { glow } from "../fx/glow.ts";
import { card } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform vec3 place,eye,sun;
uniform float radius,run,fade,gust,tall,now;
uniform sampler2D noise;
attribute vec4 dice;
varying vec2 vAt;
varying vec3 vTone; // cover, seed, side of the storm turned to the sun
varying float vHigh,vTop;
void main(){
  float up=dice.z,seed=fract(dice.w*7.3),size=(.72+.5*dice.w)*mix(1.12,.8,up);
  // Banks of cloud that turn round the circle, the upper ones a little faster.
  float turn=dice.x*6.28318+run*(.075+.03*up);
  float out_=radius*(.8+.1*up+.08*sin(now*1.7+dice.y*30.))-size*.35;
  vec3 from=vec3(cos(turn),0.,sin(turn));
  // Three or four heads of cloud stand over the rest, and travel round with it.
  float head=textureLod(noise,vec2(cos(dice.x*6.28318),sin(dice.x*6.28318))*.11+now*.012,2.).g;
  vTop=tall*mix(.62,1.25,ramp(.36,.62,head));
  float y=.25+(vTop-.6)*up*mix(.35,1.,fade)+.14*sin(now*2.3+dice.x*50.);
  vec3 at=place+from*out_+vec3(0.,y,0.);
  // It stands behind the fighters. What is between them and the eye is a low hem and a few rags.
  vec3 near=eye-place;
  float off=length(near.xz),toward=dot(from.xz,near.xz/max(off,.01));
  float before=ramp(-.25,.35,toward)*ramp(radius*.35,radius*.9,off);
  float bank=ramp(.2,.62,textureLod(noise,vec2(dice.x*.9+now*.02,up*.25),2.).g+.18*gust);
  vec4 view=viewMatrix*vec4(at,1.);
  float c=cos(seed*6.3+now*.5),s=sin(seed*6.3+now*.5);
  vec2 flat_=position.xy*size*vec2(1.28,.92);
  view.xy+=flat_;
  vAt=mat2(c,-s,s,c)*position.xy;
  vHigh=y+flat_.y*.9;
  vTone=vec3(fade*mix(.72,1.,bank)*mix(1.,.1*(1.-ramp(.0,.45,up))+.03,before)*ramp(1.,3.2,-view.z),seed,dot(from,normalize(vec3(sun.x,0.,sun.z))));
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform vec3 sunlight,sky,sun;
uniform float now,tall;
varying vec2 vAt;
varying vec3 vTone;
varying float vHigh,vTop;
float cloud(vec2 p){
  vec2 q=p*.17+vec2(vTone.y*5.3,vTone.y*2.9);
  return texture2D(noise,q).g*.6+texture2D(noise,q*2.9+vec2(now*.04,0.)).g*.4;
}
void main(){
  float r=length(vAt);
  if(r>1.)discard;
  float n=cloud(vAt);
  float body=ramp(.02,.5,(1.-r)*1.2+(n-.58)*1.9);
  vec2 slope=vec2(cloud(vAt+vec2(.1,0.))-n,cloud(vAt+vec2(0.,.1))-n)*4.5;
  vec3 lamp=normalize((viewMatrix*vec4(sun,0.)).xyz);
  float lit=dot(normalize(vec3(vAt-slope,sqrt(max(1.-r*r,0.))*.8+.2)),lamp);
  // One flank of the whole storm takes the sun; the other is a wet slate blue.
  float day=ramp(-.35,.8,lit*.55+vTone.z*.62+.3*(vHigh/vTop-.5)-.35*(1.-n)+.1);
  vec3 light=mix(vec3(.035,.07,.12)*(sky+.35)*(.5+.9*n),vec3(.72,.84,.95)*(sunlight*.62+sky*.6)*(.5+.8*n),day);
  float alpha=body*vTone.x*ramp(.0,.45,vHigh)*(1.-ramp(vTop*.8,vTop*1.15,vHigh+(n-.5)*1.5))*.9;
  if(alpha<.006)discard;
  gl_FragColor=vec4(light*alpha,alpha);
}`;

/** The body of a storm: torn cloud that turns round a circle, taller than a fighter, bright on one flank. */
export const cloudWall = (stage: Stage, shared: Record<string, T.IUniform>) => {
  const many = stage.low ? 40 : 96;
  const dice = new Float32Array(many * 4);

  for (let i = 0; i < many; i += 1) {
    dice.set([(i * 0.618) % 1, Math.random(), (i + Math.random()) / many, Math.random()], i * 4);
  }

  const puff = card();
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(puff.index);
  geometry.setAttribute("position", puff.getAttribute("position"));
  geometry.setAttribute("dice", new T.InstancedBufferAttribute(dice, 4));
  geometry.instanceCount = many;

  const object = new T.Mesh(
    geometry,
    glow({
      fragmentShader: FRAGMENT,
      uniforms: { ...stage.uniforms, ...shared, tall: { value: 3.7 } },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 4;

  return object;
};
