import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Texture } from "three";
import type { Court } from "./map.ts";
import { court, stencils } from "./court-art.ts";

const stock = `
uniform sampler2D fibers;
float tooth(vec2 p) {
  return (texture2D(fibers,p*0.46).r-0.5)*0.145
      + (texture2D(fibers,p*0.093).r-0.5)*0.046;
}
`;

export const sky = (fibers: Texture, { id }: Court) => {
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      depthWrite: false,
      fragmentShader: `
    varying vec3 ray;
    uniform vec3 horizon;
    uniform vec3 zenith;
    ${stock}
    void main(){
      vec3 d=normalize(ray);
      vec3 air=mix(horizon,zenith,smoothstep(0.05,0.82,d.y));
      float sun=distance(d,normalize(vec3(-0.63,0.57,1.)));
      air=mix(air,vec3(1.0,0.96,0.77),0.57*(1.-smoothstep(0.,0.65,sun)));
      float disc=1.-smoothstep(0.086,0.088,sun);
      float rim=1.-smoothstep(0.0005,0.002,abs(sun-0.103));
      air=mix(air,vec3(1.,1.,0.98),max(disc,rim*0.63));
      gl_FragColor=vec4(air*(1.+0.55*tooth((d.xy+d.z*0.4)*6.)),1.);
      #include <colorspace_fragment>
    }`,
      uniforms: {
        fibers: { value: fibers },
        horizon: { value: id === "lotus" ? [1, 0.56, 0.34] : [1, 0.93, 0.755] },
        zenith: {
          value: {
            district: [0.34, 0.61, 0.91],
            lotus: [0.36, 0.16, 0.42],
            skyport: [0.07, 0.58, 0.76],
          }[id],
        },
      },
      vertexShader: `
    varying vec3 ray;
    void main(){
      ray=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
      gl_Position=vec4(position.xy,1.,1.);
    }`,
    }),
  );

  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  return mesh;
};

const vertexShader = `
uniform float seconds;
attribute vec3 paper;
attribute vec3 ink;
attribute vec3 sheet;
attribute float motion;
varying vec2 vUv;
varying vec3 world;
flat varying vec3 vPaper, vInk, vSheet;
void main() {
  vPaper = paper;
  vInk = ink;
  vSheet = sheet;
  vUv = uv;
  world = position;
  if(motion==1.){
    float phase=seconds*0.83+sign(position.z)*1.55;
    world.y+=0.41*sin(phase)+max(position.y-16.,0.)*0.073*cos(phase);
    world.x+=0.68*cos(phase*0.65);
  }else if(motion==2.){
    world.x+=4.5*sin(seconds*0.065);
    world.z+=2.2*sin(seconds*0.081);
  }else if(motion==3.){
    float a=seconds*0.061;
    mat2 orbit=mat2(cos(a),sin(a),-sin(a),cos(a));
    world.xz=orbit*position.xz;
    world.y+=1.5*sin(seconds*0.61+position.z*0.12);
  }else if(motion>3.){
    float phase=motion+seconds*0.73;
    world.xz+=vec2(3.9*sin(phase*0.54),1.2*cos(phase*0.72));
    world.y+=0.7*sin(phase)+0.035*cos(phase*4.0+uv.x*3.);
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world,1.);
  if(abs(gl_Position.w)<0.0001) gl_Position.w = 0.0001;
}
`;

