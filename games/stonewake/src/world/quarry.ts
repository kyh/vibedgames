import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const face = `
varying vec2 vUv;
uniform float size;
vec2 hash2(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
float noise(vec2 p,float period){
  vec2 i=floor(p),f=fract(p);
  f=f*f*f*(f*(f*6.-15.)+10.);
  float a=hash2(mod(i,period)).x,b=hash2(mod(i+vec2(1,0),period)).x;
  float c=hash2(mod(i+vec2(0,1),period)).x,d=hash2(mod(i+1.,period)).x;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float fbm(vec2 uv,float period){
  float sum=0.,w=.5;
  for(int i=0;i<6;i++){
    sum+=w*noise(uv*period+float(i)*17.,period);
    period*=2.;
    w*=.5;
  }
  return sum;
}
float cells(vec2 uv,float period){
  vec2 p=uv*period,i=floor(p),f=fract(p);
  float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y);
    float d=length(g+hash2(mod(i+g,period)+5.)-f);
    if(d<a){b=a;a=d;}else b=min(b,d);
  }
  return b-a;
}
float cracks(vec2 uv){
  vec2 bend=vec2(fbm(uv,5.),fbm(uv+.37,5.))-.5;
  float vein=cells(uv+bend*.13,3.);
  float keep=smoothstep(.44,.6,fbm(uv+.71,3.));
  return (1.-smoothstep(0.,.035,vein))*keep;
}
float pits(vec2 uv){
  float p=1.-smoothstep(.06,.2,cells(uv,26.)*.5+.5*noise(uv*40.,40.));
  return p*smoothstep(.45,.62,fbm(uv+.2,6.));
}
float height(vec2 uv){
  float broad=fbm(uv,4.);
  float chisel=noise(vec2(uv.x*9.+uv.y*5.,uv.y*56.-uv.x*23.),1e4);
  float fine=fbm(uv+.5,24.);
  return broad*.55+fine*.34-cracks(uv)*.32-pits(uv)*.2;
}
void main(){
  float e=1./size;
  float h=height(vUv);
  vec2 slope=vec2(height(vUv+vec2(e,0.))-h,height(vUv+vec2(0.,e))-h)/e;
  float tone=fbm(vUv+.13,3.)*.62+fbm(vUv+.81,11.)*.38;
  tone=clamp(.5+(tone-.5)*2.1,0.,1.);
  gl_FragColor=vec4(clamp(.5+slope*.055,0.,1.),tone,clamp(1.-cracks(vUv)*.85-pits(vUv)*.5,0.,1.));
}`;

/** The grain of the stone, cut once as the arena opens: slope, tone and how open the pores are. Repeats each 3 m. */
export const quarry = (renderer: T.WebGLRenderer, size: number) => {
  const target = new T.WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    anisotropy: size > 512 ? 8 : 2,
  });

  const cut = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: { size: { value: size } },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: face,
      depthTest: false,
      depthWrite: false,
    }),
  );

  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  cut.render(renderer);
  renderer.setRenderTarget(before);
  cut.material.dispose();
  cut.dispose();

  return target.texture;
};
