import * as T from "three";

const profiles = [
  [1.622, 0.01, 0.128, 0xb7_b6_cb, 0x55_53_75],
  [1.648, 0.009, 0.115, 0xac_24_3e, 0x4d_11_29],
  [1.585, 0.011, 0.122, 0xad_ca_f8, 0x45_54_88],
  [1.561, 0.008, 0.115, 0x4a_38_41, 0x20_18_29],
  [1.618, 0.007, 0.124, 0x38_37_45, 0x13_11_21],
  [1.621, 0.008, 0.117, 0x6b_31_69, 0x31_14_39],
] as const;

export const fringeOffset = (hero:number,x:number,y:number,z:number) => {
  const h=y-(profiles[hero]??profiles[0])[0];
  if(hero>1||h<0||h>.13||z<.094)return 0;
  const tip=T.MathUtils.smoothstep(h,.002,.027)*(1-T.MathUtils.smoothstep(h,.042,.112));
  if(hero===1){
    return -.015*tip*T.MathUtils.smoothstep(z,.098,.119)*(1-T.MathUtils.smoothstep(x,-.047,-.018));
  }
  return -.009*tip*T.MathUtils.smoothstep(z,.109,.12)*(1-T.MathUtils.smoothstep(x,-.038,-.02));
};

export const sculpt = (hero: number, x: number, y: number, z: number) => {
  const [nose, depth, front] = profiles[hero] ?? profiles[0];

  if (y < nose - 0.08 || y > nose + 0.09 || z < 0.04) {
    return z;
  }

  const across = x / 0.019;
  const height = (y - nose) / 0.021;
  const bridge = Math.exp(-across * across - height * height);
  const jaw = Math.exp(-0.24 * across * across - (height + 1.8) ** 2);
  const lip = Math.exp(-0.32 * across * across - (height + 0.95) ** 2);
  const cheek = Math.exp(-((height - 1.6) ** 2) * 0.27);

  return (
    z +
    T.MathUtils.smoothstep(z, 0.04, front - 0.025) *
      (depth * bridge + 0.007 * jaw - 0.001 * lip + 0.007 * cheek * Math.min(1, (x / 0.055) ** 2))
  );
};

export const reflectedLight = {
  origin: { value: new T.Vector3() },
  radiance: { value: new T.Color(0) },
};

