import * as T from "three";
import { glow } from "../fx/glow.ts";
import type { Stage } from "../fx/types.ts";
import { bone, dusk } from "./nyx-ink.ts";

const LONG = 2.3;

const lanceForm = () => {
  const geometry = new T.CylinderGeometry(1, 1, 1, 6, 14);
  geometry.rotateX(Math.PI / 2);
  const position = geometry.getAttribute("position");

  for (let i = 0; i < position.count; i += 1) {
    const s = position.getZ(i) + 0.5;
    const head = s > 0.72 ? ((1 - s) / 0.28) ** 0.8 * 1.5 : 0;
    const wide = 0.085 * Math.max(head, s < 0.72 ? 0.18 + 0.75 * s : 0);
    position.setXYZ(i, position.getX(i) * wide, position.getY(i) * wide * 0.8, (s - 0.85) * LONG);
  }

  return geometry;
};

const VERTEX = `
varying vec3 vAt,vEye;
void main(){
  vAt=position;
  vec4 view=modelViewMatrix*vec4(position,1.);
  // Never thinner than a few pixels, so it holds together across the arena.
  float pixel=-view.z*.0026;
  vec3 out_=mat3(modelViewMatrix)*vec3(position.xy,0.);
  view.xyz+=normalize(out_+vec3(1e-6))*max(pixel-length(out_),0.)*step(1e-4,length(position.xy));
  vEye=view.xyz;
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform vec3 pale,murk;
uniform float gone,now;
varying vec3 vAt,vEye;
void main(){
  float n=texture2D(noise,vec2(vAt.z*.4-now*2.5,atan(vAt.y,vAt.x)*.3)).g;
  float s=vAt.z/2.3+.85;
  if(n*.5+s*.6+.08<gone*1.3)discard;
  vec3 facing=normalize(cross(dFdx(vEye),dFdy(vEye)));
  float top=ramp(.72,.98,dot(facing,normalize((viewMatrix*vec4(.15,1.,.1,0.)).xyz)));
  float rim=raise(1.-abs(dot(facing,normalize(vEye))),3.);
  // Black all through; the light only runs along its back and out at the point.
  vec3 light=vec3(.004,.003,.008)+mix(murk*.45,pale,ramp(.35,.95,s))*(top*.8+rim*.6)*(.2+.8*s*s);
  light+=pale*ramp(.9,1.,s)*1.1;
  gl_FragColor=vec4(light,1.);
}`;

const forward = new T.Vector3(0, 0, 1);

const make = (stage: Stage) => {
  const own = {
    gone: { value: 0 },
    murk: { value: new T.Color(dusk) },
    pale: { value: new T.Color(bone) },
  };

  const object = new T.Mesh(
    lanceForm(),
    glow({
      fragmentShader: FRAGMENT,
      side: T.FrontSide,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  object.material.depthWrite = true;
  object.frustumCulled = false;
  object.renderOrder = 6;
  let ending = false;

  return {
    object,
    start: () => {
      ending = false;
      own.gone.value = 0;
      object.scale.set(1, 1, 0.2);
    },
    move: (at: T.Vector3, way: T.Vector3, age: number) => {
      object.position.copy(at);
      object.quaternion.setFromUnitVectors(forward, way);
      object.scale.z = Math.min(1, 0.2 + age * 14);
    },
    end: () => {
      ending = true;
    },
    update: (dt: number) => {
      if (ending) {
        own.gone.value += dt / 0.2;
      }

      return own.gone.value < 1;
    },
  };
};

/** A thin black lance: `move` it every frame, then `end` it. */
export const lanceBody = (stage: Stage) => {
  const one = stage.take("nyx lance", make);
  one.start();

  return one;
};
