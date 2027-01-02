import * as T from "three";
import { glow } from "../fx/glow.ts";
import { strip } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const LASTS = 0.72;

const VERTEX = `
uniform float age,arc,reach_,turn;
uniform vec3 begin_;
varying vec2 vAt;
varying float vFar,vNear;
void main(){
  float v=position.y*.5+.5,x=position.x*2.-1.;
  float run=1.-exp(-age*9.);
  float far=(reach_-.72)*min(run*1.04,1.);
  float tall=(.6+2.2*run)*(1.-.62*ramp(.72,1.02,run*1.04))*(1.-.22*x*x)*(.9+.1*sin(x*17.+age*9.));
  // A wall of pressed air that leans into its way and breaks over at the crest, like surf.
  float lean=(.55*v*v-.75*(1.-v)*(1.-v))*(.4+run);
  float r=max(far+lean-.35,.2)*(1.-.05*x*x);
  float angle=turn+x*arc;
  vec3 at=begin_+vec3(cos(angle)*r,v*tall+.03,sin(angle)*r);
  vAt=vec2(x,v);
  vFar=r*arc;
  vec4 view=viewMatrix*vec4(at,1.);
  vNear=ramp(.8,2.4,-view.z);
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float age,seed;
uniform vec3 ink,paper,thunder,sunlight,sky;
varying vec2 vAt;
varying float vFar,vNear;
void main(){
  float life=age/${LASTS.toFixed(2)};
  float u=vAt.x*vFar;
  // Long strokes that follow the wave, and fingers of foam where it breaks over.
  float roll=vAt.y*1.1-age*1.3;
  float broad=texture2D(noise,vec2(u*.045+seed,roll*.34)).r;
  float hair=texture2D(noise,vec2(u*.05+seed,roll*.62)).b;
  float fine=texture2D(noise,vec2(u*.11-seed,roll*1.5)).b;
  float claw=texture2D(noise,vec2(u*.42+seed,vAt.y*.22-age*.3)).b;
  float crest=ramp(.55,.95,vAt.y);
  float top=1.-ramp(.74,1.,vAt.y+(.55-claw)*.5);
  float stroke=hair*.5+fine*.3+broad*.4;
  float body=ramp(.12+life*.72,.34+life*.72,stroke+.25*crest);
  float ends=ramp(1.,.86,abs(vAt.x)+(broad-.5)*.2)*ramp(0.,.08,vAt.y)*top;
  float wet=ramp(.5,.6,hair*.55+broad*.5)*(1.-crest*.75);
  vec3 tone=mix(paper,ink,wet*.95)*(sunlight*.55+sky*.5);
  tone=mix(tone,ink*.6,ramp(.16,.03,top)*crest);
  float hot=exp(-age*15.)*crest;
  float alpha=clamp(body*ends*(.7+.3*wet+.3*crest)*(1.-ramp(.5,1.,life)),0.,.94)*vNear;
  vec3 light=tone*alpha+thunder*hot*ends*body*1.1*vNear;
  if(alpha+light.r<.005)discard;
  gl_FragColor=vec4(light,alpha);
}`;

const wall = strip(56, 10);

const make = (stage: Stage) => {
  const own = {
    age: { value: 0 },
    arc: { value: 0.78 },
    begin_: { value: new T.Vector3() },
    ink: { value: new T.Color("#0d1a1c") },
    paper: { value: new T.Color("#ece4d0") },
    reach_: { value: 6.5 },
    seed: { value: 0 },
    thunder: { value: new T.Color("#fff0b8") },
    turn: { value: 0 },
  };

  const object = new T.Mesh(
    wall,
    glow({
      fragmentShader: FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 5;

  return {
    object,
    start: (at: T.Vector3, way: T.Vector3, reach: number, arc: number) => {
      own.age.value = 0;
      own.arc.value = arc;
      own.begin_.value.copy(at).setY(0);
      own.reach_.value = reach;
      own.seed.value = Math.random();
      own.turn.value = Math.atan2(way.z, way.x);
    },
    update: (dt: number) => {
      own.age.value += dt;

      return own.age.value < LASTS;
    },
  };
};

/** The pressure of a clap: a wall of air that runs out through a cone and breaks over at its rim. */
export const front = (stage: Stage, at: T.Vector3, way: T.Vector3, reach: number, arc: number) => {
  stage.take("ren-front", make).start(at, way, reach, arc);
};
