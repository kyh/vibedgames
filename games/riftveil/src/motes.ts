import * as T from "three";
import { detailLayer } from "./silhouette.ts";

const clusterSize = 17;

const vertexShader = `
uniform float age, radius, spin;
uniform int kind;
varying vec4 fleck;
varying vec2 local;
float hash(float k){ return fract(sin(k*4.931+spin)*4198.127); }
void main(){
 float id=float(gl_InstanceID);
 float seed=hash(id+18.), size=hash(id+164.), delay=hash(id+3.);
 float born=.19*delay*delay;
 float u=max(0.,age-born);
 float life=min(1.,u/(.53+.46*seed));
 if(u<=0.||life>=1.){
   gl_Position=vec4(2.,2.,2.,1.);
   return;
 }
 float cluster=floor(id/${clusterSize}.);
 float angle=cluster*2.39996+spin+(seed-.5)*.48;
 float speed=hash(cluster+182.)*.54+.46;
 float travel=1.-exp(-4.8*u);
 float fraction=radius>.1?radius:1.;
 float r=fraction*speed*(.15+travel*(.64+.76*size));
 float height=.11+(3.2+7.1*hash(id+44.))*u-8.9*u*u;
 float twist=angle+3.6*seed+u*(10.+9.*size);
 if(kind==1||kind==7){
   height+=u*(kind==7?6.:2.3)*speed;
   angle+=.26*u;
 }else if(kind==2){
   height=.1+u*(5.+6.*seed)-9.*u*u;
   r=radius*(.44+.6*travel)*(.64+.46*speed);
 }else if(kind==5){
   height=.13+u*(16.*size-2.6)-8.*u*u;
   r*=.28+.72*seed;
 }else if(kind==6){
   angle+=4.*travel;
   r=radius*(1.-travel*.86)*(.5+.62*speed);
   height=.15+seed*2.7*(1.-life);
 }else if(kind==8){
   height=1.05+u*(6.*seed-1.)-4.*u*u;
   r*=.84;
 }else{
   angle+=travel*.81;
   height+=.37*travel;
 }
 vec3 origin=vec3(cos(angle)*r,height,sin(angle)*r);
 vec4 eye=modelViewMatrix*vec4(origin,1.);
 if(height<=.02||eye.z>=-1.8){
   gl_Position=vec4(2.,2.,2.,1.);
   return;
 }
 float style=hash(id+381.);
 float petal=step(.78,style);
 float flash=1.-step(.09,style);
 float spinPhase=twist*mix(.31,.79,style)+seed*31.;
 float flutter=sin(spinPhase);
 eye.xy+=petal*travel*vec2(.29*flutter,.17*cos(spinPhase));
 float width=(.011+.022*seed+petal*(.022+.044*delay)+flash*.068)*(.59+.41*speed);
 float stretch=1.+.35*delay;
 if(petal>.5){
   stretch=1.27+1.25*size;
   if(kind==2||kind==5)stretch*=1.34;
 }else if(flash<.5){
   stretch+=3.6*(1.-smoothstep(.0,.32,u))*size;
 }
 if(kind==8)width*=.75;
 vec2 p=position.xy*width*vec2(mix(1.,.24+.76*abs(flutter),petal),stretch);
 vec3 velocity=vec3(cos(angle),1.2+seed-3.*u,sin(angle));
 vec2 axis=(modelViewMatrix*vec4(velocity,0.)).xy;
 float a=petal>.5?spinPhase+.7*flutter:atan(-axis.x,axis.y+.00001);
 if(flash>.5)a=.25*seed;
 eye.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
 float weight=smoothstep(.0,.042,u)*(1.-smoothstep(.58,1.,life));
 fleck=vec4(seed,style,weight*smoothstep(.02,.21,height),.5+.5*cos(twist));
 local=position.xy;
 gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `
uniform vec3 tint;
uniform int kind;
varying vec4 fleck;
varying vec2 local;
void main(){
 float x=local.x,y=local.y;
 float d=length(local);
 float edge=1.-smoothstep(.06,1.,d);
 vec3 hue=tint;
 if(kind==7||kind==1)hue=mix(vec3(.98,.041,.002),vec3(1.,.77,.075),fleck.x);
 if(kind==5)hue=vec3(.52,.089,1.);
 vec3 col=mix(hue,vec3(1.),.84*fleck.w*(1.-d*.6));
 if(fleck.y>.78){
   float bend=(.19+.36*fleck.x)*(1.-y*y);
   float rib=x+bend-.19;
   float span=(.57+.17*y)*sqrt(max(0.,1.-y*y));
   float rim=abs(rib)+.065*sin(10.*y+fleck.x*17.);
   edge=(1.-smoothstep(span-.17,span+.12,rim))*(1.-smoothstep(.66,1.,abs(y)));
   float sheen=1.-smoothstep(.0,.13,abs(rib+.08));
   col=mix(hue*(.42+.56*fleck.w),vec3(1.),.12+.52*sheen*fleck.w+.25*y*y);
   if(kind==7&&fleck.x<.15)col*=.058;
   edge*=.56+.44*fleck.w;
 }else if(fleck.y<.09){
   float ray=min(abs(x),abs(y));
   float core=1.-smoothstep(.0,.28,d);
   edge=(core+.93*exp(-21.*ray)+.24*edge)*(1.-smoothstep(.18,1.,d))*(.28+.72*fleck.w);
   col=mix(hue,vec3(1.),.57+.43*core);
 }
 gl_FragColor=vec4(col,edge*fleck.z*smoothstep(1.8,5.2,1./gl_FragCoord.w));
 #include <colorspace_fragment>
}`;

const kinds = ["nova", "blast", "frost", "mend", "ward", "storm", "vortex", "meteor"];

export const motes = (
  scene: T.Scene,
  x: number,
  z: number,
  c: number,
  spell: string,
  reach: number,
) => {
  const kind = kinds.indexOf(spell);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.instanceCount = kind === -1 ? 96 : 21 * clusterSize;
  const age = { value: 0 };

  const sprites = new T.Mesh(
    g,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      uniforms: {
        age,
        spin: { value: Math.random() * 6.28 },
        radius: { value: reach },
        kind: { value: kind === -1 ? 8 : kind },
        tint: { value: new T.Color(c) },
      },
    }),
  );

  sprites.position.set(x, 0, z);
  sprites.layers.set(detailLayer);
  sprites.frustumCulled = false;
  sprites.renderOrder = 5;
  scene.add(sprites);

  return { sprites, age, duration: kind === -1 ? 0.48 : 1.12 };
};
