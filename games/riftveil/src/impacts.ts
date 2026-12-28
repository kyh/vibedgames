import { iceRidge } from "./ice.ts";
import { streamers } from "./streamers.ts";
import { surge } from "./surge.ts";
import * as T from "three";

const profiles = new Map([
  ["nova", { id: 0, seconds: 0.65 }],
  ["blast", { id: 1, seconds: 0.69 }],
  ["frost", { id: 2, seconds: 0.94 }],
  ["mend", { id: 3, seconds: 0.76 }],
  ["ward", { id: 4, seconds: 0.8 }],
  ["storm", { id: 5, seconds: 0.68 }],
  ["vortex", { id: 6, seconds: 0.74 }],
  ["meteor", { id: 7, seconds: 0.99 }],
]);

const flourishes = new Map([
  ["nova", 6],
  ["blast", 7],
  ["storm", 5],
  ["meteor", 2],
  ["vortex", 3],
  ["frost", 4],
]);

const topology = (count: number) => {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let band = 0; band < 7; band += 1) {
    for (let j = 0; j <= 112; j += 1) {
      const n = positions.length / 3;
      positions.push(j / 112, -1, band, j / 112, 1, band);

      if (j > 0) {
        indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    }
  }

  for (let shard = 1; shard <= count; shard += 1) {
    const n = positions.length / 3;
    positions.push(0, 0, -shard, 0, 1, -shard);

    for (let j = 0; j < 4; j += 1) {
      positions.push(j + 1, 0.3, -shard);
      const p = n + 2 + j;
      const q = n + 2 + ((j + 1) % 4);
      indices.push(n, p, q, n + 1, q, p);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);

  return geometry;
};

const vertexShader = `
uniform float age, reach;
uniform int spell;
varying vec3 stroke;
varying float strength;
const float tau=6.2831853;
float seed(float id){return fract(id*fract(id*.13787)*83.21);}
vec3 arc(float along, float side, float band, float bloom){
  float spin=mod(band,2.)*2.-1.;
  float taper=sin(along*3.1415926);
  float phase=band*2.39996;
  float theta=phase+spin*(along*3.9+age*3.);
  float r=reach*bloom;
  float h=.095;
  float width=.43;
  float tip=0.;
  strength=1.;
  if(band==0.){
    theta=along*tau;
    r*=.925+.15*side;
    h+=.12*(1.-side);
    if(spell==6){r=reach*(1.-.92*age)*(.93+.1*side);}
    if(spell==3||spell==4){r*=.62;}
  }else{
    float wave=sin(theta*4.+age*6.);
    float chop=abs(sin(10.*theta+phase+age*5.+1.5*wave))*(.7+.3*sin(19.*theta+age*8.));
    r*=.95-.048*band+.054*wave;
    strength=.77*taper;
    h+=.18+.105*band+.14*wave;
    if(spell==0){
      theta=phase+spin*(along*2.55+age*4.);
      h=.18+.33*band+sin(theta+phase)*.65;
      width=.32;
      r*=.85+.18*along;
      tip=.44;
    }else if(spell==1||spell==7){
      h+=chop*chop*(spell==7?1.35:.66)*(1.-age);
      if(spell==1){
        h=.1+.85*taper*taper*(1.-age);
        r*=.3+.7*along;
      }
      width=.57;
      tip=.21;
      if(spell==7&&band>3.){r*=.44;h+=along*2.1*(1.-age);}
    }else if(spell==2){
      h=.07+.04*band*chop; strength*=.44;
      width=.42;
      r*=.93+.07*chop;
    }else if(spell==3){
      r*=.55;
      h=age*1.55+along*.88;
      width=.23;
    }else if(spell==4){
      h=.1+along*1.96;
      r=.9*bloom*sqrt(max(.01,1.-pow(abs(h-1.08)*.85,2.)));
      width=.25;
    }else if(spell==5){
      h=.16+.38*chop;
      r*=.25+.75*along;
      width=.36;
    }else if(spell==6){
      theta=phase+along*5.6-age*7.;
      r=reach*(1.-age*.76)*(.16+.93*along);
      h=.06+3.*along*along;
      width=.52;
      tip=.25;
    }
    float drift=width*side*taper;
    r+=drift*tip;
    h+=drift;
  }
  return vec3(r*cos(theta),h,r*sin(theta));
}
vec3 splinter(float facet,float height,float id,float bloom){
  float size=seed(id+4.);
  float phase=seed(id+13.);
  float a=id*2.39996;
  float r=reach*bloom*(.34+.6*phase);
  float h=.18+age*(2.+size*6.)-age*age*5.;
  float w=.013+.025*size;
  float l=.15+size*.55;
  float tilt=.74;
  strength=.4+phase*.6;
  if(spell==1){
    h=.04+age*(3.+size*6.)-age*age*8.;
    w*=1.42;
    l*=.39;
    tilt=1.26;
  }else if(spell==3||spell==4){
    h=.1+age*(1.+size*1.6);
    r*=.65;
    l=.08+.18*size;
    tilt=.01;
    a+=age*1.57;
  }else if(spell==5){
    tilt=.12;
    l*=2.;
  }else if(spell==6){
    a-=age*7.;
    r=reach*(1.-age*.9)*(.4+.6*phase);
    h=.22+size*2.2*(1.-age);
    tilt=-.84;
  }else if(spell==7){
    h*=2.2;
    tilt=.38;
    w*=1.75;
  }
  float reveal=bloom*(1.-age*age);
  float f=facet*1.570796;
  float edge=step(.5,facet)*w*reveal;
  float lengthwise=l*height*reveal;
  vec2 dir=vec2(cos(a),sin(a));
  vec2 p=dir*(r+edge*cos(f)+lengthwise*tilt)+vec2(-dir.y,dir.x)*edge*sin(f);
  strength*=.73+.27*cos(f);
  return vec3(p.x,h+lengthwise,p.y);
}
void main(){
  float bloom=1.-pow(max(0.,1.-age*2.5),3.);
  stroke=position;
  vec3 point;
  if(position.z<0.){point=splinter(position.x,position.y,-position.z,bloom);}
  else{point=arc(position.x,position.y,position.z,bloom);}
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
}
`;

const fragmentShader = `
varying vec3 stroke;
varying float strength;
uniform vec3 tint;
uniform int spell;
uniform float age;
void main(){
 float opacity=strength*(1.-smoothstep(.19,1.,age));
 float heat=.12*pow(max(0.,stroke.y),3.);
 if(stroke.z>=0.){
   float edge=abs(stroke.y);
   float filament=abs(stroke.y-.53*sin(26.*stroke.x+4.*age+stroke.z));
   float core=1.-smoothstep(.025,.16,edge);
   float fine=1.-smoothstep(.01,.07,filament);
   heat=.72*core*core+.12*fine;
   opacity*=.78*core+.36*fine+.51*pow(max(0.,1.-edge),1.6);
 }
 vec3 color=mix(tint*tint,vec3(1.),min(1.,heat+.18*(1.-smoothstep(.02,.18,age))));
 if(spell==1){
   color=mix(vec3(.96,.055,.003),vec3(1.,.75,.085),min(1.,heat+.25*strength));
   if(stroke.z<0.&&mod(stroke.z,3.)<1.)color=vec3(.075,.011,.019);
 }
 gl_FragColor=vec4(color,min(.86,opacity)*smoothstep(.85,4.7,1./gl_FragCoord.w));
 #include <colorspace_fragment>
}
`;

export const impact = (
  scene: T.Scene,
  x: number,
  z: number,
  kind: string,
  radius: number,
  color: number,
) => {
  const profile = profiles.get(kind) ?? { id: 0, seconds: 0.46 };
  const a = new T.Group();
  a.position.set(x, 0.04, z);
  const age = { value: 0 };

  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    blending: T.NormalBlending,
    depthWrite: false,
    uniforms: {
      age,
      reach: { value: Math.max(1.25, radius) },
      spell: { value: profile.id },
      tint: { value: new T.Color(color) },
    },
  });

  if (kind === "frost") {
    iceRidge(a, age, radius);
  }

  const front = new T.Mesh(topology(kind === "frost" ? 0 : 80), material);
  front.frustumCulled = false;
  front.renderOrder = 3;
  surge(a, profile.id, radius, new T.Color(color), age);
  const mode = flourishes.get(kind);
  const flourish = mode === undefined ? undefined : streamers(a, color, mode, radius);
  a.add(front);
  scene.add(a);

  return {
    a,
    d: profile.seconds,
    fn: (t: number) => {
      age.value = t;

      if (flourish) {
        flourish.age.value = t;
      }
    },
  };
};
