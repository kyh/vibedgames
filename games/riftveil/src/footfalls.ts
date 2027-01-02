import * as T from "three";
import type { Fighter } from "./sim.ts";
import { at } from "./sim.ts";

const layers = 42;
const slots = 3;
const geometry = new T.InstancedBufferGeometry();

geometry.setAttribute(
  "position",
  new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
);

geometry.setIndex([0, 1, 2, 2, 1, 3]);

geometry.instanceCount = layers * slots;

const vertexShader = `
uniform vec4 stamp[${slots}], push[${slots}];
varying vec2 point, stroke;
varying float layer, fade, age, seed;
vec2 radial(float a){return vec2(cos(a),sin(a));}
void main(){
 int slot=gl_InstanceID/${layers};
 vec4 hit=stamp[slot];
 vec4 flow=push[slot];
 float id=float(gl_InstanceID%${layers});
 float t=hit.z;
 bool stepOnly=flow.z<.5;
 bool skid=flow.z>.5&&flow.z<1.5;
 if(t>=1. || (stepOnly && id>8.) || (flow.w<.5 && id>2.)){
   gl_Position=vec4(2.,2.,2.,1.);
   return;
 }
 float force=hit.w;
 vec2 ahead=flow.xy;
 vec2 side=vec2(-ahead.y,ahead.x);
 vec2 p=position.xy;
 float a=id*2.39996+hit.x*3.17-hit.y*.47;
 seed=fract(id*.75488+.31);
 age=t;
 stroke=p;
 float spread=1.-pow(1.-t,4.);
 fade=flow.w*(1.-smoothstep(.08,1.,t));
 vec4 eye;
 if(id==0.){
   layer=0.;
   float radius=(.57+1.24*spread)*force;
   vec2 offset=side*p.x+ahead*p.y;
   if(skid||stepOnly)offset=.52*side*p.x+ahead*(p.y-.42);
   point=hit.xy+offset*radius;
   eye=viewMatrix*vec4(point.x,.034,point.y,1.);
   fade*=1.-smoothstep(.055,.48,t);
 }else if(id<13.){
   layer=1.;
   vec2 dir=side*cos(a)+ahead*sin(a);
   if(skid||stepOnly)dir=side*cos(a)*.57-ahead*(.44+.7*seed);
   float dist=(.12+spread*(.59+.64*seed))*force;
   point=hit.xy+dir*dist;
   float life=clamp((t-.086*seed)/(.75+.245*seed),0.,1.);
   float h=force*(.05+.17*sin(life*2.96)+.09*seed*life);
   float size=(.106+.215*seed)*force*(1.-pow(1.-life,9.))*(1.-life*life);
   eye=viewMatrix*vec4(point.x,h,point.y,1.);
   eye.xy+=vec2(p.x*1.55,p.y*.83)*size;
   float nearSide=smoothstep(-.04,.35,(mat3(viewMatrix)*vec3(dir.x,0.,dir.y)).z);
   fade*=(.74-.46*nearSide)*(1.-smoothstep(.3,1.,life));
 }else{
   layer=2.;
   bool chip=id>27.;
   float life=clamp(t/(chip?.68+.3*seed:.38+.24*seed),0.,1.);
   float travel=1.-pow(1.-life,2.);
   vec2 dir=side*cos(a)+ahead*sin(a);
   if(skid)dir=side*cos(a)*.63-ahead*(.24+seed);
   vec2 path=dir*force*(.51+1.08*seed);
   point=hit.xy+path*travel;
   float peak=(chip?.45:.23)*(.5+.7*fract(id*.415))*force;
   eye=viewMatrix*vec4(point.x,.038+4.*life*(1.-life)*peak,point.y,1.);
   vec2 ray=(mat3(viewMatrix)*vec3(path.x,peak*(1.-2.*life)*2.,path.y)).xy;
   ray/=max(.001,length(ray));
   if(chip)ray=radial(9.*life+id);
   float width=chip?.038:.019;
   float len=chip?.072:.225+.16*seed;
   eye.xy+=force*(ray*p.x*len+vec2(-ray.y,ray.x)*p.y*width)*(.52+.58*seed)*(1.-life*.89);
   fade*=1.-smoothstep(.32,1.,life);
 }
 fade*=smoothstep(.56,1.65,-eye.z);
 gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `
