import * as T from "three";
import { arenaRadius } from "../arena.ts";
import { airCode, airUniforms, hazeDensity } from "./air.ts";
import type { Air } from "./air.ts";
import { paving, turned } from "./paving.ts";

const { cos, sin, PI } = Math;

const crust = `
varying vec3 at;
uniform sampler2D quarry;
vec2 hash2(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
vec3 plates(vec2 p){
  vec2 i=floor(p),f=fract(p);
  float a=9.,b=9.;
  vec2 id=vec2(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y);
    vec2 h=hash2(i+g);
    float d=length(g+.5+.42*sin(6.283*h+clock*.11)-f);
    if(d<a){b=a;a=d;id=i+g;}else b=min(b,d);
  }
  return vec3(b-a,hash2(id+3.));
}
void main(){
  vec2 p=at.xz;
  float r=length(p);
  vec2 drift=vec2(p.y,-p.x)/max(r,.1)*clock*.05;
  vec4 wide=texture2D(quarry,(p+drift)/11.);
  vec4 fine=texture2D(quarry,(p+drift*1.6)/2.6+wide.xy*.16);
  vec3 cell=plates((p+drift)*.40+(wide.xy-.5)*.7+(fine.xy-.5)*.09);
  float soft=fwidth(cell.x)*.7;
  float seam=(1.-smoothstep(.01,.05+soft,cell.x))*mix(.35,1.,smoothstep(.35,.65,wide.b));
  float near=1.-smoothstep(.0,.34,cell.x);
  float lap=r-ground;
  float edge=exp(-max(lap,0.)*1.5);
  float fresh=smoothstep(.56,.82,wide.b+.22*edge);
  float hot=clamp(seam+fresh*near*.8+edge*.55*fine.b,0.,1.);
  vec3 normal=normalize(vec3((.5-fine.x)*1.1+(cell.y-.5)*.24,1.,(.5-fine.y)*1.1+(cell.z-.5)*.24));
  vec3 albedo=mix(vec3(.045,.032,.036),vec3(.115,.085,.082),fine.b)*(.7+.6*cell.y);
  vec3 c=albedo*(sunlight*1.55*max(dot(normal,toSun),0.)+zenith*.8)*day;
  vec3 look=normalize(cameraPosition-at);
  c+=heaven(reflect(-look,normal),.6)*.05;
  float beat=.86+.14*sin(clock*.8+cell.y*6.283);
  c+=vec3(.50,.045,.004)*near*near*.5*beat;
  c=mix(c,mix(vec3(.72,.10,.008),vec3(1.25,.42,.06),hot*hot),clamp(hot,0.,1.)*beat);
  float lip=smoothstep(26.4,27.2,r);
  c=mix(c,vec3(1.5,.45,.06),lip*.5);
  gl_FragColor=vec4(veil(c,at,${hazeDensity.toFixed(5)}),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The lake the floor floats in, out to the kerb, and where it falls over it. */
export const lava = (light: Air, grain: T.Texture) => {
  const profile: [number, number][] = [
    [5, -0.1],
    [14, -0.1],
    [arenaRadius, -0.1],
    [28.1, -0.1],
    [28.7, -0.5],
    [29, -2.4],
    [29.3, -16],
  ];

  const points = profile.map(([r, y]) => new T.Vector2(r, y));

  const mesh = new T.Mesh(
    new T.LatheGeometry(points, 96),
    new T.ShaderMaterial({
      uniforms: { ...light, quarry: { value: grain } },
      side: T.DoubleSide,
      vertexShader: `
      varying vec3 at;
      void main(){
        at=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
      fragmentShader: airUniforms + airCode + crust,
    }),
  );

  return mesh;
};

