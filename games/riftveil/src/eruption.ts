import * as T from "three";
import { detailLayer } from "./silhouette.ts";

const palette = `
uniform float age;
uniform vec3 shadow, body, light;
vec3 pigment(float value){
  float aa = clamp(fwidth(value), .012, .08);
  vec3 col = mix(shadow, body, smoothstep(.28-aa, .28+aa, value));
  col = mix(col, light, smoothstep(.58-aa, .58+aa, value));
  return mix(col, vec3(1.,.99,.95), smoothstep(.83-aa, .83+aa, value));
}
float hash(vec2 p){
  vec3 a = fract(p.xyx * vec3(.1031,.103,.0973));
  a += dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}`;

const crown = `
uniform float age, reach;
uniform int spell;
varying vec4 stroke;
varying float fade;
varying vec3 eyePoint;
varying float silhouette;
void main(){
  float id=float(gl_InstanceID);
  float seed=fract(.618034*id+.41);
  float size=fract(.754878*id+.09);
  float u=uv.y, v=uv.x*2.-1.;
  float t=clamp((age-.095*seed)*1.16,0.,1.);
  if(t<=0.||t>=.89){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float throwOut=1.-pow(max(0.,1.-t*2.65),3.);
  float rise=smoothstep(0.,.24,t)*(1.-smoothstep(.26,.83,t));
  float wave=sin(u*3.14159);
  float phi=id*2.399963;
  float width=(.19+.22*size)*(1.-u*.89);
  float root=.17+.28*seed+.058*v;
  float r=throwOut*mix(root,.7+.34*size,u)+.063*wave;
  float h=u*(.72+seed*2.36)*rise;
  float curl=(seed-.5)*.58*u+.19*u*u;
  if(spell==0){
    width=(.37+.18*size)*(1.-u*.84);
    r=throwOut*(.74+.22*u+.042*size)+.033*wave;
    curl=1.11*u+.56*t;
    h=rise*(.11+u*(.37+.78*seed)+.2*wave);
  }else if(spell==7){
    r=throwOut*mix(root*.65,.66+.34*size,u);
    h*=.41;
    h+=rise*wave*.68;
    width*=1.23;
    curl*=.13;
  }else if(spell==5){
    r=throwOut*(.045+u*(.64+.29*size));
    width*=.58;
    h*=.29;
    curl*=.28;
  }
  if(id>=18.){
    float fall=t*(.8+.7*size);
    float jet=clamp(fall-(1.-u)*(.05+.21*seed),0.,1.);
    r=(.15+.94*(1.-pow(1.-jet,3.)))*(.69+.45*size);
    h=max(0.,jet*((spell==7?14.:8.)*seed+2.5-10.*jet));
    if(spell==0){curl=jet*1.9; h*=.67;}
    else {curl=.36*jet*(size-.5);}
    width=.04*wave*(1.-.59*u);
    h+=v*width*2.;
  }
  float theta=phi+curl+v*width;
  r+=.023*sin(7.*u+id+3.*v)*wave;
  h+=.092*sin(id+v*4.+u*6.)*wave*rise;
  vec3 point=vec3(reach*r*cos(theta),.044+h,reach*r*sin(theta));
  vec4 eye=modelViewMatrix*vec4(point,1.);
  eyePoint=eye.xyz;
  vec3 center=modelViewMatrix[3].xyz;
  float across=abs(eye.x*max(.1,-center.z)/max(.1,-eye.z)-center.x);
  silhouette=spell==0 ? 1.-smoothstep(.22,1.24,across) : 0.;
  float nearSide=(eye.z-modelViewMatrix[3].z)/reach;
  gl_Position=projectionMatrix*eye;
  stroke=vec4(v,u,seed,step(18.,id));
  fade=smoothstep(.0,.047,t)*(1.-smoothstep(.44,.89,t));
  fade*=1.-.84*smoothstep(.04,.55,nearSide);
  if(spell==0) fade*=.82-.48*silhouette;
}`;

