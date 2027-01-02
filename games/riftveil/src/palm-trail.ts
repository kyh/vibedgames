import * as T from "three";
import { at } from "./sim.ts";

const samples = 24;
const lifetime = 0.111;

const vertexShader = `
attribute vec3 tangent3;
uniform float strength;
varying vec2 stroke;
void main(){
  vec4 p=viewMatrix*vec4(position,1.);
  vec3 axis=mat3(viewMatrix)*tangent3;
  vec2 dir=axis.xy-p.xy*axis.z/min(-.1,p.z);
  vec2 side=vec2(-dir.y,dir.x)/max(.001,length(dir));
  float pressure=sqrt(max(0.,1.-uv.x))*(.67+.38*sin(4.4*uv.x));
  p.xy+=side*strength*pressure*uv.y;
  gl_Position=projectionMatrix*p;
  stroke=uv;
}`;

const fragmentShader = `
uniform vec3 tint;
varying vec2 stroke;
void main(){
  float u=stroke.x;
  float v=stroke.y+.052*sin(22.*u)+.029*sin(41.*u);
  float line=abs(v-.065);
  float w=clamp(fwidth(line)*.54,.02,.28);
  float edge=min(abs(v)-.57,abs(v+.82)-.061);
  float alpha=(1.-smoothstep(-w,w,edge))*(1.-smoothstep(.16,.94,u));
  vec3 color=mix(tint*tint,tint,smoothstep(-.33,-.21,v));
  color=mix(color,vec3(1.),1.-smoothstep(.11-w,.11+w,line));
  color=mix(color,vec3(.007,.012,.036),smoothstep(.41-w,.5+w,abs(v)));
  if(v<-.68)color=mix(tint,vec3(1.),.42);
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}`;

export const palmTrail = (root: T.Group, tint: T.Color) => {
  const path = Array.from({ length: samples }, () => ({ point: new T.Vector3(), time: 0 }));

  const attribute = (size: number) =>
    new T.BufferAttribute(new Float32Array(samples * 2 * size), size).setUsage(T.DynamicDrawUsage);

  const geometry = new T.BufferGeometry();
  const position = attribute(3);
  const tangent = attribute(3);
  const uv = attribute(2);
  geometry.setAttribute("position", position);
  geometry.setAttribute("tangent3", tangent);
  geometry.setAttribute("uv", uv);
  const index: number[] = [];

  for (let i = 2; i < samples * 2; i += 2) {
    index.push(i - 2, i - 1, i, i, i - 1, i + 1);
  }

  geometry.setIndex(index);
  const strength = { value: 0 };

  const strip = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { tint: { value: tint }, strength },
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
    }),
  );

  strip.frustumCulled = false;
  strip.visible = false;
  strip.renderOrder = 5;
  root.add(strip);
  const dir = new T.Vector3();
  let count = 0;
  let lastSample = -1;

  return (palm: T.Vector3, time: number, width: number) => {
    strip.visible = false;

    if (width <= 0) {
      count = 0;

      return;
    }

    const latest = at(path, 0);

    if (time < latest.time || latest.point.distanceToSquared(palm) > 3.24) {
      count = 0;
    }

    if (count === 0 || time - lastSample >= 1 / 144) {
      lastSample = time;
      const end = at(path, samples - 1);
      path.copyWithin(1, 0, samples - 1);
      path[0] = end;
      count = Math.min(count + 1, samples);
    }

    const head = at(path, 0);

    head.time = time;
    head.point.copy(palm);
    strength.value = width;

    while (count > 1 && time - at(path, count - 1).time > lifetime) {
      count -= 1;
    }

    if (count < 2) {
      return;
    }

    const span = Math.max(0.001, time - at(path, count - 1).time);

    for (let i = 0; i < count; i += 1) {
      const sample = at(path, i);
      const { point } = sample;
      const u = (time - sample.time) / span;
      const prev = path[i - 1]?.point ?? point;
      const next = i + 1 < count ? path[i + 1]?.point : point;
      dir.subVectors(prev, next ?? point);

      for (let j = 0; j < 2; j += 1) {
        const n = 2 * i + j;
        position.setXYZ(n, point.x, point.y, point.z);
        tangent.setXYZ(n, dir.x, dir.y, dir.z);
        uv.setXY(n, u, j * 2 - 1);
      }
    }

    strip.visible = true;
    position.needsUpdate = true;
    tangent.needsUpdate = true;
    uv.needsUpdate = true;
    geometry.setDrawRange(0, (count - 1) * 6);
  };
};
