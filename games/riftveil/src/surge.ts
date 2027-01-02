import { plumes } from "./plumes.ts";
import * as T from "three";

const vertexShader = `
varying vec2 v;
uniform float age,reach;
void main(){
  v=uv;
  float u=uv.x*6.2831853;
  float y=uv.y;
  float spread=1.-pow(max(0.,1.-age*2.6),3.);
  float lift=sin(min(1.,age*3.)*1.57)*(1.-age*age);
  float crest=.55+.25*sin(7.*u+age*5.)+.2*sin(19.*u+age*9.);
  float r=reach*spread*(.9+.1*y);
  float h=y*lift*(1.8+crest*2.)*.32;
  r*=.94+.06*cos(5.*y);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(r*cos(u),.06+h,r*sin(u),1.);
}`;

const fragmentShader = `
varying vec2 v;
uniform vec3 tint;
uniform float age;
float hash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p), f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
 float a=v.x*6.2831853;
 float y=v.y;
 vec2 p=vec2(sin(a),cos(a))*9.+vec2(1.5*y,4.*y-age*5.);
 float field=noise(p)*.62+noise(p*2.7)*.26+noise(p*6.)*.12;
 float edge=.16+.83*field-y;
 float bright=exp(-abs(edge)*46.)+exp(-y*9.);
 float body=.35*(1.-y)+.22*field;
 bright*=.16;
 float alpha=(body*.74+bright*.8)*(1.-smoothstep(.24,1.,age))*(1.-smoothstep(.72,1.,y));
 vec3 hue=tint*tint;
 gl_FragColor=vec4(mix(hue,vec3(1.),min(1.,bright*bright)),min(1.,alpha)*smoothstep(.85,4.7,1./gl_FragCoord.w)*.76);
 #include <colorspace_fragment>
}`;

export const surge = (parent: T.Group, reach: number, tint: T.Color, age: { value: number }) => {
  plumes(parent, reach, tint, age);

  const surface = new T.Mesh(
    new T.PlaneGeometry(1, 1, 96, 5),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { age, reach: { value: reach }, tint: { value: tint } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.NormalBlending,
    }),
  );

  surface.frustumCulled = false;
  surface.renderOrder = 2;
  parent.add(surface);
};

export const accretion = (body: T.Group) => {
  const time = { value: 0 };

  const disc = new T.Mesh(
    new T.PlaneGeometry(5.6, 5.6),
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float time;
 void main(){
 float r=length(v);
 float a=atan(v.y,v.x);
 float line=abs(r-1.28-.12*cos(2.*a-time*5.+r*7.));
 float lanes=.5+.5*cos(r*42.+a*3.-time*7.);
 float haze=exp(-line*3.)*(.23+.72*lanes);
 float core=exp(-line*42.)+exp(-abs(r-.88)*28.);
 gl_FragColor=vec4(mix(vec3(.46,.24,1.),vec3(1.,.89,.75),min(1.,core+haze*.6)),(core+haze)*smoothstep(.76,.86,r));
 }`,
    }),
  );

  disc.rotation.set(0.99, 0, 0.16, "ZXY");
  body.add(disc);

  return time;
};

export const molten = () =>
  new T.ShaderMaterial({
    vertexShader: `varying vec3 p; varying float rim;
 void main(){p=position;vec4 eye=modelViewMatrix*vec4(p,1.);
 rim=1.-clamp(dot(normalMatrix*normal,normalize(-eye.xyz)),0.,1.);
 gl_Position=projectionMatrix*eye;}`,
    fragmentShader: `varying vec3 p;varying float rim;
 void main(){
 vec3 warp=p+.044*sin(p.yzx*12.+sin(p.zxy*9.))+.011*sin(p.zxy*37.);
 vec3 q=warp*4.;
 float grit=sin(q.x*17.+sin(q.y*9.))*sin(q.z*15.+q.x);
 float crust=.44+.26*sin(q.y*4.+cos(q.x*3.))+.19*sin(q.z*6.-q.x*8.)+.11*grit;
 float seam=abs(sin(q.x+cos(q.y*2.))+sin(q.y+q.z)+cos(q.z-q.x));
 float split=abs(sin(q.x*2.6+q.z)+cos(q.y*3.-q.x)+.16*grit);
 float forks=exp(-split*13.)*(1.-smoothstep(.14,.83,seam));
 float heat=exp(-seam*5.)+.77*forks+rim*rim*1.65;
 vec3 col=mix(vec3(.105,.018,.034)+vec3(.41,.066,.031)*crust*crust,vec3(1.,.22,.03),smoothstep(.02,.72,heat));
 gl_FragColor=vec4(col+vec3(.5,.84,.6)*smoothstep(.67,1.,heat),1.);
 }`,
  });