const spray = `${palette}
varying vec4 stroke;
varying float fade;
varying vec3 eyePoint;
varying float silhouette;
void main(){
  float v=stroke.x, u=stroke.y, seed=stroke.z;
  vec2 p=vec2(v*3.4+seed*78.,u*4.-age*3.);
  float grain=noise(p);
  float field, heat;
  if(stroke.w>.5){
    field=.82-abs(v)-.19*(grain+.33);
    heat=.38+.63*u;
  }else{
    grain+=.45*noise(p*2.7)+.21*noise(p*6.);
    float curl=sin(7.*u+seed*41.)*.14;
    float d=abs(v+curl)+.21*u+.41*(grain-.77);
    float gaps=smoothstep(.27,.84,age);
    field=min(.93-d,1.01-u-.43*(grain-.63));
    field-=gaps*(.26+grain);
    heat=.35+.55*(1.-u)+.38*(grain-.81)+.18*v;
  }
  float aa=clamp(fwidth(field)*.57,.009,.18);
  float edge=1.-smoothstep(.025,.12,field);
  float highlight=1.-smoothstep(.009,.052,abs(field-.135));
  vec3 n=normalize(cross(dFdx(eyePoint),dFdy(eyePoint)));
  float facing=clamp(abs(dot(normalize(eyePoint),n)),0.,1.);
  float shine=pow(1.-facing,2.);
  float curlLight=dot(n,normalize(vec3(-.52,.67,.44)));
  float fold=.13*curlLight+.14*shine+.08*cos(6.*v+5.*u+seed);
  vec3 col=pigment(heat-.6*edge+.31*highlight+fold);
  col*=.71+.26*facing+.15*curlLight;
  col+=light*shine*.42;
  float alpha=smoothstep(-aa,aa,field)*fade*smoothstep(0.,.13,u);
  alpha*=smoothstep(2.2,5.6,1./gl_FragCoord.w);
  col=mix(col,col*vec3(.32,.71,.86),silhouette*.82);
  gl_FragColor=vec4(col,alpha*(.88-.34*silhouette));
  #include <colorspace_fragment>
}`;

const imprint = `${palette}
varying vec2 point;
uniform float arena;
uniform int spell;
varying vec2 world;
void main(){
  float dist=length(point);
  vec2 dir=point/max(.01,dist);
  float spread=1.-pow(max(0.,1.-age*3.4),3.);
  vec2 p=dir*8.+point*4.;
  float streaks=noise(p)*.59+noise(p*2.6)*.29+noise(point*41.)*.12;
  float contour=spread*(.69+.52*streaks)-dist;
  float erosion=smoothstep(.24,1.,age);
  float field=min(contour,dist-.09-.95*erosion+.45*(streaks-.48));
  float aa=clamp(fwidth(field)*.55,.005,.074);
  float rim=1.-smoothstep(.0,.034,abs(contour-.05));
  float heat=.24+streaks*.53+rim*.47+.26*(1.-spread)-erosion*.42;
  vec3 col=pigment(heat-.53*(1.-smoothstep(.0,.033,field)));
  float alpha=smoothstep(-aa,aa,field)*(.3+.53*rim+.26*streaks);
  alpha*=(1.-smoothstep(.67,1.,age))*(1.-smoothstep(arena-.12,arena,length(world)));
  if(spell==0) alpha*=mix(.22,.83,smoothstep(.18,.67,dist));
  gl_FragColor=vec4(col,alpha);
  #include <colorspace_fragment>
}`;

const colors = (spell: number) => {
  if (spell === 0) {
    return [0x13_3d_80, 0x0a_94_e7, 0x69_f7_ff] as const;
  }

  if (spell === 5) {
    return [0x36_11_78, 0x91_53_f5, 0xed_b3_ff] as const;
  }

  return [0x7a_13_29, spell === 7 ? 0xfa_39_0e : 0xff_67_0e, 0xff_ce_38] as const;
};

