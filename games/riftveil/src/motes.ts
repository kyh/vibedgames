import * as T from "three";

const vertexShader = `
uniform float age, radius, spin;
uniform int kind;
varying vec4 fleck;
varying vec2 local;
float hash(float k){ return fract(sin(k*4.931+spin)*4198.127); }
void main(){
 float id=float(gl_InstanceID);
 float seed=hash(id+18.), size=hash(id+164.), delay=hash(id+3.);
 float cluster=floor(id/17.);
 float angle=cluster*2.39996+spin+(seed-.5)*.48;
 float speed=hash(cluster+182.)*.54+.46;
 float born=.19*delay*delay;
 float u=max(0.,age-born);
 float life=min(1.,u/(.53+.46*seed));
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
 float coarse=step(.86,size);
 float width=(.009+.02*seed+coarse*.028)*(.55+.45*speed);
 float stretch=1.15+2.08*delay;
 if(kind==2||kind==5)stretch*=1.56;
 if(kind==8)width*=.75;
 vec2 p=position.xy*width*vec2(1.,stretch);
 float a=twist+cos(twist)*u;
 eye.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
 float weight=smoothstep(.0,.042,u)*(1.-smoothstep(.58,1.,life));
 fleck=vec4(seed,coarse,weight*smoothstep(.02,.21,height),.5+.5*cos(twist));
 local=position.xy;
 gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `
uniform vec3 tint;
uniform int kind;
varying vec4 fleck;
varying vec2 local;
void main(){
 float shape=abs(local.x)+abs(local.y)*.84;
 float edge=1.-smoothstep(.61,1.,shape);
 vec3 hue=tint;
 if(kind==7||kind==1)hue=mix(vec3(.98,.041,.002),vec3(1.,.77,.075),fleck.x);
 if(kind==5)hue=vec3(.52,.089,1.);
 vec3 col=mix(hue,vec3(1.),fleck.w*.86);
 if(fleck.y>.5){
    col=local.x>0.?hue*1.35:mix(hue,vec3(1.),fleck.w);
    if(fleck.x<.32)col=vec3(.029,.012,.041);
 }
 gl_FragColor=vec4(col,edge*fleck.z*smoothstep(1.25,3.4,1./gl_FragCoord.w));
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
  g.instanceCount = kind === -1 ? 96 : 540;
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
  sprites.frustumCulled = false;
  sprites.renderOrder = 5;
  scene.add(sprites);

  return { sprites, age, duration: kind === -1 ? 0.48 : 1.12 };
};
