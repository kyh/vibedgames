import * as T from "three";
import { arenaRadius } from "../arena.ts";
import { airCode, airUniforms, hazeDensity } from "./air.ts";
import type { Air } from "./air.ts";
import { enamel, paving, turned } from "./paving.ts";

const float = (x: number) => x.toFixed(4);
const list = (values: readonly number[]) => values.map(float).join(",");
const rings = paving.length;
const band = paving.map(({ kind }) => Number(kind === "band"));

const color = (hex: number) => {
  const { r, g, b } = new T.Color(hex);

  return `vec3(${list([r, g, b])})`;
};

const layout = `
const float EDGE[${rings}]=float[](${list(paving.map(({ edge }) => edge))});
const float COUNT[${rings}]=float[](${list(paving.map(({ count }) => count))});
const float TURN[${rings}]=float[](${list(paving.map((_, i) => turned(i)))});
const float BAND[${rings}]=float[](${list(band)});
const vec3 ENAMEL[4]=vec3[](${enamel.map(color).join(",")});
`;

const pattern = `
varying vec2 vFloor;
uniform sampler2D quarry,mirrorImage;
uniform vec2 pixels;
uniform float mirrorWeight;
uniform vec4 shards;
uniform float heart;
float rnd(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float line(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,abs(d));}
float fill(float d,float aa){return 1.-smoothstep(-aa,aa,d);}
float star(vec2 p,float r,float n,float m){
  float an=3.141593/n,en=3.141593/m;
  vec2 acs=vec2(cos(an),sin(an)),ecs=vec2(cos(en),sin(en));
  float bn=mod(atan(p.x,p.y),2.*an)-an;
  p=length(p)*vec2(cos(bn),abs(sin(bn)));
  p-=r*acs;
  p+=ecs*clamp(-dot(p,ecs),0.,r*acs.y/ecs.y);
  return length(p)*sign(p.x);
}
vec2 seal(vec2 p,float R,float n,float aa){
  float r=length(p);
  float gold=line(r-R+.07,.05,aa)+line(r-R*.80,.018,aa)+line(r-R*.5,.02,aa);
  float big=star(p,R*.78,n,mix(2.6,3.4,step(7.,n)));
  float small=star(p*mat2(cos(3.1416/n),sin(3.1416/n),-sin(3.1416/n),cos(3.1416/n)),R*.5,n,3.);
  gold+=line(big,.022,aa)+fill(small,aa)*step(R*.2,r)+line(r-R*.17,.03,aa);
  float a=atan(p.y,p.x)*n*4./6.283185;
  vec2 bead=vec2((fract(a)-.5)*6.283185*R*.9/(n*4.),r-R*.895);
  gold+=fill(abs(bead.x)*1.1+abs(bead.y)*.8-R*.045,aa);
  float field=mix(.72,1.15,fill(big,aa));
  return vec2(clamp(gold,0.,1.),field);
}
`;

