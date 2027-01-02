import * as T from "three";
import { detailLayer } from "./silhouette.ts";

const vertexShader = `
uniform float age, reach;
varying vec4 brush;
varying float fade;
void main(){
 float id=float(gl_InstanceID);
 float seed=fract(0.381966*id+.117);
 float rnd=fract(17.37*seed+id*.12);
 float a=2.39996*id, u=uv.x, v=2.*uv.y-1.;
 float t=clamp((age-.135*rnd)*1.16,0.,1.);
 if(t<=0.||t>=1.){
   gl_Position=vec4(2.,2.,2.,1.);
   return;
 }
 float bloom=1.-pow(1.-t,4.);
 float tail=1.-smoothstep(.23,1.,t);
 float r, h;
 float arc=sin(3.14159*u);
 float layer=0.;
 fade=tail*smoothstep(0.,.085,t);
 if(id<16.){
   float wave=.35+.65*seed;
   float lift=arc*wave*(1.-t*t);
   float edge=.5+.5*v;
   a+=u*.92+1.26*t;
   h=.04+lift*(.12+edge*1.12);
   r=reach*(.44+.52*bloom)*(.8+.16*u);
 }else if(id<88.){
   layer=1.;
   float travel=clamp(t*(.9+.47*rnd)+u*(.053+.14*seed)*tail,0.,1.);
   r=reach*(.6+.4*travel);
   h=(.09+travel*(8.*rnd+1.9)-travel*travel*8.)*.64;
   float sweep=arc*(.24+.76*u);
   h+=sweep*(.043+.17*seed+v*(.013+.046*rnd));
   a+=sweep*(.065*sin(id)+.012*v)+t*(seed-.5);
   fade=smoothstep(.0,.04,t)*(1.-smoothstep(.24,.88,t));
 }else{
   layer=2.;
   r=reach*(.32+.56*seed)*(.52+.48*bloom);
   h=.06+t*(.28+rnd*1.47);
   fade=smoothstep(.04,.32,t)*(1.-smoothstep(.45,1.,t));
 }
 vec4 eye=modelViewMatrix*vec4(r*cos(a),h,r*sin(a),1.);
 if(layer>1.5)eye.xy+=(uv-.5)*vec2(2.3,1.6)*(.6+seed)*(.4+t);
 fade*=1.-.68*smoothstep(.08,.6,(eye.z-modelViewMatrix[3].z)/reach);
 brush=vec4(u,v,seed,layer);
 gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `
uniform vec3 tint;
uniform float age;
varying vec4 brush;
varying float fade;
void main(){
 float u=brush.x,v=brush.y,s=brush.z;
 float ripple=sin(17.*u+s*56.-age*9.)*.12+sin(33.*u+v*4.+age*8.)*.056;
 float edge=abs(v+ripple);
 vec3 hue=tint*tint;
 float alpha;
 vec3 color;
 if(brush.w>1.5){
   float d=length(vec2(2.*u-1.,v))+ripple;
   alpha=(1.-smoothstep(.05,.97,d))*.28;
   color=vec3(.46,.93,1.);
 }else if(brush.w>.5){
   alpha=(1.-smoothstep(.08,.92,edge))*smoothstep(.0,.52,u)*(1.-smoothstep(.82,1.,u));
   color=mix(hue,vec3(1.),u*u);
 }else{
   float hot=1.-smoothstep(.02,.24,abs(v+.45+ripple));
   alpha=smoothstep(.0,.13,u)*(1.-smoothstep(.68,1.,u));
   alpha*=.76*(1.-smoothstep(.43,1.,edge))+.22*hot;
   color=mix(hue,vec3(1.),.92*hot+.06);
 }
 gl_FragColor=vec4(color,alpha*fade*smoothstep(2.,5.,1./gl_FragCoord.w));
 #include <colorspace_fragment>
}`;

export const plumes = (parent: T.Group, reach: number, tint: T.Color, age: { value: number }) => {
  const plane = new T.PlaneGeometry(1, 1, 16, 1);
  const g = new T.InstancedBufferGeometry();
  g.setIndex(plane.index);
  g.setAttribute("position", plane.getAttribute("position"));
  g.setAttribute("uv", plane.getAttribute("uv"));
  g.instanceCount = 100;

  const surface = new T.Mesh(
    g,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { age, reach: { value: reach }, tint: { value: tint } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );

  surface.layers.set(detailLayer);
  surface.frustumCulled = false;
  surface.renderOrder = 2;
  parent.add(surface);
};
