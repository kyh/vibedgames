/**
 * Adapted from "vfx-portal" in GameDev-AI (https://github.com/csdjk/GameDev-AI).
 * Copyright (c) 2026 csdjk. MIT licence; keep this notice with the file.
 */
import * as THREE from "three";

export interface PortalOptions {
  /** Depth of the throat behind the ring. Default 1.2. */
  depth?: number;
  /** The violet inside. Default "#8264ff". */
  inside?: THREE.ColorRepresentation;
  /** In metres. Default 1.15. */
  radius?: number;
  /** The bright ring. Default "#61e8ff". */
  ring?: THREE.ColorRepresentation;
  /** Motes of light, up to 1800. Use 300 on phones. Default 900. */
  sparks?: number;
  /** How fast it turns. Default 0.8. */
  speed?: number;
  /** How tightly the arms wind. Default 4. */
  twirl?: number;
}

const OPEN = 0.9;
const CLOSE = 0.7;
const throatTravel = 2.2;
const funnelLength = 1.4;
const mouthSlope = 0.72;

const noiseField = `
float vortexHash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x+q.y)*q.z);
}
float vortexNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(vortexHash(i),vortexHash(i+vec2(1,0)),f.x),
             mix(vortexHash(i+vec2(0,1)),vortexHash(i+1.),f.x),f.y);
}
float vortexCloud(vec2 p) {
  return .55*vortexNoise(p)+.28*vortexNoise(p*2.07)+.17*vortexNoise(p*4.09);
}
`;

const vortexField = `${noiseField}
vec3 vortex(vec2 p, float t, float twist, vec3 ice, vec3 violet) {
  float r=max(.001,length(p));
  vec2 v=p/r;
  float a=atan(p.y,p.x+.000001);
  float u=a-.33*t+twist*log(r);
  vec2 q=vec2(cos(u),sin(u))*r;
  float n=vortexCloud(3.1*q+vec2(t*.07,0.));
  float band=r+.085*(n-.5)+.018*sin(5.*u+t*.52);
  float side=.5+.5*sin(a+.75+.53*sin(3.*u+.12*t));
  vec3 hue=mix(violet*vec3(1.8,.65,1.),ice,smoothstep(.04,.98,side));
  float fall=exp(-3.5*abs(band-1.));
  float grain=vortexNoise(q*23.+t*.07);
  float wisps=vortexCloud(vec2(5.*n+4.*q.x,band*18.-t*.22));
  float flux=pow(max(.0,.3*n+.7*wisps),3.)*(.4+1.25*grain);
  vec3 light=hue*(.10+flux*2.4)*fall*fall;
  light+=violet*flux*exp(-4.*abs(band-.75))*.54;
  // Nested wave fronts. Use a screen derivative to conserve energy on thin, distant arcs.
  float px=clamp(fwidth(r),.0006,.06);
  float thread=0.;
  for(int i=0;i<7;i++){
    float k=float(i);
    float arc=(k+2.)*a+k*5.73-t*(.36+.08*k)+.9*n;
    float d=r-1.+(.026+.015*k)*sin(arc)+.027*(n-.5)*k;
    float width=.003+px*.64;
    float focus=.5+.5*sin(a*3.+k*1.79-t*.59);
    thread+=(.14+focus*focus)*(.004/width)/(1.+(d*d)/(width*width));
    thread+=.18*exp(-abs(d)*40.)*focus;
  }
  float core=abs(band-1.);
  light+=hue*thread*(.48+1.5*flux);
  light+=(hue+.18)*(.03/(.006+core))*fall*(.18+flux*3.);
  // Faint fine lines on the outer spiral, broken into moving streaks.
  float wave=sin(68.*band+6.*sin(u*3.+t*.17)+n*13.);
  light+=hue*pow(.5+.5*wave,8.)*flux*fall*1.35;
  light*=smoothstep(.32,.83,r);
  float inner=abs(r-.56-.05*sin(2.*u+t*.4));
  light+=violet*exp(-inner*80.)*(.06+flux*.8);
  return light;
}
`;

