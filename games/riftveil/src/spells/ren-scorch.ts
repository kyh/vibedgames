import * as T from "three";
import { glow } from "../fx/glow.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2; // from to | birth life, half its width here and there | seed
varying vec2 vAt,vWorld;
varying vec4 vForm;
varying vec2 vTime;
void main(){
  vec2 along=a0.zw-a0.xy;
  float long_=length(along),wide=max(a1.z,a1.w)+.03;
  along/=max(long_,1e-4);
  vec2 at=vec2((position.x*.5+.5)*(long_+2.*wide)-wide,position.y*wide);
  vec2 spot=a0.xy+along*at.x+vec2(-along.y,along.x)*at.y;
  vAt=at;
  vWorld=spot;
  vForm=vec4(long_,a1.z,a1.w,a2.x);
  vTime=vec2(now-a1.x,a1.y);
  gl_Position=vTime.x<0.||vTime.x>=a1.y?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(spot.x,.03,spot.y,1.);
  gl_Position.z-=.0003*gl_Position.w;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float ground;
uniform vec3 ink,thunder;
varying vec2 vAt,vWorld;
varying vec4 vForm;
varying vec2 vTime;
void main(){
  if(length(vWorld)>ground)discard;
  float share=clamp(vAt.x/vForm.x,0.,1.);
  float off=length(vec2(vAt.x-clamp(vAt.x,0.,vForm.x),vAt.y));
  float grain=texture2D(noise,vWorld*.9+vForm.w).r,hair=texture2D(noise,vWorld*.35).b;
  float wide=mix(vForm.y,vForm.z,share)*(.55+.9*grain);
  float old=vTime.x/vTime.y;
  float body=ramp(wide,wide*.55,off)*ramp(old*1.25-.45,old*1.25-.2,hair*.7+grain*.4);
  float heat=exp(-vTime.x*9.)*ramp(wide*.5,0.,off);
  float alpha=clamp(body*.96*(1.-ramp(.8,1.,old)),0.,1.);
  if(alpha<.004)discard;
  gl_FragColor=vec4((ink*.5+thunder*heat*1.4)*alpha,alpha);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "ren-scorch", ({ low, uniforms }) => ({
    capacity: low ? 90 : 320,
    form: card(),
    material: glow({
      fragmentShader: FRAGMENT,
      uniforms: {
        ...uniforms,
        ink: { value: new T.Color("#0d1a1c") },
        thunder: { value: new T.Color("#fff0b8") },
      },
      vertexShader: VERTEX,
    }),
    order: 2,
    slots: ["a0", "a1", "a2"],
  }));

const between = (from: number, to: number) => T.MathUtils.lerp(from, to, Math.random());

export interface ScorchOptions {
  x: number;
  z: number;
  /** Radians on the ground, from x towards z. */
  turn: number;
  /** Metres it runs. Its twigs stay inside that. */
  long: number;
  /** Half its width in metres where it starts. */
  width: number;
  life: number;
  delay?: number;
}

/** What thunder leaves on a floor: one ink-black fork, burnt in from its root to its tip. */
export const scorch = (stage: Stage, options: ScorchOptions) => {
  const { delay = 0, life, long, turn, width } = options;
  const swarm = system(stage);

  const run = (x: number, z: number, way: number, reach: number, wide: number, twigs: boolean) => {
    const steps = Math.max(3, Math.round(reach / 0.55));
    let [fromX, fromZ, bend] = [x, z, 0];

    for (let i = 0; i < steps; i += 1) {
      const gone = i / steps;
      bend = bend * -0.5 + between(-0.5, 0.5);
      const toX = fromX + Math.cos(way + bend) * (reach / steps);
      const toZ = fromZ + Math.sin(way + bend) * (reach / steps);

      const birth =
        stage.now + delay + (Math.hypot(toX - options.x, toZ - options.z) / long) * 0.12;

      const one = swarm.claim(birth + life);
      swarm.put(one, 0, fromX, fromZ, toX, toZ);
      swarm.put(one, 1, birth, life, wide * (1 - gone), wide * (1 - (i + 1) / steps) + 0.006);
      swarm.put(one, 2, Math.random(), 0, 0, 0);

      if (twigs && i > 0 && Math.random() < (stage.low ? 0.3 : 0.6)) {
        const lean = between(0.45, 0.85) * (Math.random() < 0.5 ? -1 : 1);
        run(toX, toZ, way + lean, reach * (1 - gone) * 0.38, wide * (1 - gone) * 0.55, false);
      }

      fromX = toX;
      fromZ = toZ;
    }
  };

  run(options.x, options.z, turn, long, width, true);
};