export const eruption = (
  parent: T.Group,
  spell: number,
  reach: number,
  age: { value: number },
  arena: { value: number },
) => {
  const [shadow, body, light] = colors(spell);

  const settings = {
    depthWrite: false,
    transparent: true,
    uniforms: {
      age,
      arena,
      reach: { value: reach },
      spell: { value: spell },
      shadow: { value: new T.Color(shadow) },
      body: { value: new T.Color(body) },
      light: { value: new T.Color(light) },
    },
  };

  const pool = new T.Mesh(
    new T.PlaneGeometry(2 * reach, 2 * reach),
    new T.ShaderMaterial({
      ...settings,
      vertexShader: `
        varying vec2 point,world;
        void main(){
          point=2.*uv-1.;
          world=(modelMatrix*vec4(position,1.)).xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: imprint,
    }),
  );

  pool.rotation.x = -Math.PI / 2;
  pool.renderOrder = 1;
  parent.add(pool);

  const plane = new T.PlaneGeometry(1, 1, 4, 10);
  const g = new T.InstancedBufferGeometry();
  g.setIndex(plane.index);
  g.setAttribute("position", plane.getAttribute("position"));
  g.setAttribute("uv", plane.getAttribute("uv"));
  g.instanceCount = 66;

  const wave = new T.Mesh(
    g,
    new T.ShaderMaterial({
      ...settings,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: crown,
      fragmentShader: spray,
    }),
  );

  wave.layers.set(detailLayer);
  wave.frustumCulled = false;
  wave.renderOrder = 3;
  parent.add(wave);

  if (spell === 7) {
    debris(parent, reach, age);
  }
};

const debris = (parent: T.Group, reach: number, age: { value: number }) => {
  const stone = new T.IcosahedronGeometry();
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", stone.getAttribute("position"));
  geometry.setAttribute("normal", stone.getAttribute("normal"));
  geometry.instanceCount = 52;

  const chunks = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { age, reach: { value: reach } },
      vertexShader: `
        uniform float age,reach;
        varying float lit,heat;
        varying vec3 local;
        mat2 rotate(float a){
          float c=cos(a),s=sin(a);
          return mat2(c,-s,s,c);
        }
        void main(){
          float id=float(gl_InstanceID);
          float seed=fract(id*.754877+.45);
          float scale=fract(id*.4142+.5);
          float a=id*2.39996;
          float t=clamp((age-.13*seed)*1.16,0.,1.);
          float r=reach*(.27+(.49+.56*scale)*(1.-exp(-4.*t)));
          float h=t*(4.+7.*seed)-12.*t*t;
          vec3 p=position*vec3(.54+.4*seed,1.15+.52*seed,.88);
          p.x+=p.y*(seed-.5)*.7;
          vec3 n=normal;
          mat2 tilt=rotate(t*(6.+seed*13.)+id);
          p.xy=tilt*p.xy;
          n.xy=tilt*n.xy;
          p.xz=rotate(a)*p.xz;
          n.xz=rotate(a)*n.xz;
          lit=dot(n,normalize(vec3(.45,.87,.3)));
          heat=1.-smoothstep(.12,.91,t);
          local=position;
          local.xy=rotate(24.*seed)*local.xy;
          p*=(.054+.24*scale*scale)*smoothstep(0.,.09,t)*heat;
          p+=vec3(cos(a)*r,h,sin(a)*r);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        varying float heat,lit;
        varying vec3 local;
        void main(){
          vec3 rock=mix(vec3(.022,.007,.031),vec3(.27,.052,.024),smoothstep(.25,.3,lit));
          float vein=abs(local.y+.18*sin(local.z*9.)+.35*local.x+.12*sin(local.x*22.));
          float crack=1.-smoothstep(.015,.086,vein);
          float edge=smoothstep(.94,1.,length(local));
          vec3 fire=mix(vec3(1.,.12,.005),vec3(1.,.85,.24),crack*crack);
          gl_FragColor=vec4(rock+fire*(crack+.65*edge)*heat,1.);
          #include <colorspace_fragment>
        }`,
    }),
  );

  chunks.layers.set(detailLayer);
  chunks.frustumCulled = false;
  parent.add(chunks);
};
