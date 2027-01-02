import * as T from "three";
import { castDuration, releaseTime } from "./casting.ts";

const release = releaseTime("magic_1h_upward", castDuration("storm"));

const vertexShader = `
uniform vec3 origin, bend;
uniform float phase, strength;
varying vec3 stroke;
varying float visibility;
vec3 arc(float t){
  float arch=4.*t*(1.-t);
  vec3 curve=bend*vec3(t-.56,1.,t-.56);
  return mix(origin,vec3(0.,.24,0.),t)+arch*curve;
}
void main(){
  float head=min(phase,1.);
  float u=uv.y*head;
  float v=2.*uv.x-1.;
  vec4 p;
  if(gl_InstanceID==1){
    p=modelViewMatrix*vec4(arc(head),1.);
    float land=smoothstep(.94,1.18,phase);
    float size=clamp(-p.z*.049,.34,.92);
    vec2 corner=uv*2.-1.;
    p.xy+=corner*size*vec2(1.+land,1.-land*.52);
    stroke=vec3(corner,1.);
  }else{
    p=modelViewMatrix*vec4(arc(u),1.);
    vec3 tangent=mat3(modelViewMatrix)*(arc(u+.004)-arc(u-.004));
    vec2 dir=tangent.xy-p.xy*tangent.z/min(-.1,p.z);
    vec2 normal=vec2(-dir.y,dir.x)/max(.0001,length(dir));
    float width=clamp(-p.z*.032,.21,.71);
    p.xy+=normal*v*width;
    stroke=vec3(phase-u,v,0.);
  }
  visibility=strength*smoothstep(1.,3.8,-p.z);
  gl_Position=projectionMatrix*p;
}`;

const fragmentShader = `
uniform vec3 tint;
uniform float twist;
varying vec3 stroke;
varying float visibility;
void main(){
  float core,glow;
  if(stroke.z>.5){
    vec2 q=abs(stroke.xy);
    float r=length(q);
    float star=min(q.x,q.y)*9.+max(q.x,q.y)*1.23;
    core=1.-smoothstep(.13,.25,min(r,star*.32));
    glow=1.-smoothstep(.1,.93,r);
    glow=glow*glow+.48*(1.-smoothstep(.1,1.,star));
  }else{
    float tail=stroke.x;
    float wave=sin(tail*twist)*smoothstep(0.,.16,tail);
    float d=abs(stroke.y-.085*wave);
    float seam=abs(stroke.y+.68*wave);
    float coil=abs(stroke.y-.39*wave);
    float fade=1.-smoothstep(.06,.76,tail);
    float aa=clamp(fwidth(d)*.53,.02,.2);
    core=(1.-smoothstep(.086-aa,.086+aa,d))*fade;
    glow=exp(-d*4.8)*fade*fade;
    glow+=.61*(1.-smoothstep(.025,.13,seam))*fade;
    glow+=.42*(1.-smoothstep(.018,.094,coil))*fade;
  }
  vec3 ink=mix(tint*tint,vec3(1.,.98,.94),core);
  gl_FragColor=vec4(ink,visibility*min(1.,core+.71*glow));
  #include <colorspace_fragment>
}`;

export const invocation = (parent: T.Group, color: number, kind: "storm" | "meteor" | "vortex") => {
  const origin = new T.Vector3();
  const bend = new T.Vector3();
  const phase = { value: 0 };
  const strength = { value: 0 };
  const twist = { value: 0 };
  const frequency = { storm: 42, meteor: 16, vortex: 28 }[kind];
  const plane = new T.PlaneGeometry(1, 1, 1, 48);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setAttribute("uv", plane.getAttribute("uv"));
  geometry.setIndex(plane.index);
  geometry.instanceCount = 2;

  const trail = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: {
        tint: { value: new T.Color(color) },
        origin: { value: origin },
        bend: { value: bend },
        phase,
        strength,
        twist,
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );

  trail.visible = false;
  trail.frustumCulled = false;
  trail.renderOrder = 4;
  parent.add(trail);

  let launched = false;

  return (start: T.Vector3, elapsed: number, duration: number, reduced: boolean) => {
    const flight = Math.min(0.46, (duration - release) * 0.66);
    const age = elapsed - release;
    trail.visible = age > 0 && age < flight * 1.42;

    if (!trail.visible) {
      return;
    }

    if (!launched) {
      parent.worldToLocal(origin.copy(start));
      const range = Math.hypot(origin.x, origin.z);
      const span = Math.min(18, range);
      const width = (1.92 + span * 0.24) * (reduced ? 0.64 : 1);
      bend.set(origin.z, 0, -origin.x);

      if (range < 0.1) {
        bend.set(1, 0, 0);
      }

      bend.setLength(width);
      bend.y = 0.86 + span * (kind === "meteor" ? 0.19 : 0.143);
      launched = true;
    }

    const { smoothstep } = T.MathUtils;
    phase.value = age / flight;
    twist.value = reduced ? 0 : frequency;
    const fade = 1 - smoothstep(phase.value, 1, 1.42);
    strength.value = smoothstep(age, 0, 0.036) * fade * (reduced ? 0.46 : 1);
  };
};
