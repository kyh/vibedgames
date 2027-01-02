import * as T from "three";
import { glow } from "./glow.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float size,tail;
varying vec3 vAt,vNormal_,vEye;
varying float vBack;
void main(){
  vec3 at=position;
  // Drawn out behind it into a tail.
  float back=max(-at.z,0.);
  at.z-=back*tail;
  at.xy*=1.-.5*back*min(tail,1.);
  vAt=at;
  vBack=back;
  vec4 view=modelViewMatrix*vec4(at*size,1.);
  vNormal_=normalize(mat3(modelViewMatrix)*normalize(position));
  vEye=normalize(-view.xyz);
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float now,seed,power,dark;
uniform vec3 color;
varying vec3 vAt,vNormal_,vEye;
varying float vBack;
void main(){
  float face=abs(dot(normalize(vNormal_),normalize(vEye)));
  vec2 q=vec2(atan(vAt.y,vAt.x)*.318,vAt.z*.32+now*1.3+seed);
  float flow=texture2D(noise,q*vec2(1.,.5)).b*.55+texture2D(noise,q*vec2(2.,1.1)+.3).g*.45;
  float torn=ramp(vBack*.95-.35,vBack*.95+.2,flow+.18);
  float rim=raise(1.-face,1.6);
  float heart=ramp(.45,1.,face+(flow-.5)*.45)*(1.-vBack);
  vec3 hot=mix(color,vec3(1.,.97,.9),.8);
  vec3 bright=hot*heart*1.35+color*(.35+.9*flow*flow+.5*rim);
  // A dark one holds no light inside and wears all of it on its edge.
  vec3 black=color*(.04+1.25*raise(1.-face,2.4)+.35*flow*flow*(1.-heart));
  vec3 light=mix(bright,black,dark);
  float alpha=torn*ramp(0.,.3,face+.1)*power;
  if(alpha<.01)discard;
  gl_FragColor=vec4(light*alpha,alpha*mix(.85,.97,dark));
}`;

const HALO = `
uniform vec3 color;
uniform float power,dark;
varying vec2 vAt;
void main(){
  float r=length(vAt);
  float glow_=raise(max(1.-r,0.),3.)*.5*power*mix(1.,ramp(.24,.34,r)*1.6,dark);
  if(glow_<.004)discard;
  gl_FragColor=vec4(color*glow_,glow_*.25);
}`;

const HALO_VERTEX = `
uniform float size;
varying vec2 vAt;
void main(){
  vec4 view=modelViewMatrix*vec4(0.,0.,0.,1.);
  view.xy+=position.xy*size*3.2;
  vAt=position.xy;
  gl_Position=projectionMatrix*view;
}`;

const ball = new T.SphereGeometry(1, 20, 14);
const halo = new T.PlaneGeometry(2, 2);
const forward = new T.Vector3(0, 0, 1);

export interface OrbOptions {
  color: T.ColorRepresentation;
  /** Radius in metres. */
  size: number;
  /** How far it is drawn out behind, in radii. Default 1.5; 0 for a ball in the hand. */
  tail?: number;
  /** 1 is a dark ball that only glows at its edge. Default 0. */
  dark?: number;
  /** Light it throws around it, in candela. Default 5. */
  light?: number;
}

const make = (stage: Stage) => {
  const own = {
    color: { value: new T.Color() },
    dark: { value: 0 },
    power: { value: 1 },
    seed: { value: 0 },
    size: { value: 0.2 },
    tail: { value: 1.5 },
  };

  const object = new T.Group();
  const uniforms = { ...stage.uniforms, ...own };

  const body = new T.Mesh(
    ball,
    glow({ fragmentShader: FRAGMENT, side: T.FrontSide, uniforms, vertexShader: VERTEX }),
  );

  const shine = new T.Mesh(
    halo,
    glow({ fragmentShader: HALO, uniforms, vertexShader: HALO_VERTEX }),
  );

  for (const mesh of [body, shine]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    object.add(mesh);
  }

  const light = { color: own.color.value, distance: 6, intensity: 0, position: object.position };
  let wanted = 0.2;
  let bright = 5;
  let power = 0;
  let ending = false;

  return {
    object,
    move: (at: T.Vector3, way?: T.Vector3) => {
      object.position.copy(at);

      if (way) {
        object.quaternion.setFromUnitVectors(forward, way);
      }
    },
    grow: (size: number) => {
      wanted = size;
    },
    end: () => {
      ending = true;
    },
    start: (options: OrbOptions) => {
      own.color.value.set(options.color);
      own.dark.value = options.dark ?? 0;
      own.tail.value = options.tail ?? 1.5;
      own.seed.value = Math.random();
      wanted = options.size;
      bright = options.light ?? 5;
      power = 0;
      ending = false;
    },
    update: (dt: number) => {
      power = T.MathUtils.damp(power, ending ? 0 : 1, ending ? 26 : 20, dt);
      own.power.value = Math.min(1, power * 1.1);
      own.size.value = wanted * (0.5 + 0.5 * power);
      light.intensity = bright * power;
      stage.shine(light);

      return !ending || power > 0.03;
    },
  };
};

/** A glowing body for a bolt or a charge in the hand. Returns `move`, `grow` and `end`. */
export const orb = (stage: Stage, options: OrbOptions) => {
  const one = stage.take("orb", make);
  one.start(options);

  return one;
};