const portalProjection = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uRadius,uTime;
vec3 localEye() { return -modelViewMatrix[3].xyz*mat3(modelViewMatrix)/dot(modelViewMatrix[0].xyz,modelViewMatrix[0].xyz); }
vec3 portalBasis(vec3 eye) {
  float side=eye.z<0. ? -1. : 1.;
  return vec3(side,1.,side);
}
vec4 onRing(vec3 gate,vec3 basis) {
  return projectionMatrix*modelViewMatrix*vec4(gate.xy*uRadius*basis.xy,0.,gate.z);
}
vec3 aperture(vec3 eye,vec3 p) {
  return vec3(eye.z*p.xy-p.z*eye.xy,(eye.z-p.z)*uRadius);
}
`;

const seamVertex = `${portalProjection}
varying vec2 vLine;
varying float vStrength;
void main(){
  vec3 eye=localEye();
  float grazing=abs(normalize(eye).z);
  vStrength=1.-smoothstep(.005,.09,grazing);
  vLine=position.xy*2.;
  vec3 up=vec3(-eye.y,eye.x,0.)/max(length(eye.xy),.00001);
  vec4 clip=projectionMatrix*modelViewMatrix*vec4(up*vLine.y*uRadius*1.27,1.);
  vec2 axis=(mat3(modelViewMatrix)*up).xy;
  clip.xy+=vec2(axis.y,-axis.x)*vLine.x*.052*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  gl_Position=vStrength>0. ? clip : vec4(2.,2.,2.,1.);
  #include <logdepthbuf_vertex>
}
`;

const seamFragment = `${noiseField}
#include <logdepthbuf_pars_fragment>
uniform float uTime,uDissolve;
uniform vec3 uRing,uPortal;
varying vec2 vLine;
varying float vStrength;
void main(){
  #include <logdepthbuf_fragment>
  float y=vLine.y;
  float n=vortexNoise(vec2(9.*y-uTime,2.*uTime));
  float x=abs(vLine.x+.12*(n-.5));
  float beam=exp(-x*4.)*.48+exp(-x*x*130.)*.92;
  float fade=vStrength*(1.-smoothstep(.56,1.,abs(y)))*(1.-smoothstep(.1,.9,uDissolve));
  vec3 tint=mix(uPortal,uRing,.5+.5*sin(y*7.+n+uTime));
  gl_FragColor=vec4((tint+.12)*beam*fade*(.4+.9*n),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.a=min(1.,max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)))*.85;
}
`;

const funnelPath = `
const float travel=${throatTravel}, funnelLength=${funnelLength}, slope=${mouthSlope};
float axialDepth(float s){return funnelLength*s*(slope+(1.-slope)*s);}
float spiral(float z,float twirl){return twirl*z*(.40+.20*z);}
`;

const funnelVertex = `${portalProjection}
uniform float uDepth;
varying vec3 vSurface,vGate;
varying float vVisibility;
varying vec2 vRing;
void main(){
  vec3 eye=localEye();
  vVisibility=smoothstep(.01,.065,abs(normalize(eye).z));
  vec3 basis=portalBasis(eye);
  vec3 p=position*vec3(uRadius,uRadius,uDepth);
  vSurface=position;
  vGate=aperture(eye*basis,p);
  vRing=onRing(vGate,basis).zw/max(.0001,vGate.z);
  gl_Position=vVisibility>0. ? projectionMatrix*modelViewMatrix*vec4(p*basis,1.) : vec4(2.,2.,2.,1.);
  #include <logdepthbuf_vertex>
}
`;

const funnelFragment = `${noiseField + funnelPath}
#include <logdepthbuf_pars_fragment>
uniform float uTime,uDistanceIn,uTwirl,uDissolve;
uniform vec3 uRing,uPortal;
varying vec3 vSurface,vGate;
varying float vVisibility;
varying vec2 vRing;
vec3 funnelFlow(float r,float angle,float z,float t,float distanceIn,float twist,vec3 ice,vec3 violet,float px) {
  float phase=angle-spiral(z,twist)-t*.56;
  vec2 flow=vec2(cos(phase),sin(phase));
  float travel=z-distanceIn;
  float gas=vortexCloud(flow*1.9+vec2(1.4,.6)*travel);
  float curl=phase+.68*(gas-.5)+.13*sin(2.*phase+travel*3.);
  float arm=.5+.5*cos(3.*curl+.42*sin(curl+travel));
  float fiber=vortexCloud(vec2(7.*cos(curl)+travel*1.6,5.*sin(curl)+travel*3.));
  float ridge=arm*arm*(.15+fiber*1.5);
  float streak=sin(18.*curl+7.*gas+4.*fiber+travel*4.);
  float shimmer=pow(.5+.5*streak,5.)*fiber;
  vec3 hue=mix(violet*vec3(1.38,.65,1.),ice,.5+.46*sin(curl+z*1.3));
  float current=travel*19.+4.*sin(curl)+3.*gas;
  float filament=pow(.5+.5*sin(2.*current+7.*fiber),6.);
  // Keep dark channels between the arms. A bright moving crest traces each fold.
  float detail=1.-smoothstep(.23,.85,px*(19.+8.*twist)/r);
  float crest=.5+.5*cos(9.*travel+2.*gas+.7*sin(3.*curl));
  float veil=.006+.10*gas*gas+.38*ridge*ridge;
  veil+=(.07+.27*crest+detail*(.52*filament+.55*shimmer))*ridge;
  vec3 light=hue*veil*(.42+.58*r);
  float fold=1.-arm+(.5-fiber)*.28;
  float thread=1./(1.+680.*fold*fold);
  light+=(hue+.12)*thread*(.08+fiber*fiber*2.2)*(.2+crest);
  // Thin strands on the leading edges share the same spiral as the point sprites.
  float strand=sin(3.*curl+.7*gas+.36*fiber);
  float sharpness=38.*detail;
  float glint=detail/(1.+strand*strand*sharpness*sharpness);
  light+=(hue+.28)*glint*crest*crest*(.38+1.9*fiber);
  // The logarithmic path carries specks into the eye at the speed of the gas.
  vec2 stars=vec2(phase*(24./6.2831853),travel*9.);
  vec2 cell=floor(stars);
  cell.x=mod(cell.x,24.);
  vec2 dust=fract(stars)-.24-.52*vec2(vortexHash(cell),vortexHash(cell+1.));
  float spark=exp(-dot(dust,dust)*116.)*pow(vortexHash(cell+4.),5.);
  light+=(hue+.45)*spark*1.55*detail;
  float pulse=sin(travel*11.+1.1*gas+.65*sin(3.*phase));
  light+=(hue+.15)*(.08+ridge)*(.22+.6*fiber)/(1.+65.*pulse*pulse);
  float eye=.145+.006*sin(2.*angle-1.12*t);
  float lip=abs(r-eye);
  light*=smoothstep(eye-.012,eye+.065,r);
  light+=(hue+.18)*(.32+1.5*arm)*(.95*exp(-lip*105.)+.18*exp(-lip*23.));
  return light*smoothstep(.075,.115,r);
}
void main(){
  if(vGate.z<=0. || dot(vGate.xy,vGate.xy)>=vGate.z*vGate.z || uDissolve>=1.) discard;
  #if defined(USE_LOGARITHMIC_DEPTH_BUFFER)
  gl_FragDepth=log2(1.+vRing.y)*logDepthBufFC*.5+log2(vFragDepth)*1e-6;
  #elif defined(USE_REVERSED_DEPTH_BUFFER)
  gl_FragDepth=clamp(vRing.x/vRing.y*(1.-1e-4)+gl_FragCoord.z*1e-5,0.,1.);
  #else
  gl_FragDepth=clamp(.5+.5*vRing.x/vRing.y+gl_FragCoord.z*1e-5,0.,1.);
  #endif
  float gateRadius=length(vGate.xy)/vGate.z;
  float r=length(vSurface.xy);
  float angle=atan(vSurface.y,vSurface.x+.000001);
  float z=-log(max(.001,r));
  float px=length(fwidth(vSurface.xy));
  float alive=1.;
  float edge=0.;
  if(uDissolve>0.){
    vec2 uv=vSurface.xy*4.+vec2(uTime*.17,-uTime*.21)+vec2(2.,-3.)*vSurface.z;
    float threshold=.09+.66*vortexCloud(uv)+.25*(1.-smoothstep(.5,1.32,r));
    alive=smoothstep(-.035,.035,threshold-uDissolve)*(1.-smoothstep(.9,1.,uDissolve));
    edge=1.-smoothstep(.01,.06,abs(threshold-uDissolve));
    if(alive<.001) discard;
  }
  vec3 light=funnelFlow(r,angle,z,uTime,uDistanceIn,uTwirl,uRing,uPortal,px);
  light+=uPortal*.012+uRing*edge*.9;
  float mask=alive*vVisibility*(1.-smoothstep(.73,1.,gateRadius));
  if(mask<.005) discard;
  gl_FragColor=vec4(light*mask,mask);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const DISC_VERTEX = `${portalProjection}
      varying vec2 vPoint;
      varying float vCos;
      void main() {
        vec3 eye=localEye();
        vPoint=position.xy*portalBasis(eye).xy;
        vCos=abs(normalize(eye).z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }
    `;

const DISC_FRAGMENT = `${vortexField}
      #include <logdepthbuf_pars_fragment>
      uniform float uTime,uRadius,uTwirl,uDissolve;
      uniform vec3 uRing,uPortal;
      varying vec2 vPoint;
      varying float vCos;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p=vPoint/uRadius;
        float r=length(p);
        if (r<.45 || r>1.78 || uDissolve>=1.) discard;
        float n=vortexCloud(p*4.+vec2(uTime*.17,-uTime*.21));
        float threshold=.09+.66*n+.25*(1.-smoothstep(.5,1.32,r));
        float alive=smoothstep(-.035,.035,threshold-uDissolve)*(1.-smoothstep(.9,1.,uDissolve));
        float edge=1.-smoothstep(.01,.06,abs(threshold-uDissolve));
        float mask=alive*(1.-smoothstep(1.26,1.77,r))*smoothstep(.015,.24,vCos);
        vec3 col=vortex(p,uTime,uTwirl,uRing,uPortal)*smoothstep(.45,.91,r);
        col+=uRing*edge*.9*smoothstep(.72,1.,r)*(1.-smoothstep(1.04,1.38,r));
        gl_FragColor=vec4(col*mask,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a=min(1.,max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)))*.85;
      }
`;

const SPARK_VERTEX = `${portalProjection}${funnelPath}
      uniform float uDepth,uDistanceIn,uTwirl,uDissolve,uSparkScale,uInflow;
      attribute vec4 aSeed;
      varying float vFade;
      varying vec2 vAxis;
      varying vec3 vTint;
      uniform vec3 uRing,uPortal;
      void main(){
        vec3 eye=localEye();
        vec3 basis=portalBasis(eye);
        vec2 ring=vec2(0.);
        float age, scale;
        float visibility=smoothstep(.005,.14,abs(normalize(eye).z));
        vec3 p;
        vec3 tangent;
        if(aSeed.w<.74){
          age=fract(aSeed.x+uDistanceIn/(travel+.46));
          float z=age*(travel+.46)-.46;
          float s=max(0.,z)/travel;
          float r=exp(-z);
          float angle=aSeed.y*6.283185+uTime*.56+spiral(z,uTwirl);
          vec2 dir=vec2(cos(angle),sin(angle));
          float radius=r*uRadius*(.76+.22*aSeed.z);
          p=vec3(dir*radius,-uDepth*axialDepth(s));
          if(z>0.){
            vec3 gate=aperture(eye*basis,p);
            visibility*=1.-smoothstep(.92,1.,length(gate.xy)/max(.0001,gate.z));
            ring=onRing(gate,basis).zw/max(.0001,gate.z);
          }
          vec2 rotation=vec2(-dir.y,dir.x)*(.56+uInflow*uTwirl*(.40+.40*z));
          float dz=z<0.?0.:-uDepth*funnelLength*(slope+2.*(1.-slope)*s)/travel;
          tangent=vec3(radius*(rotation-uInflow*dir),dz*uInflow);
          scale=(.45+.65*r)*(.6+aSeed.z*aSeed.z*1.7);
          vTint=mix(uPortal,uRing,.5+.5*sin(angle+z))+.32;
        }else{
          age=fract(aSeed.x+uTime*(.22+aSeed.z*.2));
          float angle=aSeed.y*6.283185+uTime*.4-age*.9;
          float radius=uRadius*(1.+age*age*(.11+aSeed.z*.55));
          tangent=vec3(cos(angle),sin(angle),0.);
          p=vec3(tangent.xy*radius,0.);
          p.y-=age*age*.35;
          scale=.84;
          vTint=uRing;
        }
        p*=basis;
        tangent*=basis;
        vFade=visibility*smoothstep(0.,.16,age)*(1.-smoothstep(.65,1.,age))*(1.-smoothstep(.02,.92,uDissolve));
        vec2 axis=(mat3(modelViewMatrix)*tangent).xy;
        vAxis=axis*inversesqrt(max(.00001,dot(axis,axis)));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
        if(ring.y>0.){
          #if defined(USE_LOGARITHMIC_DEPTH_BUFFER)
          vFragDepth=1.+ring.y*.999;
          #elif defined(USE_REVERSED_DEPTH_BUFFER)
          gl_Position.z=ring.x/ring.y*1.002*gl_Position.w;
          #else
          gl_Position.z=(ring.x/ring.y-2e-4)*gl_Position.w;
          #endif
        }
        gl_PointSize=clamp(scale*uSparkScale*22./max(.5,-mv.z),1.,22.);
      }
    `;

const SPARK_FRAGMENT = `
      #include <logdepthbuf_pars_fragment>
      varying float vFade;
      varying vec2 vAxis;
      varying vec3 vTint;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 q=(gl_PointCoord-.5)*vec2(2.,-2.);
        float crossTrack=dot(q,vec2(-vAxis.y,vAxis.x));
        float glow=exp(-dot(q,q)*3.5-crossTrack*29.*crossTrack)*vFade;
        if(glow<.003) discard;
        gl_FragColor=vec4(vTint*1.8,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*glow,glow*.85);
      }
    `;

const throat = () => {
  const profile = Array.from({ length: 65 }, (_, i) => {
    const s = i / 64;

    return new THREE.Vector2(
      Math.exp(-throatTravel * s),
      funnelLength * s * (mouthSlope + (1 - mouthSlope) * s),
    );
  });

  profile.push(new THREE.Vector2(0, funnelLength));

  return new THREE.LatheGeometry(profile, 96).rotateX(-Math.PI / 2);
};

const motes = (count: number) => {
  const geometry = new THREE.BufferGeometry();

  const seeds = Float32Array.from({ length: count * 4 }, (_, i) =>
    THREE.MathUtils.euclideanModulo(Math.sin(i * 12.9898 + 4.1) * 43_758.5453, 1),
  );

  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));

  return geometry;
};

