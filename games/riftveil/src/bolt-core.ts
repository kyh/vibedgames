import * as T from "three";
import { boltStyles } from "./bolt.ts";

const surface = `
uniform int style;
uniform float age,opacity;
varying vec3 point,eye,normalEye;
varying vec2 section;
${boltStyles}
`;

const vertexShader = `${surface}
void main(){
  float a=6.283185*uv.x;
  float u=uv.y;
  float s=sin(3.141593*u);
  float z=2.*u-1.;
  section=uv;
  vec3 n;
  if(style==gale){
    float arc=(u-.5)*2.76;
    float tilt=.56*sin(age*6.);
    vec3 blade=vec3(cos(tilt),sin(tilt),0.);
    vec3 up=vec3(-blade.y,blade.x,0.);
    vec3 radial=sin(arc)*blade+vec3(0.,0.,cos(arc));
    float lift=.12*sin(arc*3.+age*7.);
    point=(2.13+.37*s*cos(a))*radial+(lift-.135*s*sin(a))*up-vec3(0.,0.,1.93);
    n=normalize(.36*cos(a)*radial-sin(a)*up);
  }else if(style==lance||style==shard){
    float angle=a+age*(style==lance?-5.5:3.7);
    float taper=1.-abs(z);
    float r=(style==lance?.225:.30)*min(1.,taper*1.56);
    float lengthZ=style==lance?1.06:.65;
    point=vec3(cos(angle)*r,sin(angle)*r,lengthZ*z);
    n=vec3(cos(angle),sin(angle),.33*z);
  }else{
    float angle=a+age*3.7;
    n=vec3(s*cos(angle),s*sin(angle),-cos(u*3.141593));
    float r=style==salvo?.209:style==spark?.218:.32;
    float shift=sin(n.x*5.+age*7.)*sin(n.y*6.+age*6.+n.z*4.);
    point=n*r*(1.+(style==salvo?.13:.047)*shift);
    point.z*=style==salvo?1.44:1.09;
    if(style==salvo)point.z-=.13*pow(max(0.,-n.z),2.);
  }
  normalEye=normalMatrix*n;
  float nearScale=smoothstep(.89,2.84,-modelViewMatrix[3].z);
  eye=(modelViewMatrix*vec4(point*nearScale,1.)).xyz;
  gl_Position=projectionMatrix*vec4(eye,1.);
}`;

const fragmentShader = `${surface}
uniform vec3 tint;
float vein(float d,float w){
  float aa=clamp(fwidth(d)*.6,.01,.44);
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}

vec3 gem(vec3 normal,vec3 view,float facing){
  vec3 reflected=reflect(-view,normal);
  float side=abs(reflected.y+.32*reflected.x);
  float slope=.5+.5*reflected.x;
  float inner=sin(section.x*18.85+section.y*6.+age*5.);
  float edge=abs(fract(section.x*6.)-.5);
  float seam=vein(.5-edge,.038);
  float line=vein(section.y-.46-.27*inner,.026);
  vec3 base=style==lance?vec3(.021,.001,.093):vec3(.002,.048,.24);
  float band=side+.23*sin(6.28*section.y+3.*slope);
  float dispersion=.08+.5*smoothstep(.27,.82,band)+.15*slope;
  float tip=abs(2.*section.y-1.);
  float glint=smoothstep(.49,.89,tip);
  vec3 body=mix(base,tint*tint,dispersion);
  body+=tint*(.58*line+.09*(1.-facing)+.84*glint);
  float mirror=.82*smoothstep(.88,1.06,band);
  float hot=max(seam*.94,mirror);
  hot=max(hot,smoothstep(.68,.93,tip));
  if(style==lance){
    float pulse=.47+.078*sin(age*11.)+.18*edge;
    hot=max(hot,.89*vein(section.y-pulse,.016));
  }
  return mix(body,vec3(1.),hot);
}

vec3 ember(vec3 n,float facing){
  vec3 uvw=normalize(point);
  vec3 wave=sin(uvw.yzx*4.7+age*vec3(3.,5.,2.));
  float curl=sin(dot(uvw,vec3(6.,1.,4.))+1.6*wave.x+age*6.);
  float flow=sin(dot(uvw,vec3(-1.,4.,6.))+curl+wave.y+age*9.);
  float band=vein(flow+.67*curl,.14);
  float lift=.44*n.y+.27*curl+.17*flow+.18;
  bool fire=style==salvo || style==spark;
  vec3 shadow=fire?vec3(.51,.012,.001):vec3(.006,.034,.34);
  vec3 light=fire?vec3(1.,.35,.008):tint*tint;
  if(style==spark) light=vec3(1.,.69,.018);
  float pulse=.065*sin(age*17.)+.057*flow;
  vec3 plasma=mix(shadow,light,smoothstep(-.21,.54,lift));
  float heat=smoothstep(.51,.82,facing+pulse);
  plasma+=light*(.76*band+.89*heat);
  float halo=1.-smoothstep(.13,.42,facing);
  float center=smoothstep(.73,.94,facing+.58*pulse);
  return mix(plasma,vec3(1.,.99,.91),max(.84*band,max(center,halo)));
}

void main(){
  vec3 view=normalize(-eye);
  vec3 normal=normalize(normalEye);
  if(style==shard || style==lance)normal=normalize(cross(dFdx(eye),dFdy(eye)));
  float facing=clamp(abs(dot(normal,view)),0.,1.);
  float rim=1.-smoothstep(.11,.47,facing);
  float key=dot(normal,normalize(vec3(-.5,.69,.51)));
  vec3 color;
  float alpha=opacity;
  if(style==gale){
    float back=sin(6.283185*section.x);
    float grain=sin(25.*section.y-age*12.)+.54*sin(63.*section.y+age*18.);
    float ridge=cos(6.283185*section.x);
    float flute=vein(ridge+.11*grain,.11);
    vec3 deep=vec3(.001,.062,.079);
    color=mix(deep,tint*tint,smoothstep(-.51,.59,key)*(.61+.33*ridge));
    color+=tint*(.63*flute+.16*(1.+grain));
    color=mix(color,vec3(.94,1.,.97),max(.67*rim,vein(back+.19*grain,.22)));
    float wing=smoothstep(.69,2.06,length(point.xy));
    alpha*=1.-.78*wing;
    color+=tint*.44*(1.-wing);
  }else if(style==shard||style==lance){
    color=gem(normal,view,facing);
  }else{
    color=ember(normal,facing);
  }
  float spec=pow(max(0.,dot(normal,normalize(view+vec3(-.49,.79,.36)))),47.);
  color+=vec3(spec*.79)+tint*rim*.21;
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}`;

export const boltCore = (
  parent: T.Object3D,
  kind: string,
  uniforms: Record<string, T.IUniform>,
) => {
  const wind = kind === "gale";
  const crystal = kind === "shard" || kind === "lance";

  const geometry = crystal
    ? new T.PlaneGeometry(1, 1, 6, 3)
    : new T.PlaneGeometry(1, 1, wind ? 10 : 18, wind ? 44 : 12);

  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });

  const core = new T.Mesh(geometry, material);
  core.frustumCulled = false;
  core.renderOrder = 3;
  parent.add(core);

  return core;
};