const surface = `
  vec2 p=vFloor;
  float r=length(p);
  float angle=atan(p.x,p.y);
  float aa=max(fwidth(p.x),fwidth(p.y))*.75+.0015;
  vec2 pdx=dFdx(p),pdy=dFdy(p);
  vec4 broad=texture2D(quarry,p/17.);
  vec4 mid=texture2D(quarry,p/5.3+.4);
  float bite=broad.b*.13+mid.b*.1;
  float rest=ground-bite*smoothstep(${float(arenaRadius)},${float(arenaRadius - 0.6)},ground)-r;
  if(rest<0.)discard;

  int ring=0;
  for(int i=0;i<${rings - 1};i++)if(r>EDGE[i])ring=i+1;
  float inner=ring==0?0.:EDGE[ring-1];
  float outer=EDGE[ring];
  float count=COUNT[ring];
  float around=(angle/6.2831853+.5)*count+TURN[ring];
  float cell=mod(floor(around),count);
  vec2 id=vec2(cell,float(ring)*7.);
  float h1=rnd(id+.5),h2=rnd(id+31.7),h3=rnd(id+77.1);
  vec2 out2=p/max(r,.001),side2=vec2(out2.y,-out2.x);
  float across=(fract(around)-.5)*6.2831853*r/count;
  float halfWide=3.14159265*r/count;
  float dSide=halfWide-abs(across);
  float dRing=min(r-inner,outer-r);
  bool stone=BAND[ring]<.5&&ring>0;

  float cut=99.;
  vec2 cutWay=vec2(0.);
  if(stone&&h1>.5){
    float lean=(h2-.5)*.9;
    vec2 local=vec2(across,r-(inner+outer)*.5);
    vec2 n=h1>.78?normalize(vec2(lean,1.)):normalize(vec2(1.,lean));
    cut=dot(local,n)-(h3-.5)*.5;
    cutWay=(side2*n.x+out2*n.y)*sign(cut);
    id+=step(0.,cut)*13.;
    h2=rnd(id+31.7);
    h3=rnd(id+77.1);
    cut=abs(cut);
  }

  float spin=h3*6.2831853;
  mat2 turn=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
  vec2 uv=turn*p/3.+vec2(h2,h1)*7.;
  vec4 near=textureGrad(quarry,uv,turn*pdx/3.,turn*pdy/3.);
  vec2 slope=((near.xy-.5)*turn)*.5;
  slope+=(mid.xy-.5)*.3;
  slope+=(vec2(h1,h2)-.5)*.055;
  float cavity=near.a;
  float tone=near.b;

  float joint=min(dSide,dRing);
  vec2 jointWay=dSide<dRing?-side2*sign(across):(r-inner<outer-r?out2:-out2);
  if(cut<joint){joint=cut;jointWay=cutWay;}
  joint+=(mid.b-.5)*.016+(near.b-.5)*.014;
  float seam=stone?1.-smoothstep(.003,.011+aa,joint):0.;
  float lip=stone?1.-smoothstep(.004,.06,joint):0.;
  slope+=jointWay*lip*.55*(1.-seam)*(1.-smoothstep(.01,.05,aa));

  float worn=smoothstep(.34,.72,broad.b*.6+mid.b*.5-.05);
  vec3 sand=vec3(.440,.338,.245),mauve=vec3(.325,.262,.226),pale=vec3(.53,.44,.335);
  vec3 base=mix(sand,mauve,smoothstep(.25,.9,h2));
  base=mix(base,pale,step(.82,h3)*.7);
  base*=mix(.86,1.12,h1)*mix(.74,1.22,tone)*mix(.9,1.1,broad.b);
  float stain=smoothstep(.5,.78,mid.b*.55+broad.b*.5);
  base=mix(base,base*vec3(.66,.6,.62),stain*.6);
  base=mix(base,base*1.16+.012,lip*(1.-seam)*.6);
  base*=mix(.5,1.,cavity);
  base=mix(base,vec3(.045,.036,.042),seam*.93);

  float quarterOf=mod(angle/1.5707963+4.,4.);
  int q=int(quarterOf);
  vec3 tile=mix(ENAMEL[0],ENAMEL[3],.45)*.8;
  float gold=0.,enamelled=0.,field=1.;

  if(BAND[ring]>.5){
    enamelled=1.;
    if(ring>4)tile=ENAMEL[q];
    gold=line(dRing-.05,.022,aa);
    vec2 gem=vec2(across,r-(inner+outer)*.5);
    gold+=fill(abs(gem.x)*.9+abs(gem.y)-.1,aa)*step(.5,mod(cell,2.));
    gold+=line(abs(gem.x)+abs(gem.y)*1.6-.17,.008,aa)*step(mod(cell,2.),.5);
  }
  if(ring==0){
    vec2 s=seal(p,3.1,16.,aa);
    enamelled=1.;gold=s.x;field=s.y;
  }

  float fold=mod(angle+6.2831853,1.5707963);
  vec2 court=r*vec2(sin(fold),cos(fold));
  vec2 toCourt=court-12.5*vec2(.70710678);
  float dCourt=length(toCourt);
  if(dCourt<2.15){
    float n=q==0?12.:q==1?8.:q==2?6.:5.;
    vec2 s=seal(toCourt,2.15,n,aa);
    enamelled=1.;gold=s.x;field=s.y;tile=ENAMEL[q];
    seam=0.;lip=0.;
  }
  float foldAxis=mod(angle+.78539816+6.2831853,1.5707963)-.78539816;
  vec2 toPost=r*vec2(sin(foldAxis),cos(foldAxis))-vec2(0.,12.5);
  float dPost=length(toPost);
  if(dPost<1.2){
    vec2 s=seal(toPost,1.2,4.,aa);
    enamelled=1.;gold=s.x;field=s.y;tile=mix(ENAMEL[q],ENAMEL[(q+1)%4],.5);
  }
  float dShard=length(court-4.9*vec2(.70710678));
  if(dShard<1.25){
    enamelled=1.;field=.7;tile=ENAMEL[3];
    gold=line(dShard-1.17,.03,aa)+line(dShard-1.02,.012,aa);
  }

  gold=clamp(gold,0.,1.);
  float scrape=smoothstep(.56,.74,near.b*.45+mid.b*.55+.12*(h1-.5));
  float flake=smoothstep(.60,.70,mid.b*.7+near.b*.35);
  tile*=field*mix(.7,1.25,near.b);
  vec3 inlay=mix(tile,base*.75,flake*.75);
  float metal=gold*enamelled*(1.-scrape*.55);
  inlay=mix(inlay,vec3(.62,.41,.17)*mix(.7,1.1,near.b),metal);
  base=mix(base,inlay,enamelled);
  slope*=mix(1.,.38,enamelled);

  float gritty=smoothstep(1.5,.0,abs(r-21.6));
  float pool=smoothstep(.585,.625,broad.b*.72+mid.b*.28+(stone?(h3-.5)*.10:-.02)-.25*lip+.02*near.b)*(1.-gritty*.5);
  float damp=smoothstep(.50,.62,broad.b*.72+mid.b*.28+(stone?(h3-.5)*.10:-.02));
  base*=mix(1.,.62,damp);
  base*=mix(1.,.72,pool);
  slope*=1.-.93*pool;
  slope+=pool*.006*vec2(sin(p.x*7.+clock*1.1+p.y*3.),cos(p.y*8.-clock*.9));

  vec2 f2=court;
  float shade=1.;
  vec2 a1=13.6*vec2(.49242356,.87035570),a2=13.6*vec2(.87035570,.49242356),a3=18.2*vec2(.92718385,.37460659);
  shade*=1.-.74*exp(-max(0.,length(f2-a1)-1.25)*1.7);
  shade*=1.-.74*exp(-max(0.,length(f2-a2)-1.25)*1.7);
  shade*=1.-.74*exp(-max(0.,length(f2-a3)-1.1)*1.9);
  float shardUp=q==0?shards.x:q==1?shards.y:q==2?shards.z:shards.w;
  shade*=1.-.62*shardUp*exp(-max(0.,dShard-.8)*2.1);
  shade*=1.-.66*heart*exp(-max(0.,r-1.1)*1.9);

  float closing=smoothstep(${float(arenaRadius - 0.05)},${float(arenaRadius - 1)},ground);
  float scorch=exp(-rest*mix(3.5,.95,closing))*mix(.5,1.,closing);
  base*=mix(vec3(1.),vec3(.16,.11,.11),clamp(scorch*1.1,0.,1.));
  diffuseColor.rgb=base;
  float veins=1.-smoothstep(.0,.16,abs(mid.b-.5+(near.b-.5)*.25));
  float heat=(veins*exp(-rest*1.5)*closing+max(seam,0.)*exp(-rest*1.1)*closing*1.3+exp(-rest*9.)*mix(.7,1.5,closing));
  float gloss=clamp(enamelled*.55*(1.-flake)+damp*.35,0.,1.);
`;