/**
 * A doorway of turning light with real depth: look past the ring and you see
 * down its throat, from either side.
 */
export const createPortal = (options: PortalOptions = {}) => {
  const uniforms = {
    uDepth: { value: options.depth ?? 1.2 },
    uDissolve: { value: 1 },
    uDistanceIn: { value: 0 },
    uInflow: { value: 1 },
    uPortal: { value: new THREE.Color(options.inside ?? "#8264ff") },
    uRadius: { value: options.radius ?? 1.15 },
    uRing: { value: new THREE.Color(options.ring ?? "#61e8ff") },
    uSparkScale: { value: 1 },
    uTime: { value: 0 },
    uTwirl: { value: options.twirl ?? 4 },
  };

  const shading: THREE.ShaderMaterialParameters = {
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrc: THREE.OneFactor,
    blending: THREE.CustomBlending,
    depthWrite: false,
    forceSinglePass: true,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms,
  };

  const funnel = new THREE.Mesh(
    throat(),
    new THREE.ShaderMaterial({
      ...shading,
      depthWrite: true,
      fragmentShader: funnelFragment,
      side: THREE.BackSide,
      vertexShader: funnelVertex,
    }),
  );

  const disc = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.2),
    new THREE.ShaderMaterial({
      ...shading,
      fragmentShader: DISC_FRAGMENT,
      vertexShader: DISC_VERTEX,
    }),
  );

  const seam = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      ...shading,
      fragmentShader: seamFragment,
      vertexShader: seamVertex,
    }),
  );

  const sparks = new THREE.Points(
    motes(Math.min(1800, options.sparks ?? 900)),
    new THREE.ShaderMaterial({
      ...shading,
      fragmentShader: SPARK_FRAGMENT,
      vertexShader: SPARK_VERTEX,
    }),
  );

  const canvas = new THREE.Vector2();
  sparks.onBeforeRender = (renderer) => {
    const height = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(canvas).y;
    uniforms.uSparkScale.value = Math.sqrt(height / 675);
  };

  const object = new THREE.Group();
  object.visible = false;
  const speed = options.speed ?? 0.8;
  let heading = 0;

  for (const [order, part] of [disc, funnel, sparks, seam].entries()) {
    part.frustumCulled = false;
    part.raycast = () => {};

    part.renderOrder = order;
    object.add(part);
  }

  return {
    close: () => {
      heading = 1 / CLOSE;
    },

    dispose: () => {
      object.removeFromParent();

      for (const part of [funnel, disc, seam, sparks]) {
        part.geometry.dispose();
        part.material.dispose();
      }
    },

    /** Its middle is the ring's centre and it faces along z: put it one radius above the ground. */
    object,

    open: () => {
      object.visible = true;
      heading = -1 / OPEN;
    },

    /** True once something can walk through. */
    get opened() {
      return object.visible && uniforms.uDissolve.value < 0.15;
    },

    update: (delta: number) => {
      if (!object.visible) {
        return;
      }

      uniforms.uTime.value += delta * speed;
      uniforms.uDistanceIn.value += delta * speed;
      uniforms.uDissolve.value = THREE.MathUtils.clamp(
        uniforms.uDissolve.value + heading * delta,
        0,
        1,
      );
      object.visible = heading < 0 || uniforms.uDissolve.value < 1;
    },
  };
};
