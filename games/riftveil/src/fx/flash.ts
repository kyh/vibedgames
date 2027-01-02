import * as T from "three";
import { glow } from "./glow.ts";
import { card, shareSwarm } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2; // place birth | color size | way life
varying vec2 vAt;
varying vec3 vColor;
varying float vAge,vLife,vSeed,vNear;
void main(){
  float t=now-a0.w;
  vec4 view=viewMatrix*vec4(a0.xyz,1.);
  vec2 along=(viewMatrix*vec4(a2.xyz,0.)).xy;
  along=length(along)>.05?normalize(along):vec2(1.,0.);
  float away=-view.z;
  // Never more than a part of the picture, however close.
  float size=min(a1.w,away*.3);
  view.z+=min(.5,away*.3);
  view.xy+=(along*position.x+vec2(-along.y,along.x)*position.y)*size;
  vAt=position.xy;
  vColor=a1.rgb;
  vAge=t;
  vLife=t/a2.w;
  vSeed=fract(a0.w*13.7+a0.x);
  vNear=ramp(.6,2.,away);
  gl_Position=t<0.||vLife>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
varying vec2 vAt;
varying vec3 vColor;
varying float vAge,vLife,vSeed,vNear;
void main(){
  float r=length(vAt),a=atan(vAt.y,vAt.x);
  if(r>1.)discard;
  float ray=wrapped(noise,vec2(a*.47746+vSeed,.61+vSeed)).b,thin=wrapped(noise,vec2(a*1.43239,.17+vSeed)).b;
  float grow=1.-exp(-vAge*50.);
  // White for two frames, then only the color, then nothing.
  float white=1.-ramp(.02,.055,vAge);
  float far=(.16+.55*ray*ray+.22*thin)*(.55+.45*grow)*(.75+.35*abs(vAt.x)/max(r,.01));
  float star=raise(max(0.,1.-r/far),1.4);
  float heart=exp(-r*r*(34.+vLife*60.));
  float fade=raise(1.-vLife,2.2);
  vec3 hot=mix(vColor,vec3(1.,.97,.9),.85);
  vec3 light=hot*(star*1.5+heart*1.6)*white+vColor*(star*.85+heart*1.1)*fade;
  float cover=clamp((star+heart)*(white*.9+fade*.45),0.,.9);
  light*=vNear;cover*=vNear;
  if(cover+light.r+light.b<.006)discard;
  gl_FragColor=vec4(light,cover);
}`;

const system = (stage: Stage) =>
  shareSwarm(stage, "flashes", ({ uniforms }) => ({
    capacity: 24,
    material: glow({ fragmentShader: FRAGMENT, uniforms: { ...uniforms }, vertexShader: VERTEX }),
    order: 8,
    form: card(),
    slots: ["a0", "a1", "a2"],
  }));

export interface FlashOptions {
  at: T.Vector3;
  color: T.ColorRepresentation;
  /** Radius in metres to the longest spike. */
  size: number;
  /** Drawn out along this. */
  way?: T.Vector3;
  /** Seconds until the last color is gone. White lasts two frames. Default 0.14. */
  life?: number;
  delay?: number;
}

const tone = new T.Color();

/** The instant something touches: a white star for two frames that leaves its color. */
export const flash = (stage: Stage, options: FlashOptions) => {
  if (stage.reduced) {
    return;
  }

  const { at, life = 0.14, way } = options;
  const swarm = system(stage);
  const birth = stage.now + (options.delay ?? 0);
  tone.set(options.color);
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, at.x, at.y, at.z, birth);
  swarm.put(one, 1, tone.r, tone.g, tone.b, options.size);
  swarm.put(one, 2, way?.x ?? 1, way?.y ?? 0, way?.z ?? 0, life);
};

export interface FlareOptions {
  at: T.Vector3;
  color: T.ColorRepresentation;
  /** Candela: 20 lights the floor two metres away as much as the sun does. */
  intensity: number;
  /** Metres it reaches. Default 9. */
  distance?: number;
  /** Seconds it fades over. Default 0.35. */
  life?: number;
  /** Seconds it takes to come up. Default 0. */
  rise?: number;
  delay?: number;
}

const makeFlare = (stage: Stage) => {
  const glowing = { color: new T.Color(), distance: 9, intensity: 0, position: new T.Vector3() };
  let age = 0;
  let life = 0.3;
  let power = 0;
  let rise = 0;

  return {
    object: new T.Object3D(),
    start: (options: FlareOptions) => {
      glowing.color.set(options.color);
      glowing.position.copy(options.at);
      glowing.distance = options.distance ?? 9;
      age = -(options.delay ?? 0);
      life = options.life ?? 0.35;
      power = options.intensity * (stage.reduced ? 0.4 : 1);
      rise = options.rise ?? 0;
    },
    update: (dt: number) => {
      const up = rise > 0 ? Math.min(1, age / rise) : 1;
      const left = 1 - Math.max(0, age - rise) / life;

      if (age >= 0 && left > 0) {
        glowing.intensity = power * up * left * left;
        stage.shine(glowing);
      }

      age += dt;

      return left > 0;
    },
  };
};

/** Real light on the floor and the fighters around a point, which fades by itself. */
export const flare = (stage: Stage, options: FlareOptions) => {
  stage.take("flare", makeFlare).start(options);
};