const mirrored = `
  vec3 eye=normalize(cameraPosition-vWorldAt);
  vec3 up=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 bounceWay=reflect(-eye,normalize(mix(vec3(0.,1.,0.),up,.5)));
  vec3 seen=heaven(bounceWay,mix(.55,.04,pool));
  if(mirrorWeight>0.){
    vec2 at=vec2(gl_FragCoord.x,pixels.y-gl_FragCoord.y)/pixels+slope*vec2(.05,.09);
    float spread=mix(.011,.0012,pool);
    vec3 image=texture2D(mirrorImage,at).rgb*.4;
    image+=.15*texture2D(mirrorImage,at+vec2(spread,spread*1.7)).rgb;
    image+=.15*texture2D(mirrorImage,at+vec2(-spread,-spread*1.7)).rgb;
    image+=.15*texture2D(mirrorImage,at+vec2(-spread*.6,spread*2.6)).rgb;
    image+=.15*texture2D(mirrorImage,at+vec2(spread*.6,-spread*2.6)).rgb;
    seen=mix(seen,image,mirrorWeight);
  }
  seen=min(seen,vec3(1.25,1.1,.92));
  float graze=pow(1.-clamp(dot(eye,up),0.,1.),2.6);
  float shine=max(pool*(.13+.72*graze),gloss*(.03+.42*graze));
  shine=max(shine,metal*.35);
  reflectedLight.indirectDiffuse*=shade;
  reflectedLight.directDiffuse*=mix(1.,shade,.35);
  vec3 sheen=mix(vec3(1.),vec3(1.,.72,.38),metal);
  reflectedLight.indirectSpecular=seen*sheen*shine*mix(.5,1.,shade);
  reflectedLight.directSpecular=min(reflectedLight.directSpecular*mix(1.,.3,max(pool,enamelled)),vec3(.8,.62,.4)*mix(1.,.3,pool));
  reflectedLight.directDiffuse*=1.-shine*.7;
  reflectedLight.indirectDiffuse*=1.-shine*.7;
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.2,.28,.04)*exp(-rest*.75)*mix(.15,1.,closing);
  totalEmissiveRadiance+=mix(vec3(.9,.10,.005),vec3(1.5,.52,.09),clamp(heat-.5,0.,1.))*clamp(heat,0.,1.4);
`;

