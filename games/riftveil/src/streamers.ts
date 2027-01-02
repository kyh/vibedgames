import * as T from "three";
import { boltCore } from "./bolt-core.ts";
import { bolt } from "./bolt.ts";

const geometry = (steps: number[]) => {
  const points: number[] = [];
  const index: number[] = [];

  for (const [band, segments] of steps.entries()) {
    for (let j = 0; j <= segments; j += 1) {
      const n = points.length / 3;
      points.push(j / segments, -1, band, j / segments, 1, band);

      if (j > 0) {
        index.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    }
  }

  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);

  return g;
};

const vertexShader = `
uniform float age,extent;
uniform int mode;
varying vec3 ink;
varying float visibility;
void main(){
 float u=position.x, side=position.y, id=position.z;
 float seed=fract(0.618034*id+0.71);
 float phi=id*2.39996;
 float sweep=sin(3.14159*u);
 float spin=mod(id,2.)*2.-1.;
 vec3 p;
 if(mode==8){
   float t=fract(seed+age*.87);
   float turn=phi+u*2.+age*3.1;
   float radius=(1.17+.22*sin(phi+u*12.-age*8.))*(1.-u)+side*sweep*.48;
   p=vec3(radius*cos(turn),.19+u*(2.5+3.1*seed),radius*sin(turn));
   if(id>=12.){
     p=vec3(cos(phi)*(1.1+t*.79+side*sweep*.063),.42+4.*t+u*.48,sin(phi)*(1.1+t*.68+side*sweep*.083));
   }
 }else if(mode==1){
   float turn=phi+spin*(u*(3.+seed*3.)+age*2.2);
   float r=(.23+.44*sweep)*(.48+seed*.67)+.23*side*sweep;
   p=vec3(cos(turn)*r,sin(turn)*r+.39*side*sweep+.29*(seed-.5),-u*extent*(.67+.33*seed));
 }else{
   float t=clamp((age-.13*seed)*1.15,0.,1.);
   float phase,r,h;
   if(mode==3){
     phase=id*2.094395+u*5.4+t*5.;
     r=(.12+u*.87)*extent*(1.-t*.87);
     h=.1+u*u*4.2*(1.-t*.59);
   }else{
     float bloom=1.-pow(1.-t,4.);
     r=extent*(.48+.49*bloom)*(.93+.06*seed);
     phase=phi+spin*(t+u*.58);
     h=.1+u*u*(1.-t)*(.6+1.9*seed);
   }
   r+=side*sweep*.37;
   p=vec3(cos(phase)*r,h+side*.31*sweep,sin(phase)*r);
 }
 ink=vec3(u,side,seed);
 vec4 eye=modelViewMatrix*vec4(p,1.);
 visibility=1.-.66*smoothstep(.1,1.4,eye.z-modelViewMatrix[3].z);
 gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `
varying vec3 ink;
varying float visibility;
uniform vec3 tint;
uniform float opacity;
uniform float age;
uniform int mode;
void main(){
 float u=ink.x;
 float v=ink.y;
 float grain=sin(u*23.-age*13.+ink.z*51.)*.5+sin(u*52.+age*18.)*.18;
 float edge=abs(v-.36*grain);
 float core=exp(-edge*22.);
 float plume=exp(-edge*3.5);
 float thread=exp(-abs(v+.62-.17*grain)*50.);
 float power=(core+plume*.61+thread*.84)*(.46+.54*ink.z);
 power*=smoothstep(0.,.14,u)*(1.-smoothstep(.63,1.,u));
 power*=.74*(1.-smoothstep(.24,1.,age));
 vec3 fire=mix(tint*tint,vec3(1.),min(1.,core+.38*thread));
 if(mode==3){
   float edge=abs(v-.18*grain);
   float tip=1.-smoothstep(.7,.99,edge);
   float seam=1.-smoothstep(.075,.18,abs(v-.34+.15*grain));
   fire=mix(vec3(.052,.011,.19),tint,smoothstep(.05,.19,v)+.18*plume);
   fire=mix(fire,vec3(1.),.93*seam);
   power=visibility*tip*(1.-smoothstep(.41,.94,age))*smoothstep(.0,.13,u);
 }else if(mode==8){
   power=(1.-smoothstep(.17,.98,edge))*(1.-smoothstep(.12,1.,u))*.78;
   fire=mix(vec3(.83,.008,.001),vec3(1.,.81,.09),core+.43*plume);
 }
 gl_FragColor=vec4(fire,opacity*power*smoothstep(.8,3.9,1./gl_FragCoord.w));
 #include <colorspace_fragment>
}`;

export const streamers = (
  parent: T.Object3D,
  color: number,
  mode: 0 | 1 | 3 | 4 | 8,
  length: number,
  kind = "",
) => {
  const count = mode === 1 ? 5 : 12;
  const arcs = mode === 3 ? 3 : count;

  const shader =
    mode === 0
      ? bolt(kind)
      : {
          vertexShader,
          fragmentShader,
          steps: Array.from({ length: mode === 8 ? 27 : arcs }, () => 48),
          uniforms: { mode: { value: mode } },
        };

  const age = { value: 0 };
  const opacity = { value: 1 };
  const extent = { value: length };

  const material = new T.ShaderMaterial({
    vertexShader: shader.vertexShader,
    fragmentShader: shader.fragmentShader,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: mode === 0 || mode === 3 ? T.NormalBlending : T.AdditiveBlending,
    uniforms: {
      ...shader.uniforms,
      tint: { value: new T.Color(color) },
      age,
      extent,
      opacity,
    },
  });

  const core = mode === 0 ? boltCore(parent, kind, material.uniforms) : undefined;

  const strips = new T.Mesh(geometry(shader.steps), material);

  strips.frustumCulled = false;
  strips.renderOrder = 4;
  parent.add(strips);

  return { age, extent, opacity, core };
};
