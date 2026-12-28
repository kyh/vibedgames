import * as T from "three";

const vertexShader = `
uniform float age, reach;
uniform int spell;
varying vec4 brush;
varying float fade;
const float tau=6.2831853;
void main(){
 float id=float(gl_InstanceID);
 float seed=fract(0.381966*id+.117);
 float rnd=fract(17.37*seed+id*.12);
 float a=2.39996*id, u=uv.x, v=2.*uv.y-1.;
 float t=clamp((age-.135*rnd)*1.16,0.,1.);
 float bloom=1.-pow(1.-t,4.);
 float tail=1.-smoothstep(.23,1.,t);
 float r=reach*bloom, h=0.;
 float arc=sin(3.14159*u);
 float layer=0.;
 fade=tail*smoothstep(0.,.085,t);
 if(id<16.){
   float wave=.35+.65*seed;
   float lift=arc*wave*(1.-t*t);
   float edge=.5+.5*v;
   a+=u*.92+1.26*t;
   r*=.69+.29*u+.05*lift;
   h=.06+lift*(.36+edge*1.85);
   if(spell==0){
     a+=u*.58+t*1.2;
     h+=lift*edge*(.67+.4*sin(14.*u+id-8.*t));
     r*=.93+.07*edge;
   }else if(spell==1){
     a+=u*.49+t*.54;
     r*=.47+.6*u+.17*edge*arc;
     h=.08+lift*(.45+2.46*edge)+u*u*wave*tail;
   }else if(spell==2){
     h=.04+lift*(.12+edge*1.12);
     r=reach*(.44+.52*bloom)*(.8+.16*u);
   }else if(spell==5){
     a=id*2.39996+.22*sin(u*12.+seed*16.)+.07*sin(u*36.+id+4.*t);
     r*=u;
     h=.13+lift*(.24+.62*edge)+1.75*wave*pow(1.-u,6.);
     a+=v*.036*arc;
   }else if(spell==6){
     a+=u*2.7-6.*t;
     r=reach*(1.-.94*t)*(.15+.84*u);
     h=.12+u*u*3.1+v*lift*.8;
   }else{
     a+=.21*sin(u*6.+id);
     r*=.06+.88*u+.075*v*arc;
     h=.1+lift*(.46+edge*3.7);
   }
 }else if(id<88.){
   layer=1.;
   float travel=clamp(t*(.9+.47*rnd)+u*(.053+.14*seed)*tail,0.,1.);
   r=reach*(.14+travel*(.41+seed));
   h=.09+travel*((spell==7?14.:8.)*rnd+1.9)-travel*travel*8.;
   if(spell==6){a-=travel*6.;r=reach*(1.-travel);h=.2+travel*3.;}
   if(spell==2){r=reach*(.6+.4*travel);h*=.64;}
   float sweep=arc*(.24+.76*u);
   h+=sweep*(.043+.17*seed+v*(.013+.046*rnd));
   a+=sweep*(.065*sin(id)+.012*v)+t*(seed-.5);
   fade=smoothstep(.0,.04,t)*(1.-smoothstep(.24,.88,t));
 }else{
   layer=2.;
   r=reach*(.32+.56*seed)*(.52+.48*bloom);
   h=.06+t*(.28+rnd*1.47);
   if(spell==7){h*=1.76;}
   if(spell==6){r*=1.-t;a-=t*3.;}
   fade=smoothstep(.04,.32,t)*(1.-smoothstep(.45,1.,t));
 }
 vec4 eye=modelViewMatrix*vec4(r*cos(a),h,r*sin(a),1.);
 if(layer>1.5)eye.xy+=(uv-.5)*vec2(2.7,1.9)*(.6+seed)*(.4+t);
 brush=vec4(u,v,seed,layer);
 gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `
uniform vec3 tint;
uniform float age;
uniform int spell;
varying vec4 brush;
varying float fade;
void main(){
 float u=brush.x,v=brush.y,s=brush.z;
 float ripple=sin(17.*u+s*56.-age*9.)*.12+sin(33.*u+v*4.+age*8.)*.056;
 float edge=abs(v+ripple);
 float hot=1.-smoothstep(.02,.24,abs(v+.45+ripple));
 vec3 hue=tint*tint;
 if(spell==7||spell==1)hue=mix(vec3(1.,.032,.003),vec3(1.,.68,.027),.5-.48*v);
 if(spell==5)hue=vec3(.47,.07,1.);
 float alpha=smoothstep(.0,.13,u)*(1.-smoothstep(.68,1.,u));
 alpha*=.76*(1.-smoothstep(.43,1.,edge))+.22*hot;
 vec3 color=mix(hue,vec3(1.),.92*hot+.06);
 if(brush.w>1.5){
   float d=length(vec2(2.*u-1.,v))+ripple;
   alpha=(1.-smoothstep(.05,.97,d))*(spell==7?.72:.38);
   color=mix(hue,vec3(.018,.011,.029),smoothstep(.18,.79,age));
   if(spell==2)color=vec3(.46,.93,1.);
 }else if(brush.w>.5){
   alpha=(1.-smoothstep(.08,.92,edge))*smoothstep(.0,.52,u)*(1.-smoothstep(.82,1.,u));
   color=mix(hue,vec3(1.),u*u);
 }
 gl_FragColor=vec4(color,alpha*fade*smoothstep(1.,4.1,1./gl_FragCoord.w));
 #include <colorspace_fragment>
}`;

export const plumes = (
  parent: T.Group,
  spell: number,
  reach: number,
  tint: T.Color,
  age: { value: number },
) => {
  const plane = new T.PlaneGeometry(1, 1, 32, 4);
  const g = new T.InstancedBufferGeometry();
  g.setIndex(plane.index);
  g.setAttribute("position", plane.getAttribute("position"));
  g.setAttribute("uv", plane.getAttribute("uv"));
  g.instanceCount = 112;

  const surface = new T.Mesh(
    g,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { age, reach: { value: reach }, tint: { value: tint }, spell: { value: spell } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );

  surface.frustumCulled = false;
  surface.renderOrder = 2;
  parent.add(surface);
};
