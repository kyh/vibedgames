import * as T from "three";

const profiles = [
  [1.622, 0.014, 0.128, 0xb7_b6_cb, 0x55_53_75],
  [1.648, 0.015, 0.115, 0xac_24_3e, 0x4d_11_29],
  [1.585, 0.011, 0.122, 0xad_ca_f8, 0x45_54_88],
  [1.561, 0.008, 0.115, 0x4a_38_41, 0x20_18_29],
  [1.618, 0.007, 0.124, 0x38_37_45, 0x13_11_21],
  [1.621, 0.008, 0.117, 0x6b_31_69, 0x31_14_39],
] as const;

export const sculpt = (hero: number,x: number,y: number,z: number) => {
  const [nose,depth,front] = profiles[hero] ?? profiles[0];
  if (y < nose - 0.08 || y > nose + 0.09 || z < 0.04) {
    return z;
  }
  const across = x / 0.019;
  const height = (y-nose)/0.021;
  const bridge = Math.exp(-across*across-height*height);
  const lip = Math.exp(-0.32*across*across-((height+0.95)**2));
  const cheek = Math.exp(-((height-1.6)**2)*0.27);
  return z+T.MathUtils.smoothstep(z,0.04,front-0.025)*(depth*bridge-0.003*lip+0.007*cheek*Math.min(1,(x/0.055)**2));
};

const vertexShader = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
varying vec3 rest,n,v;
varying vec2 atlas;
varying float tone;
void main(){
 #include <morphinstance_vertex>
 #include <beginnormal_vertex>
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <defaultnormal_vertex>
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinning_vertex>
 #include <project_vertex>
 #include <fog_vertex>
 rest=position;
 n=normalize(transformedNormal);
 v=-mvPosition.xyz;
 atlas=uv;
 tone=color.r;
}`;

const fragmentShader = `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D paint;
uniform vec3 strand,shade;
uniform float nose;
varying vec3 rest,n,v;
varying vec2 atlas;
varying float tone;
void main(){
 vec3 col=texture2D(paint,atlas).rgb;
 vec3 normal=normalize(n);
 float edge=abs(dot(normal,normalize(v)));
 float sun=dot(normal,normalize(vec3(-.55,.72,.46)));
 float y=rest.y-nose;
 float x=abs(rest.x);
 float z=rest.z;
 float head=smoothstep(-.062,-.024,y);
 float side=1.-smoothstep(.022,.084,z-.17*x);
 float temple=smoothstep(.044,.082,x);
 float hair=side*head*temple;
 float t=26.*(y+.42*z)+.26*sin(z*46.+y*13.);
 float layer=fract(t);
 vec3 lock=mix(shade,strand,.33+.42*smoothstep(.21,.35,layer)+.17*smoothstep(.1,.24,sun));
 lock*=.65+.35*smoothstep(.012,.07,layer);
 lock+=strand*.24*smoothstep(.65,.7,layer)*(1.-smoothstep(.71,.84,layer));
 float band=1.-smoothstep(.07,.14,y);
 float seam=(1.-smoothstep(-.06,-.015,z))*.24;
 col=mix(col,lock,hair*mix(.34,1.,band)*(1.-seam));
 float skin=head*(1.-smoothstep(.052,.093,x))*smoothstep(.07,.106,z);
 float light=.76+.24*smoothstep(-.12,.035,sun)+.1*smoothstep(.61,.69,sun);
 col*=mix(vec3(.83,.87,1.),vec3(1.06,1.,.99),smoothstep(-.32,.31,sun));
 col*=mix(light,1.06,skin)*mix(.68+.38*tone,.93+.1*tone,head);
 float rim=(1.-smoothstep(.12,.46,edge))*smoothstep(-.18,.51,normal.y-normal.x*.61);
 col+=vec3(.23,.35,.52)*rim*(1.-skin*.76);
 col=mix(vec3(.012,.009,.028),col,mix(.42,1.,smoothstep(.015,.15,edge)));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 #include <fog_fragment>
}`;

export const portrait = (hero:number,map:T.Texture) => {
 const [nose,,,strand,shade]=profiles[hero]??profiles[0];
 return new T.ShaderMaterial({
  vertexShader,fragmentShader,vertexColors:true,side:T.DoubleSide,fog:true,
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),paint:{value:map},strand:{value:new T.Color(strand)},shade:{value:new T.Color(shade)},nose:{value:nose}}
 });
};
