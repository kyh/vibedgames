import * as T from "three";
import { glow } from "../fx/glow.ts";
import { card } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform vec3 place,wind;
uniform float radius,run,fade,gust,now;
uniform sampler2D noise;
attribute vec4 dice;
varying vec2 vAt;
varying vec2 vTone;
void main(){
  float across=(dice.x*2.-1.)*.97,half_=sqrt(1.-across*across)*radius;
  float fast=.75+.5*dice.w,trip=fract(dice.y+run*fast/(2.*radius));
  // Each crosses the circle from rim to rim, low and nearly flat, and never leaves it.
  float along=mix(-half_,half_,trip),big=raise(fract(dice.w*7.31),1.7);
  float high=(.08+3.3*raise(dice.z,2.1))*(1.-.3*trip)+.12*sin(now*9.+dice.x*40.);
  vec3 side=vec3(-wind.z,0.,wind.x);
  vec3 at=place+wind*along+side*across*radius+vec3(0.,high,0.);
  vec3 dir=normalize(wind-vec3(0.,.1+.12*dice.z,0.));
  float long_=(.14+.6*raise(fract(dice.w*3.7),2.))*(.65+.6*gust)*mix(1.,.5,big),wide=.007+.01*dice.y+.05*big;
  vec4 view=viewMatrix*vec4(at,1.);
  vec3 run_=(viewMatrix*vec4(dir,0.)).xyz;
  vec3 turn=normalize(cross(run_,view.xyz)+1e-6);
  view.xyz+=run_*position.x*long_+turn*position.y*max(wide,-view.z*.0011);
  float rim=ramp(0.,.12,trip)*(1.-ramp(.88,1.,trip));
  // Thick over the floor and over their heads, thin where the fighters' bodies are.
  rim*=1.-.62*ramp(.35,.7,high)*(1.-ramp(1.7,2.1,high));
  // It comes in squalls that cross the circle with the wind.
  float squall=textureLod(noise,vec2(dot(at,wind)-run*.9,dot(at,side)*1.4+high*.8)*.055,1.).r;
  rim*=mix(ramp(.42,.62,squall),1.,.04+.34*gust);
  vTone=vec2(fade*rim*ramp(1.2,3.,-view.z),big);
  vAt=position.xy;
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform vec3 sunlight,sky;
varying vec2 vAt;
varying vec2 vTone;
void main(){
  float body=1.-raise(abs(vAt.y),2.),tail=mix(ramp(-1.,.7,vAt.x),ramp(-1.,-.1,vAt.x),vTone.y)*(1.-ramp(.55,1.,vAt.x));
  float a=body*tail*vTone.x*.85;
  if(a<.01)discard;
  vec3 ice=vec3(.62,.82,1.)*(sky*.8+sunlight*.55+.25);
  gl_FragColor=vec4(ice*a,a);
}`;

const make = (stage: Stage) => {
  const many = stage.low ? 220 : 720;
  const dice = new Float32Array(many * 4);

  for (let i = 0; i < dice.length; i += 1) {
    dice[i] = Math.random();
  }

  const flake = card();
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(flake.index);
  geometry.setAttribute("position", flake.getAttribute("position"));
  geometry.setAttribute("dice", new T.InstancedBufferAttribute(dice, 4));
  geometry.instanceCount = many;

  const own = {
    fade: { value: 0 },
    gust: { value: 0 },
    place: { value: new T.Vector3() },
    radius: { value: 4 },
    run: { value: 0 },
    wind: { value: new T.Vector3(1, 0, 0) },
  };

  const object = new T.Mesh(
    geometry,
    glow({
      fragmentShader: FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 6;
  let blowing = false;

  return {
    object,
    end: () => {
      blowing = false;
    },
    gust: () => {
      own.gust.value = 1;
    },
    start: (at: T.Vector3, wind: T.Vector3, radius: number) => {
      own.place.value.copy(at);
      own.wind.value.copy(wind);
      own.radius.value = radius;
      own.fade.value = 0;
      own.gust.value = 0;
      own.run.value = 0;
      blowing = true;
    },
    update: (dt: number) => {
      const calm = stage.reduced ? 0.5 : 1;
      own.gust.value *= Math.exp(-dt * 5);
      own.run.value += dt * (13 + 15 * own.gust.value) * calm;
      const change = blowing ? dt * 4 : -dt * 2.4;
      own.fade.value = T.MathUtils.clamp(own.fade.value + change, 0, 1);

      return blowing || own.fade.value > 0;
    },
  };
};

/** Sleet driven sideways through a circle. Held: `gust` at each bite, then `end`. */
export const sleet = (stage: Stage, at: T.Vector3, wind: T.Vector3, radius: number) => {
  const one = stage.take("iria sleet", make);
  one.start(at, wind, radius);

  return one;
};
