import * as T from "three";
import { glow } from "./glow.ts";
import { strip } from "./swarm.ts";
import type { Body, Stage } from "./types.ts";

const POINTS = 28;

const VERTEX = `
uniform vec4 spots[POINTS]; // place, second
uniform float now,width,life,used;
varying vec2 vAt;
varying float vAge,vNear;
vec4 spot(float i){return spots[int(clamp(i,0.,used-1.))];}
void main(){
  float i=position.x*(used-1.);
  vec4 here=mix(spot(floor(i)),spot(ceil(i)),fract(i));
  vec3 way=spot(floor(i)+1.).xyz-spot(floor(i)-1.).xyz;
  vec4 view=viewMatrix*vec4(here.xyz,1.);
  vec3 side=normalize(cross((viewMatrix*vec4(way,0.)).xyz,view.xyz)+vec3(1e-6));
  vAge=clamp((now-here.w)/life,0.,1.);
  view.xyz+=side*position.y*width*(1.-vAge*.75)*ramp(0.,.12,1.-position.x+.03);
  vAt=position.xy;
  vNear=ramp(.5,1.5,-view.z);
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float now,hot,solid,seed;
uniform vec3 color;
varying vec2 vAt;
varying float vAge,vNear;
void main(){
  float across=abs(vAt.y);
  float hair=texture2D(noise,vec2(vAge*.3-now*.6+seed,vAt.y*.15+seed)).b;
  float body=texture2D(noise,vec2(vAge*.5-now*.35+seed,vAt.y*.07)).r;
  float torn=ramp(vAge*1.05-.3,vAge*1.05+.2,hair*.45+body*.45+(1.-across)*.3);
  float ink=torn*(1.-ramp(.5,1.,across))*(1.-vAge)*vNear;
  float core=raise(1.-across,3.)*raise(1.-vAge,2.5)*hot;
  float alpha=clamp(ink*solid,0.,1.);
  vec3 light=color*alpha+mix(color,vec3(1.),.55)*core*ink*1.5;
  if(alpha+core*ink<.004)discard;
  gl_FragColor=vec4(light,alpha);
}`;

const ribbon = strip(POINTS * 2);

const make = (stage: Stage) => {
  const spots = Array.from({ length: POINTS }, () => new T.Vector4());

  const own = {
    color: { value: new T.Color() },
    hot: { value: 0 },
    life: { value: 0.3 },
    seed: { value: 0 },
    solid: { value: 0.7 },
    spots: { value: spots },
    used: { value: 0 },
    width: { value: 0.1 },
  };

  const object = new T.Mesh(
    ribbon,
    glow({
      defines: { POINTS },
      fragmentShader: FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 5;
  const place = new T.Vector3();
  let follow: ((out: T.Vector3) => T.Vector3) | undefined;
  let left = 0;
  let used = 0;

  const push = (at: T.Vector3) => {
    const [head, last] = [spots[used - 1], spots[used - 2]];

    if (head && last) {
      const gap = Math.hypot(head.x - last.x, head.y - last.y, head.z - last.z);

      if (gap < own.width.value * 0.35) {
        head.set(at.x, at.y, at.z, stage.now);

        return;
      }
    }

    if (used === POINTS) {
      const first = spots.shift();

      if (first) {
        spots.push(first);
      }

      used -= 1;
    }

    spots[used]?.set(at.x, at.y, at.z, stage.now);
    used += 1;
  };

  return {
    object,
    push,
    end: () => {
      left = 0;
      follow = undefined;
    },
    start: (options: TrailOptions) => {
      const { color = "#f3e6cf", follow: source, hot = 0, life = 0.28, solid = 0.6 } = options;
      own.color.value.set(color);
      own.hot.value = hot;
      own.life.value = life;
      own.solid.value = solid;
      own.width.value = options.width ?? 0.1;
      own.seed.value = Math.random();
      used = 0;
      left = options.seconds ?? Infinity;
      follow = source;
    },
    update: (dt: number) => {
      left -= dt;

      if (left <= 0) {
        follow = undefined;
      }

      if (follow) {
        push(follow(place));
      }

      while (used > 0 && stage.now - (spots[0]?.w ?? 0) > own.life.value) {
        const first = spots.shift();

        if (first) {
          spots.push(first);
        }

        used -= 1;
      }

      own.used.value = used;
      object.visible = used > 1;

      return left > 0 || used > 0;
    },
  };
};

export interface TrailOptions {
  /** Reads the place it follows, every frame. Left out: call `push` yourself. */
  follow?: (out: T.Vector3) => T.Vector3;
  /** Seconds it follows before it dies away. Left out: until `end`. */
  seconds?: number;
  color?: T.ColorRepresentation;
  /** Half its width in metres. Default 0.1. */
  width?: number;
  /** Seconds a point of it lasts. Default 0.28. */
  life?: number;
  /** How solid, 0 to 1. Default 0.6. */
  solid?: number;
  /** A glowing core: 0 is plain air, 1 a blade of light. Default 0. */
  hot?: number;
}

/** A torn ribbon behind anything that moves. Returns `push(at)` and `end()`. */
export const trail = (stage: Stage, options: TrailOptions) => {
  const one = stage.take("trail", make);
  one.start(options);

  return one;
};

/** Air that clings to a hand for `seconds`: for every wind-up and swing. */
export const limb = (
  stage: Stage,
  body: Body,
  side: "left" | "right",
  seconds: number,
  options: Omit<TrailOptions, "follow" | "seconds"> = {},
) =>
  trail(stage, {
    life: 0.2,
    solid: 0.5,
    width: 0.09,
    ...options,
    follow: (out) => body.hand(side, out),
    seconds,
  });