/** Stones of the lost rim: each tips over and goes under once the floor no longer reaches it. */
export const foundering = (light: Air, grain: T.Texture) => {
  const position: number[] = [];
  const home: number[] = [];
  const fate: number[] = [];

  for (const [i, { edge, count }] of paving.entries()) {
    const inner = paving[i - 1]?.edge ?? 0;

    if (edge < 6 || count > 60) {
      continue;
    }

    const outer = Math.min(edge, arenaRadius);
    const shared = paving[i + 1]?.kind === "band" ? (paving[i + 1]?.edge ?? outer) : outer;

    for (let k = 0; k < count; k += 1) {
      const a = [0.04, 0.96].map((u) => ((k + u - turned(i)) / count - 0.5) * 2 * PI);
      const [a0 = 0, a1 = 0] = a;
      const middle = (a0 + a1) / 2;
      const far = Math.min(shared, arenaRadius);
      const r = (inner + far) / 2;

      const spot = (radius: number, angle: number, y: number) => [
        radius * sin(angle),
        y,
        radius * cos(angle),
      ];

      const quad = (p: number[], q: number[], s: number[], t: number[]) => {
        position.push(...p, ...q, ...s, ...p, ...s, ...t);

        for (let n = 0; n < 6; n += 1) {
          home.push(r * sin(middle), r * cos(middle));
          fate.push((k * 0.618 + i * 0.37) % 1, (k * 0.381 + i * 0.21) % 1, (far - inner) / 2);
        }
      };

      quad(spot(inner, a0, 0), spot(far, a0, 0), spot(far, a1, 0), spot(inner, a1, 0));
      quad(spot(inner, a1, 0), spot(inner, a1, -0.5), spot(inner, a0, -0.5), spot(inner, a0, 0));
      quad(spot(inner, a0, 0), spot(inner, a0, -0.5), spot(far, a0, -0.5), spot(far, a0, 0));
      quad(spot(far, a1, 0), spot(far, a1, -0.5), spot(inner, a1, -0.5), spot(inner, a1, 0));
      quad(spot(far, a0, 0), spot(far, a0, -0.5), spot(far, a1, -0.5), spot(far, a1, 0));
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("home", new T.Float32BufferAttribute(home, 2));
  geometry.setAttribute("fate", new T.Float32BufferAttribute(fate, 3));

  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { ...light, quarry: { value: grain } },
      side: T.DoubleSide,
      vertexShader: `
      attribute vec2 home;
      attribute vec3 fate;
      uniform float ground,clock;
      varying vec3 at,stood;
      varying float gone;
      void main(){
        float far=length(home);
        gone=clamp((far-fate.z*.55-ground)/(1.7+2.2*fate.x),0.,1.3);
        vec2 way=home/far;
        vec3 q=vec3(position.x-home.x,position.y,position.z-home.y)*(gone>0.?.9:0.);
        float tip=(.1+.55*fate.y)*gone*1.35;
        vec3 axis=normalize(vec3(way.y,0.,-way.x)+vec3(way.x,0.,way.y)*(fate.x-.5)*1.4);
        q=q*cos(tip)+cross(axis,q)*sin(tip)+axis*dot(axis,q)*(1.-cos(tip));
        float sink=.06+gone*gone*(.35+.7*fate.x);
        at=vec3(home.x+way.x*gone*.5,-sink+.02*sin(clock*1.3+far*9.)*gone,home.y+way.y*gone*.5)+q;
        stood=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
      fragmentShader: `
      ${airUniforms}${airCode}
      uniform sampler2D quarry;
      varying vec3 at,stood;
      varying float gone;
      void main(){
        vec3 normal=normalize(cross(dFdx(at),dFdy(at)));
        if(dot(normal,cameraPosition-at)<0.)normal=-normal;
        vec4 grain=texture2D(quarry,stood.xz/3.+stood.y);
        vec3 albedo=mix(vec3(.13,.09,.085),vec3(.30,.24,.21),grain.b)*mix(.5,1.,grain.a);
        vec3 c=albedo*(sunlight*1.7*max(dot(normal,toSun),0.)+zenith*.75+vec3(.5,.1,.01)*(.22-normal.y*.2))*day;
        float wet=1.-smoothstep(-.08,.22,at.y+(grain.b-.5)*.22);
        c+=vec3(1.3,.24,.02)*wet*(.4+.6*(1.-grain.a));
        gl_FragColor=vec4(veil(c,at,${hazeDensity.toFixed(5)}),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );

  mesh.frustumCulled = false;

  return mesh;
};
