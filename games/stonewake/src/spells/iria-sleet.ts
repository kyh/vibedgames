import * as T from "three";
import { glow } from "../fx/glow.ts";
import { card } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";
import { cloudWall } from "./iria-storm.ts";

const VERTEX = `
uniform vec3 place;
uniform float radius,run,fade,gust,now;
uniform sampler2D noise;
attribute vec4 dice;
varying vec2 vAt;
varying vec2 vTone;
void main(){
  // Each runs round the circle with the storm, from the hem to above a fighter's head.
  float r=radius*(.16+.8*sqrt(dice.x)),big=raise(fract(dice.w*7.31),1.7);
  float trip=fract(dice.y*3.7+run*(.05+.04*dice.w)),turn_=dice.y*6.28318+run*(.75+.5*dice.w)/max(r,1.5);
  vec3 from=vec3(cos(turn_),0.,sin(turn_)),dir=normalize(vec3(-from.z,-.1+.14*sin(dice.x*40.),from.x));
  float high=.08+3.5*raise(dice.z,mix(2.4,1.,r/radius))+.12*sin(now*9.+dice.x*40.);
  vec3 at=place+from*r+vec3(0.,high,0.);
  float long_=(.14+.6*raise(fract(dice.w*3.7),2.))*(.65+.6*gust)*mix(1.,.5,big),wide=.007+.01*dice.y+.05*big;
  vec4 view=viewMatrix*vec4(at,1.);
  vec3 run_=(viewMatrix*vec4(dir,0.)).xyz;
  vec3 turn=normalize(cross(run_,view.xyz)+1e-6);
  view.xyz+=run_*position.x*long_+turn*position.y*max(wide,-view.z*.0011);
  float rim=ramp(0.,.12,trip)*(1.-ramp(.88,1.,trip));
  // Thick over the floor and over their heads, thin where the fighters' bodies are.
  rim*=1.-.62*ramp(.35,.7,high)*(1.-ramp(1.7,2.1,high));
  rim*=1.-.8*ramp(1.6,3.3,high);
  // It comes in squalls.
  float squall=textureLod(noise,vec2(dice.y*.9-run*.012,r*.05+high*.04),1.).r;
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
  };

  const flakes = new T.Mesh(
    geometry,
    glow({
      fragmentShader: FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  flakes.frustumCulled = false;
  flakes.renderOrder = 6;
  const object = new T.Group();
  object.add(cloudWall(stage, own), flakes);
  let blowing = false;

  return {
    object,
    end: () => {
      blowing = false;
    },
    gust: () => {
      own.gust.value = 1;
    },
    start: (at: T.Vector3, radius: number) => {
      own.place.value.copy(at);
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

/** A storm that turns round a circle: sleet inside a wall of cloud. Held: `gust` at each bite, then `end`. */
export const sleet = (stage: Stage, at: T.Vector3, radius: number) => {
  const one = stage.take("iria sleet", make);
  one.start(at, radius);

  return one;
};