const fragmentShader = `
uniform sampler2D stencil;
uniform sampler2D court;
flat varying vec3 vPaper, vInk, vSheet;
varying vec2 vUv;
varying vec3 world;
${stock}

float mark(vec2 p,float column,float row){
  vec2 uv=clamp(p,0.002,0.998);
  return texture2D(stencil,0.5*(uv+vec2(column,row))).a;
}

float band(float x,float width){
  return 1.-smoothstep(width,width+max(0.00001,fwidth(x)),abs(x));
}

void main() {
  vec2 p = vUv*vSheet.xy;
  if(vSheet.z==6.){
    vec3 floorColor=texture2D(court,vUv).rgb;
    gl_FragColor=vec4(floorColor*(1.+tooth(world.xz)),1.);
  } else {
    vec2 px = max(fwidth(vUv),vec2(0.00001));
    vec2 border = min(vUv,1.-vUv)/px;
    float edge = min(border.x,border.y);
    vec3 paper = vPaper;
    float stroke = 0.;
    float foot=0.;
    float depth=0.;
    if(vSheet.z < 0.) {
      float crease = 1.-vUv.x-vUv.y;
      edge = min(edge,crease/max(0.00001,fwidth(crease)));
      paper*=0.89+0.16*vUv.y+0.09*vUv.x;
    } else {
      foot=1.-smoothstep(0.,0.9,world.y);
      float key=smoothstep(0.,5.,world.y);
      float trim=vSheet.y-p.y;
      float topShade=step(3.9,vSheet.y)*(1.-smoothstep(0.,0.64,trim));
      float ground=1.-smoothstep(0.,0.17,world.y);
      paper*=mix(vec3(0.87,0.88,0.92),vec3(1.045,1.027,1.01),key);
      paper*=1.-0.13*foot-0.22*ground-0.15*topShade;
      float inset=min(min(p.x,vSheet.x-p.x),min(p.y,trim));
      if(vSheet.y>1.) stroke=0.27*band(inset-0.067,0.006)*(1.-smoothstep(0.03,0.11,fwidth(inset)));
      if(vSheet.z == 1.) {
        vec2 grid = vec2(p.x+p.y,p.y-p.x)*1.6;
        vec2 rate = max(fwidth(grid),vec2(0.00001));
        vec2 distancePx = abs(fract(grid+0.5)-0.5)/rate;
        vec2 value = clamp(1.-distancePx,0.,1.)*(1.-smoothstep(vec2(0.22),vec2(0.58),rate));
        stroke=max(stroke,0.59*max(value.x,value.y));
        paper=mix(paper,vInk,0.037);
      } else if(vSheet.z == 2.) {
        float side=step(vInk.b,vInk.r);
        vec2 uv=vec2(vUv.x,0.5+(vUv.y-0.53)*vSheet.y/vSheet.x);
        float glyph=mark(uv,side,1.);
        float hem=band(vUv.y-0.034,0.012)+band(vUv.y-0.97,0.008);
        paper=mix(vInk*(0.81+vUv.y*0.32),paper,max(glyph,hem));
      } else if(vSheet.z == 3.) {
        float t=(p.x-p.y)*2.75;
        float tape=band(trim-0.185,0.073);
        float stripe=smoothstep(-0.5,0.5,(0.21-abs(fract(t)-0.5))/max(fwidth(t),0.00001));
        float label=mark((p-vec2(0.75,0.55))/1.09+0.5,1.,0.);
        float seam=band(p.y-0.14,0.014)+band(trim-0.31,0.007);
        stroke=max(max(stroke,0.66*seam),max(tape*mix(stripe,0.42,smoothstep(0.12,0.35,fwidth(t))),label));
      } else if(vSheet.z == 4.) {
        float y = abs(p.y-vSheet.y*0.48);
        float x = vSheet.x-p.x-0.55*y-1.02;
        float gap = abs(x-clamp(floor(x/0.48+0.5),0.,2.)*0.48);
        stroke = max(stroke,band(y,0.70)*band(gap,0.19));
      } else if(vSheet.z == 5.) {
        vec2 windows=abs(fract(p*vec2(0.72,0.62))-0.5);
        vec2 frame=1.-smoothstep(vec2(0.345,0.18),vec2(0.345,0.18)+fwidth(p),windows);
        stroke=0.57*frame.x*frame.y*smoothstep(0.15,0.35,vUv.y);
      } else if(vSheet.z == 7.) {
        float stamp=mark((vUv-vec2(0.5,0.54))*vec2(1.16,1.82)+0.5,0.,0.);
        stroke=max(stroke,stamp*0.94);
      } else if(vSheet.z == 8.) {
        float label=mark(vec2(vUv.x,0.596+(vUv.y-0.5)*0.478),1.,0.);
        paper=mix(vInk,paper,label);
      }
      depth=max(abs(world.x)-21.,abs(world.z)-32.);
    }
    stroke=max(stroke,1.-smoothstep(0.28,1.27,edge));
    vec3 color=mix(paper,vInk,min(stroke,1.));
    color*=1.+tooth(p);
    color=mix(color,vec3(0.88,0.885,0.883),0.84*smoothstep(1.,48.,depth));
    gl_FragColor=vec4(color,1.);
  }
  #include <colorspace_fragment>
}
`;

export const surface = (fibers: Texture, seconds: { value: number }, layout: Court) => {
  const floor = court(layout);
  const stencil = stencils(layout);

  const material = new ShaderMaterial({
    fragmentShader,
    side: DoubleSide,
    uniforms: {
      court: { value: floor },
      fibers: { value: fibers },
      seconds,
      stencil: { value: stencil },
    },
    vertexShader,
  });

  material.addEventListener("dispose", () => {
    floor.dispose();
    stencil.dispose();
  });

  return material;
};
