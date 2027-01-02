import * as T from "three";
import { solid, STONE } from "../fx/solid.ts";
import { shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const DROPS = 0.15;

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // x z turn birth | length depth thick peak | rest falls hold seed | color heat
varying vec3 vRest,vBox;
varying vec4 vRim,vCut;
vec3 place(){
  float t=now-a0.w,seed=a2.w,deep=a1.y;
  float fell=clamp((t-a2.y)/DROPS,0.,1.),after=max(t-a2.y-DROPS,0.);
  float sink=clamp((t-a2.z)/.6,0.,1.);
  // Flung up about its far edge, dropped again, and it knocks once on the stone.
  float angle=mix(a1.w*ramp(0.,.075,t),a2.x,fell*fell)+a2.x*.45*exp(-after*13.)*abs(sin(after*22.))*step(1.,fell);
  angle*=1.-ramp(0.,.8,sink);
  // Cut straight, but never square.
  float x=position.x*a1.x*(1.-.3*rnd(seed,2.)*position.z)+(rnd(seed,3.)-.5)*.45*deep*position.z;
  float in_=deep*(1.-position.z)+(rnd(seed,5.)-.5)*.34*a1.x*position.x*(1.-position.z);
  float y=position.y*a1.z;
  vec2 out_=vec2(cos(a0.z),sin(a0.z)),side=vec2(-out_.y,out_.x);
  vec2 flat_=a0.xy+out_*(deep-in_)+side*x;
  vRest=vec3(flat_.x,y,flat_.y);
  vBox=vec3(position.x*a1.x,y,position.z*deep);
  vCut=vec4(a1.x,deep,uv.x,t);
  vRim=vec4(a3.rgb,a3.w*(.3+.7*exp(-max(t,0.)*2.2))*(1.-sink));
  float c=cos(angle),s=sin(angle);
  vec2 foot=a0.xy+out_*(deep-in_*c+y*s)+side*x;
  return t<0.||sink>=1.?vec3(a0.x,-9.,a0.y):vec3(foot.x,in_*s+y*c-.006-sink*sink*(a1.z+.04),foot.y);
}
`.replaceAll("DROPS", DROPS.toFixed(2));

const HEAD = `
uniform sampler2D noise;
uniform vec3 floorRaw;
varying vec3 vRest,vBox;
varying vec4 vRim,vCut;
${STONE}`;

const PAINT = `
vec3 way=normalize(cross(dFdx(vRest),dFdy(vRest)));
vec4 a=threefold(noise,vRest*.6,way),b=threefold(noise,vRest*2.3+.3,way);
float top=step(.5,vCut.z);
// The cut went through like a blade: dark, smooth and a little wet, with fine lines along it.
float line=texture2D(noise,vec2((vRest.x+vRest.z)*.12,vRest.y*2.6)).a;
vec3 cut=mix(vec3(.05,.065,.08),floorRaw*.3,.22)*(.55+.6*line+.4*b.g);
vec3 face=paving(vRest.xz)*(.72+.5*(a.g*.5+b.r*.5));
float edge=min(min((.5-abs(vBox.x/vCut.x))*vCut.x,vBox.z),vCut.y-vBox.z);
face=mix(face,vec3(.62,.64,.66),ramp(.022,.006,edge)*.6);
diffuseColor.rgb=mix(cut,face,top);
roughnessFactor=mix(.38,.93,top);
// The rim of the rift still burns along the edge that was cut.
float rim=mix(exp(vBox.y*34.)+exp(vBox.y*9.)*.07,exp(-vBox.z*40.)+exp(-vBox.z*8.)*.05,top);
totalEmissiveRadiance+=mix(vRim.rgb,vec3(1.),.25*rim)*rim*vRim.a;
`;

const block = () => {
  const form = new T.BoxGeometry(1, 1, 1).toNonIndexed();
  form.translate(0, -0.5, 0.5);
  const up = form.getAttribute("normal");
  const mark: number[] = [];

  for (let i = 0; i < up.count; i += 1) {
    mark.push(up.getY(i) > 0.5 ? 1 : 0, 0);
  }

  return new T.BufferGeometry()
    .setAttribute("position", form.getAttribute("position"))
    .setAttribute("uv", new T.Float32BufferAttribute(mark, 2));
};

const system = (stage: Stage) =>
  shareSwarm(stage, "cael-plates", ({ floor, low, uniforms }) => ({
    ...solid({
      head: `${floor.paint}\n${HEAD}`,
      paint: PAINT,
      uniforms: {
        ...floor.uniforms,
        floorRaw: { value: floor.raw },
        noise: uniforms.noise,
        now: uniforms.now,
      },
      vertex: VERTEX,
    }),
    capacity: low ? 90 : 240,
    form: block(),
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface Plate {
  /** The middle of the edge that rises. */
  x: number;
  z: number;
  /** Angle on the ground from that edge to its hinge. */
  turn: number;
  /** Metres along the rising edge, and from there to the hinge. */
  length: number;
  deep: number;
  thick: number;
  /** Radians it is flung up. It settles below the knee by itself. */
  peak: number;
  /** Seconds after birth that it drops back. */
  falls: number;
  /** Seconds it lies there. */
  hold: number;
  color: T.ColorRepresentation;
  /** How much its cut edge glows. */
  heat: number;
  delay: number;
}

const KNEE = 0.3;
const tone = new T.Color();

/** A piece of the floor cut clean out: it is flung open like a hatch, drops back and heals. */
export const plate = (stage: Stage, one: Plate) => {
  if (Math.hypot(one.x, one.z) > stage.ground.value - one.deep * 0.6) {
    return;
  }

  const swarm = system(stage);
  const birth = stage.now + one.delay;
  const rest = Math.asin(Math.min(0.5, (KNEE * (0.55 + 0.45 * Math.random())) / one.deep));
  tone.set(one.color);
  const at = swarm.claim(birth + one.hold + 0.6);
  swarm.put(at, 0, one.x, one.z, one.turn, birth);
  swarm.put(at, 1, one.length, one.deep, one.thick, one.peak);
  swarm.put(at, 2, rest, one.falls, one.hold, Math.random());
  swarm.put(at, 3, tone.r, tone.g, tone.b, one.heat);
};