uniform float arena;
uniform vec3 tint;
varying vec2 point, stroke;
varying float layer, fade, age, seed;
void main(){
 vec2 p=stroke;
 vec3 ice=mix(vec3(.71,.83,.96),tint,.28);
 vec3 color;
 float alpha=fade*(1.-smoothstep(arena-.04,arena,length(point)));
 if(layer<.5){
   float a=atan(p.y,p.x);
   float r=length(p);
   float ripple=.029*sin(6.*a+.2)+.014*cos(13.*a);
   float front=.73+ripple;
   float d=abs(r-front);
   float aa=clamp(fwidth(r)*.61,.005,.062);
   float streak=(1.-smoothstep(.012,.037+aa,d))*smoothstep(-.32,.49,sin(4.*a+age*2.)+sin(7.*a));
   float halo=exp(-d*12.);
   float flare=exp(-r*r*7.)*(1.-smoothstep(.02,.37,age));
   float ink=.38*halo+.84*streak+flare;
   color=mix(ice*.56,vec3(1.,.97,.86),clamp(streak+flare,0.,1.));
   alpha*=ink;
 }else if(layer<1.5){
   float angle=atan(p.y,p.x);
   float bump=.11*cos(4.*angle+seed*7.+age*3.)+.055*sin(7.*angle-seed);
   float d=length(p)+bump;
   float edge=1.-smoothstep(.58,.95,d);
   float light=smoothstep(-.37,.64,p.y+.25*bump);
   float lip=smoothstep(.49,.68,d)*smoothstep(.04,.43,p.y);
   color=mix(vec3(.081,.095,.16),ice,.1+.58*light+.29*lip);
   alpha*=edge;
 }else{
   float d=abs(p.x)+abs(p.y);
   color=mix(vec3(.98,.98,.87),ice*.48,smoothstep(.41,.87,d));
   alpha*=1.-smoothstep(.6,1.,d);
 }
 gl_FragColor=vec4(color,clamp(alpha,0.,1.));
 #include <colorspace_fragment>
}`;

interface Feet {
  left: T.Vector3;
  right: T.Vector3;
}

export const footfalls = (scene: T.Scene, feet: Feet, arena: { value: number }, color: number) => {
  const stamps = Array.from({ length: slots }, () => new T.Vector4(0, 0, 1, 0));
  const forces = stamps.map(() => new T.Vector4());
  const tint = new T.Color(color);

  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { stamp: { value: stamps }, push: { value: forces }, arena, tint: { value: tint } },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );

  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  let active = false;
  let previousX = 0;
  let previousZ = 0;
  let airborne = false;
  let double = false;
  let dash = false;
  let fast = false;
  let toe = 0;
  let cool = 0;
  let cursor = 0;
  const heading = new T.Vector2(0, 1);

  const clear = () => {
    for (const stamp of stamps) {
      stamp.z = 1;
    }

    active = false;
    fast = false;
    dash = false;
    airborne = false;
    double = false;
    toe = 0;
    cool = 0;
    mesh.visible = false;
  };

  const contact = (foot: T.Vector3, kind: number, size: number, quiet: boolean) => {
    at(stamps, cursor).set(foot.x, foot.z, 0, size);
    at(forces, cursor).set(heading.x, heading.y, kind, quiet ? 0.36 : 1);
    cursor = (cursor + 1) % slots;
    cool = kind === 0 ? 0.135 : 0.168;
  };

  const step = (speed: number, quiet: boolean) => {
    const { left, right } = feet;
    const support = left.y < right.y ? left : right;
    const side = support === left ? 1 : -1;

    if (airborne) {
      contact(support, 2, double ? 1.24 : 1, quiet);
    } else if (dash || (fast && speed < 2.25)) {
      contact(support, 1, dash ? 0.92 : 0.62, quiet);
    } else if (speed > 3.1 && side !== toe && cool === 0 && !quiet && support.y < 0.115) {
      contact(support, 0, 0.32, false);
    }

    if (side !== toe && support.y < 0.115) {
      toe = side;
    }

    fast = speed > 4.4 || (fast && speed >= 2.25);
  };

  return {
    clear,
    tint,
    draw(a: Fighter, dt: number, quiet: boolean, inPlace = false) {
      const distance = Math.hypot(a.x - previousX, a.z - previousZ);
      const pace = Math.hypot(a.dx, a.dz);
      const speed = inPlace ? pace : Math.min(pace, distance / Math.max(dt, 0.001));

      if (distance > 1.5 + dt * 30 || dt > 0.23) {
        clear();
      }

      for (const [i, stamp] of stamps.entries()) {
        const kind = at(forces, i).z;
        stamp.z = Math.min(1, stamp.z + dt / (0.25 + 0.11 * kind));
      }

      cool = Math.max(0, cool - dt);

      if (active && a.air <= 0 && a.dash <= 0 && dt > 0) {
        step(speed, quiet);
      }

      if (pace > 2.25 || a.dash > 0) {
        heading.set(a.dx, a.dz).normalize();
      }

      if (a.air > 0 || a.dash > 0) {
        fast = false;
      }

      previousX = a.x;
      previousZ = a.z;
      active = true;
      airborne = a.air > 0;
      double = a.doubleJumped;
      dash = a.dash > 0;
      mesh.visible = stamps.some((stamp) => stamp.z < 1);
    },
  };
};