const vertexShader = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
uniform vec3 origin;
varying vec3 rest,n,v,source;
varying vec2 atlas;
varying float tone,viewSide;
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
 source=(viewMatrix*vec4(origin,1.)).xyz-mvPosition.xyz;
 rest=position;
 n=normalize(transformedNormal);
 v=-mvPosition.xyz;
 atlas=uv;
 tone=color.r;
 viewSide=(modelViewMatrix*skinMatrix*vec4(1.,0.,0.,0.)).z;
}`;

const fragmentShader = `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D paint;
uniform vec3 radiance;
uniform vec3 strand,shade;
uniform float nose;
uniform int hero;
uniform vec3 complexion;
varying vec3 rest,n,v,source;
varying vec2 atlas;
varying float tone,viewSide;
void main(){
 vec3 col=texture2D(paint,atlas).rgb;
 vec3 normal=normalize(n);
 float edge=abs(dot(normal,normalize(v)));
 float sun=dot(normal,normalize(vec3(-.55,.72,.46)));
 float y=rest.y-nose;
 float x=abs(rest.x);
 float z=rest.z;
 float head=smoothstep(-.073,-.048,y);
 float side=1.-smoothstep(.022,.084,z-.17*x);
 float temple=smoothstep(.044,.082,x);
 float hair=side*head*temple;
 float t=13.*(y+.36*z)+.27*sin(z*19.+y*21.);
 if(hero==2||hero==5)t=19.*(z-.45*y)+.34*cos(y*23.+z*9.);
 float layer=fract(t);
 vec3 lock=mix(shade,strand,.33+.42*smoothstep(.21,.35,layer)+.17*smoothstep(.1,.24,sun));
 lock*=.65+.35*smoothstep(.012,.07,layer);
 lock+=strand*.24*smoothstep(.65,.7,layer)*(1.-smoothstep(.71,.84,layer));

 float seam=(1.-smoothstep(-.06,-.015,z))*.24;
 float fall=1.-smoothstep(.105,.143,y);
 float zone=smoothstep(hero==1?-.028:-.055,hero==1?-.012:-.033,y)*fall;
 float jaw=smoothstep(.012,.016,z+.73*y);
 float mask=1.-smoothstep(.056,.085,z-.075*x);
 float cheek=zone*smoothstep(.015,.042,x)*mask;
 float hairline=.041+.33*y+.009*cos(64.*y+z*6.);
 float templeHair=1.-smoothstep(hairline,hairline+.003,z);

 vec3 skinTone=complexion*mix(vec3(.61,.44,.49),vec3(1.),jaw);
 vec3 sideColor=mix(skinTone,lock,max(templeHair, smoothstep(.068,.09,x)));
 if(hero==5||hero==2)sideColor=mix(sideColor,lock,smoothstep(.058,.092,x));
 if(hero==3&&rest.x>.115&&y<.055&&z<.01)sideColor=col;
 col=mix(col,lock,hair*.5*(1.-seam)*(1.-fall));
 col=mix(col,sideColor,cheek);
 if(hero==0||hero==1){
   float block=hero==0?.115:.108;
   float fringe=smoothstep(block-.004,block,z)*smoothstep(.004,.014,y)*(1.-smoothstep(.084,.116,y));
   if(hero==1)fringe*=1.-smoothstep(-.039,-.035,rest.x);
   float rib=fract((rest.x-y*.36)*33.+sin(y*40.+rest.x*21.)*.19);
   vec3 bangs=mix(shade,strand,.24+.72*smoothstep(.025,.095,rib));
   bangs+=strand*.28*smoothstep(.3,.4,rib)*(1.-smoothstep(.52,.57,rib));
   float strands=smoothstep(.52,.73,col.b);
   if(hero==0)fringe*=1.-.85*strands;
   else fringe*=1.-.82*smoothstep(.08,.17,col.r-col.g*2.8);
   col=mix(col,bangs,fringe);
   if(hero==1&&y<-.014&&y>-.15&&x>.07){
     float tear=smoothstep(.12,.28,min(col.r,min(col.g,col.b)));
     col=mix(col,vec3(.58,.102,.013),tear);
   }
   if(hero==0 && y<-.026 && y>-.13 && x>.068)col=mix(col,vec3(.015,.135,.175),smoothstep(.08,.116,x)*smoothstep(.13,.44,col.b));
   if(hero==0 && x>.086 && z<.085 && y>-.01)col=mix(col,lock,smoothstep(.086,.112,x));
 }
 if(hero==4||hero==3){
   float bleed=smoothstep(.54,.78,min(col.r,min(col.g,col.b)));
   col=mix(col,lock,bleed*smoothstep(-.084,-.058,y)*fall*smoothstep(.045,.061,x));
   if(hero==4){
      float curl=smoothstep(.053,.062,x)*(1.-smoothstep(.10,.12,x));
      float taper=smoothstep(-.18,-.1,y)*(1.-smoothstep(.057,.082,y));
      col=mix(col,lock,curl*taper*smoothstep(.069,.078,z));
      float templeMask=smoothstep(.032,.058,x)*(1.-smoothstep(.068,.081,z))*zone;
      col=mix(col,sideColor,templeMask);
      col=mix(col,lock,curl*taper*smoothstep(.075,.087,z));
   }
 }
 if(hero==4||hero==1){
   vec2 uv=vec2((z-.038+.21*y)/.016,(y-.014)/.027);
   float ear=length(uv);
   vec3 base=mix(complexion,complexion*vec3(.63,.41,.42),1.-smoothstep(.52,.71,ear));
   base=mix(base,shade*.43,smoothstep(.84,.98,ear));
   float inner=length(uv-vec2(.18,-.19));
   base=mix(base,complexion,.76*(1.-smoothstep(.25,.35,inner)));
   col=mix(col,base,(1.-smoothstep(.974,1.,ear))*smoothstep(.05,.067,x)*(1.-smoothstep(.122,.145,x))*smoothstep(.12,.64,abs(viewSide)));
 }
 if(hero==3 && rest.x<-.11 && y<.036 && y>-.058)col=mix(col,lock,smoothstep(-.058,-.028,y));
 if(hero==3 && rest.x>.13 && z<.012 && y<.034 && y>-.06)col=mix(col,vec3(.85,.34,.007),smoothstep(.13,.164,rest.x)*.73);
 if(hero==5&&x>.054&&y<.03&&y>-.075)col=mix(col,lock,smoothstep(.054,.073,x));
 if(hero==2&&z<-.069&&y<.005&&y>-.27){
   float braid=.48+.37*smoothstep(-.72,-.51,cos(y*137.+abs(rest.x)*52.));
   col=mix(col,mix(shade,strand,braid),1.-smoothstep(-.11,-.069,z));
 }
 if(hero==3&&rest.x>.12&&z<.025&&y<.04&&y>-.11)col=mix(col,vec3(.86,.37,.018),.72*smoothstep(.12,.15,rest.x));
 if(hero==3 && rest.x>.153 && y<.055 && y>-.11)col=mix(col,vec3(.95,.4,.012),smoothstep(.153,.181,rest.x)*.82);
 float skin=head*(1.-smoothstep(.052,.093,x))*smoothstep(.07,.106,z);
 float light=.76+.24*smoothstep(-.12,.035,sun)+.1*smoothstep(.61,.69,sun);
 col*=mix(vec3(.83,.87,1.),vec3(1.06,1.,.99),smoothstep(-.32,.31,sun));
 col*=mix(light,1.06,skin)*mix(.68+.38*tone,.93+.1*tone,head);
 float rim=(1.-smoothstep(.12,.4,edge))*smoothstep(-.18,.51,normal.y-normal.x*.61);
 col+=vec3(.11,.19,.31)*rim*(1.-skin*.76);
 col=mix(vec3(.012,.009,.028),col,mix(.42,1.,smoothstep(.015,.15,edge)));
 float d2=dot(source,source);
 float bounce=max(0.,dot(normal,source)*inversesqrt(0.1+d2));
 col+=radiance*(.16+.84*bounce)*(.2+col+rim*.6)/(1.+.43*d2);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 #include <fog_fragment>
}`;

export const portrait = (hero: number, map: T.Texture) => {
  const profile = profiles[hero] ?? profiles[0];
  const skin = [0xff_cf_a9, 0xee_a5_7a, 0xff_e4_d6, 0xc7_7e_55, 0xf0_ab_7d, 0xff_df_c8];

  return new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    vertexColors: true,
    side: T.DoubleSide,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...reflectedLight,
      paint: { value: map },
      strand: { value: new T.Color(profile[3]) },
      shade: { value: new T.Color(profile[4]) },
      nose: { value: profile[0] },
      hero: { value: hero },
      complexion: { value: new T.Color(skin[hero] ?? 0xff_cf_a9) },
    },
  });
};
