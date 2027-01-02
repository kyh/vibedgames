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
attribute vec4 a0,a1,a2,a3,a4; // origin birth | velocity life | hot size | cold gravity | drag stretch wander bounce
varying vec2 vAt;
varying vec3 vColor;
varying float vRound;
vec3 path(float t,float turn){
  float drag=max(a4.x,.01);
  float slow=(1.-exp(-drag*t))/drag;
  vec3 at=a0.xyz+a1.xyz*slow;
  at.y-=a3.w*(t-slow)/drag;
  at+=a4.z*vec3(sin(t*2.3+turn),.4*sin(t*3.1+turn*2.),cos(t*1.9+turn*3.))*min(t,1.5);
  if(at.y<.02&&a4.w>0.)at.y=.02+(.02-at.y)*a4.w*exp(-t*1.4);
  return at;
}
void main(){
  float t=now-a0.w,life=t/a1.w;
  float turn=fract(a0.w*7.31+a2.w*371.+a1.x*3.7)*40.;
  bool dead=life<0.||life>=1.;
  vec4 head=viewMatrix*vec4(path(max(t,0.),turn),1.);
  vec4 tail=viewMatrix*vec4(path(max(t-max(a4.y,.001),0.),turn),1.);
  float pixel=-head.z*.0011;
  float real=a2.w*(1.-life*life*.7);
  float width=max(real,pixel);
  vec2 along=head.xy-tail.xy;
  float run=length(along);
  vec2 dir=run>1e-5?along/run:vec2(1.,0.);
  bool long_=a4.y>0.;
  float reach=long_?run*.5+width:width;
  vec3 mid=long_?mix(head.xyz,tail.xyz,.5):head.xyz;
  mid.xy+=dir*position.x*reach+vec2(-dir.y,dir.x)*position.y*width;
  vAt=position.xy;
  vRound=long_?min(width/reach,.999):1.;
  float flicker=.78+.22*sin(now*60.+turn*9.);
  float fade=(1.-ramp(.6,1.,life))*flicker*min(1.,real/width+.35);
  // Nothing so close that it covers the picture.
  fade*=ramp(.35,1.3,-head.z);
  vColor=mix(a2.rgb,a3.rgb,pow(clamp(life,0.,1.),.55))*fade;
  gl_Position=dead?vec4(2.,2.,2.,1.):projectionMatrix*vec4(mid,1.);
}`;

const FRAGMENT = `
varying vec2 vAt;
varying vec3 vColor;
varying float vRound;
void main(){
  bool long_=vRound<1.;
  float back=long_?ramp(-1.,.8,vAt.x):1.;
  float shape=long_?1.-abs(vAt.y)/max(mix(.25,1.,back),.01):1.-length(vAt);
  float core=ramp(0.,.6,shape)*mix(.25,1.,back)*(long_?1.-ramp(.8,1.,vAt.x):1.);
  if(core<.004)discard;
  // A little of it covers, so it still reads against a sunlit floor.
  gl_FragColor=vec4(vColor*core,core*.35);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "sparks", ({ low, uniforms }) => ({
    capacity: low ? 420 : 1400,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 7,
    form: card(),
    slots: ["a0", "a1", "a2", "a3", "a4"],
  }));

export interface SparksOptions extends Burst {
  color: T.ColorRepresentation;
  /** What it cools to. Default a darker, redder `color`. */
  cold?: T.ColorRepresentation;
  /** Width in metres. Default 0.008 to 0.02. */
  size?: Range;
  /** How bright it leaves: 1 is white paper in the sun. Default 2. */
  heat?: number;
  /** Metres per second squared, down. Negative rises. Default 9. */
  gravity?: number;
  /** How quickly the air stops it. Default 2. */
  drag?: number;
  /** Seconds of flight one streak covers, 0 for round motes. Default 0.035. */
  stretch?: number;
  /** Sideways drift in metres. Default 0. */
  wander?: number;
  /** Share of its fall it bounces back up. Default 0.4, 0 passes through the floor. */
  bounce?: number;
}

const from = new T.Vector3();
const way = new T.Vector3();
const hot = new T.Color();
const cold = new T.Color();
const cooled = new T.Color(0.9, 0.42, 0.3);

/** Glowing streaks that fly, fall and bounce. */
export const sparks = (stage: Stage, options: SparksOptions) => {
  const { at, bounce = 0.4, count, delay = 0, drag = 2, gravity = 9, heat = 2, life } = options;
  const { over = 0, radius = 0, size = [0.008, 0.02], spread = 1, stretch = 0.035 } = options;
  const swarm = system(stage);
  const share = (stage.low ? 0.5 : 1) * (stage.reduced ? 0.5 : 1);
  const many = Math.ceil(count * share);
  hot.set(options.color).multiplyScalar(heat);
  cold.set(options.cold ?? options.color);

  if (options.cold === undefined) {
    cold.multiply(cooled);
  }

  for (let i = 0; i < many; i += 1) {
    const birth = stage.now + delay + (over * i) / many;
    const lasts = pick(life);
    from.copy(scatter()).multiplyScalar(radius).add(at);
    throwAlong(way, options.way, spread).multiplyScalar(pick(options.speed));
    const one = swarm.claim(birth + lasts);
    swarm.put(one, 0, from.x, Math.max(from.y, 0.02), from.z, birth);
    swarm.put(one, 1, way.x, way.y, way.z, lasts);
    swarm.put(one, 2, hot.r, hot.g, hot.b, pick(size));
    swarm.put(one, 3, cold.r, cold.g, cold.b, gravity);
    swarm.put(one, 4, drag, stretch, options.wander ?? 0, bounce);
  }
};

/** Glowing bits that drift up and wander as they cool. */
export const embers = (stage: Stage, options: SparksOptions) => {
  sparks(stage, {
    bounce: 0,
    drag: 1.4,
    gravity: -0.7,
    heat: 1.5,
    size: [0.008, 0.024],
    stretch: 0,
    wander: 0.22,
    ...options,
  });
};