/** The paving: laid out in rings, so a glance at the ground says where the Heart is and which court is near. */
export const floorMesh = (light: Air, grain: T.Texture) => {
  const material = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, fog: false });

  const mirrorImage: T.IUniform<T.Texture | null> = { value: null };

  const uniforms = {
    quarry: { value: grain },
    mirrorImage,
    mirrorWeight: { value: 0 },
    pixels: { value: new T.Vector2(1, 1) },
    shards: { value: new T.Vector4(1, 1, 1, 1) },
    heart: { value: 1 },
  };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFloor;varying vec3 vWorldAt;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWorldAt=(modelMatrix*vec4(position,1.)).xyz;vFloor=vWorldAt.xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vWorldAt;${airUniforms}${layout}${pattern}`,
      )
      .replace("void main() {", `${airCode}void main() {`)
      .replace("#include <map_fragment>", surface)
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor=mix(mix(.9,.62,worn),.34,gloss);roughnessFactor=mix(roughnessFactor,.07,pool);roughnessFactor=mix(roughnessFactor,.3,metal);",
      )
      .replace(
        "#include <normal_fragment_maps>",
        "normal=normalize((viewMatrix*vec4(normalize(vec3(-slope.x,1.,-slope.y)),0.)).xyz);",
      )
      .replace("#include <aomap_fragment>", mirrored)
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight=veil(outgoingLight,vWorldAt,${hazeDensity.toFixed(5)});\n#include <opaque_fragment>`,
      );
  };

  const mesh = new T.Mesh(
    new T.CircleGeometry(arenaRadius + 0.1, 128).rotateX(-Math.PI / 2),
    material,
  );

  mesh.receiveShadow = true;

  return { mesh, uniforms };
};
