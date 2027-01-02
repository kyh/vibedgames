import * as T from "three";
import { crackTexture } from "./noise.ts";
import { solid } from "./solid.ts";
import { card, shareSwarm } from "./swarm.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // x z turn birth | reach half life style | color heat | length arc spread seed
varying vec2 vAt,vWorld;
varying vec3 vWay;
varying vec4 vSize,vColor,vForm;
varying float vAge;
vec3 place(){
  float t=now-a0.w;
  float long_=a3.x;
  // A lane starts at its origin; everything else lies around it.
  vec2 at=long_>0.?vec2((position.x*.5+.5)*(long_+2.*a1.y)-a1.y,position.y*a1.y*1.7):position.xy*a1.x;
  float c=cos(a0.z),s=sin(a0.z);
  vec3 world=vec3(a0.x+at.x*c-at.y*s,.014,a0.y+at.x*s+at.y*c);
  vec3 eye=cameraPosition-world;
  vWay=vec3(eye.x*c+eye.z*s,-eye.x*s+eye.z*c,eye.y);
  vAt=at;
  vWorld=world.xz;
  vSize=a1;
  vColor=a2;
  vForm=a3;
  vAge=t;
  return t<0.||t>=a1.z?vec3(a0.x,-9.,a0.y):world;
}`;

const HEAD = `
uniform sampler2D noise,cracks;
uniform float ground;
uniform vec3 raw,sun;
varying vec2 vAt,vWorld;
varying vec3 vWay;
varying vec4 vSize,vColor,vForm;
varying float vAge;
// A few long cracks that leave the middle, each wandering its own way.
float spokes(vec2 p,float r,float seed,float reach){
  float best=9.,turn=atan(p.y,p.x);
  for(int i=0;i<7;i++){
    float k=float(i),own=fract(sin(k*91.7+seed*17.3)*4375.5);
    float bend=(texture2D(noise,vec2(r*.11+own,seed+k*.13)).r-.5)*1.5/(1.+r*.25);
    float a=turn-(k+own*.7)*.8976-bend;
    a-=6.28318*floor(a/6.28318+.5);
    float far=reach*(.55+.5*own);
    best=min(best,abs(a)*r+step(1.2,abs(a))*9.+max(0.,r-far)*.35);
  }
  return best;
}
`;

const PAINT = `
  float edge=ground-length(vWorld);
  if(edge<0.)discard;
  vec4 n=texture2D(noise,vWorld*.13),fine=texture2D(noise,vWorld*.7);
  vec2 bent=vAt+(n.rg-.5)*.5+(fine.rg-.5)*.05;
  bool lane=vForm.x>0.;
  float reach=vSize.x,r=length(vAt),hurt,front,gash=9.,far;
  if(lane){
    float along=clamp(vAt.x/vForm.x,0.,1.);
    far=abs(bent.y)/(vSize.y*(.75+.25*along));
    hurt=(1.-ramp(.55,1.3,far+(n.r-.5)*.9))*ramp(-vSize.y*.6,.2,vAt.x)*(1.-ramp(vForm.x-.1,vForm.x+vSize.y*.7,vAt.x+(n.g-.5)));
    front=vAge/max(vForm.z,.01)*vForm.x-vAt.x;
    float wander=(texture2D(noise,vec2(vAt.x*.09+vForm.w,.37)).r-.5)*vSize.y*1.5;
    gash=abs(vAt.y-wander);
  }else{
    far=r/reach;
    hurt=1.-ramp(.42,.86,far+(n.r-.5)*.45);
    front=vAge/max(vForm.z,.01)*reach-r;
    float turn=abs(atan(vAt.y,vAt.x));
    hurt*=1.-ramp(vForm.y-.12,vForm.y+.04,turn+(n.g-.5)*.3)*step(vForm.y,3.);
  }
  float there=ramp(0.,.35,front);
  if(there<=0.)discard;
  hurt*=there;
  float old=vAge/vSize.z,left_=1.-ramp(.72,1.,old+(n.g-.5)*.12);
  float soft=ramp(0.,.15,edge)*left_;
  float style=vSize.w;
  vec3 light=vec3(0.);
  vec3 matter=vec3(0.);
  float cover=0.;
  if(style<.5||style>2.5){
    // Broken stone: look down into the seams, whose floor slides against their lip.
    vec2 q=vAt*.2+(n.rg-.5)*.07+vForm.w;
    vec4 here=texture2D(cracks,q);
    vec2 lean=vWay.xy/max(vWay.z,.3)*.011;
    vec4 under=texture2D(cracks,q-lean);
    float crush=1.-ramp(.05,lane?.9:.55,far);
    float wide=(.05+.2*crush*(.5+n.g))*hurt+1e-4;
    float seam=ramp(wide,wide*.45,here.r)*step(.01,hurt);
    float thin=(.03+.14*crush)*hurt+1e-4;
    float hair=ramp(thin,thin*.3,here.b)*ramp(.25,.65,hurt*(.5+here.g))*.8;
    float long_=lane?gash:spokes(vAt,r,vForm.w,reach*.98)+step(vForm.y,3.)*ramp(vForm.y-.1,vForm.y,abs(atan(vAt.y,vAt.x)))*9.;
    float split=(lane?vSize.y*.13*(.5+n.r):min(.085,reach*.032)*max(1.-far*.85,0.)*(.6+fine.r))*there+1e-4;
    float cleft=ramp(split,split*.5,long_+(fine.g-.5)*.05)*(lane?ramp(0.,.8,vAt.x):1.);
    float dark=clamp(max(max(seam,hair),cleft),0.,1.);
    // The lip towards the sun is lit, the far one is in shade.
    vec2 to=normalize(sun.xz+1e-4);
    float rise=texture2D(cracks,q+to*.006).r-texture2D(cracks,q-to*.006).r;
    float plate=(here.g-.5)*hurt;
    float powder=(1.-ramp(.1,1.,far+(n.g-.5)*.7))*there*(.35+.65*fine.g)*.5;
    matter=raw*(.75+.5*fine.r);
    cover=powder+max(plate,0.)*.35*hurt;
    vec3 shade=mix(matter,vec3(.01,.01,.014),step(plate,0.)*.8);
    cover=max(cover,abs(plate)*.8);
    matter=mix(matter,shade,abs(plate)/(abs(plate)+powder+.01));
    float lip=clamp(rise*3.,-.6,.6)*hurt*ramp(wide+.25,wide,here.r)*(1.-dark);
    matter+=raw*max(lip,0.)*1.2;
    cover=max(cover,abs(lip));
    matter=mix(matter,vec3(.012,.01,.012),dark);
    cover=max(cover,dark*.96);
    float heat=vColor.a*exp(-vAge*.95);
    float flow=texture2D(noise,vAt*.5+vec2(vAge*.05,-vAge*.03)).b;
    float deep=ramp(wide*1.35,0.,under.r);
    float hot=max(seam*deep,cleft*.9)*(.4+1.1*flow)*heat*(1.-ramp(.25,.95,far+(n.b-.4)*.5));
    light=mix(vColor.rgb*.65,mix(vColor.rgb,vec3(1.,.85,.6),.55)*1.3,clamp(hot*1.1-.25,0.,1.))*min(hot*hot*1.6,1.25)*1.4;
    light+=vColor.rgb*exp(-here.r*9.)*hurt*heat*.14*(1.-far);
    if(style>2.5){
      // The floor is eaten away: tar that creeps along the cracks, lit at its own edge.
      vec4 creep=texture2D(noise,vec2(atan(vAt.y,vAt.x)*.48+r*.12,r*.1+vForm.w)+vec2(vAge*.02,-vAge*.03));
      float mass=far+(creep.g-.5)*.7+(n.r-.5)*.4+.3*ramp(.5,1.,old);
      float tar=(1.-ramp(.62,.74,mass))*there;
      float rim=exp(-abs(mass-.68)*26.)*there*(.4+creep.b);
      matter=mix(matter,vec3(.008,.005,.014),tar);
      cover=max(cover*.6,tar*.94);
      light=light*.5+vColor.rgb*(rim*.9+seam*tar*.35+raise(creep.b,4.)*tar*.25)*max(vColor.a,.35)*(1.-old);
    }
  }else if(style<1.5){
    // Soot, with the last heat in its seams.
    float soot=(1.-ramp(.15,1.,far*1.15+(n.g-.5)*.9+(fine.r-.5)*.25))*there;
    matter=vec3(.014,.012,.013)*(1.+fine.r);
    cover=soot*(.55+.4*n.g);
    float seam=ramp(.14,.0,texture2D(cracks,vAt*.3+vForm.w).b);
    float heat=vColor.a*exp(-vAge*1.3);
    light=vColor.rgb*(seam*1.5+.25*fine.b)*soot*soot*heat;
  }else{
    // Rime: feathers that grow outwards over pale ice.
    float turn=lane?vAt.x*1.5:atan(vAt.y,vAt.x)*3.;
    vec4 blade=texture2D(noise,vec2(turn*.11+n.r*.05,(lane?far:r*.35)*.55+vForm.w));
    float grown=(1.-ramp(.55,1.,far+(blade.b-.45)*.55+(n.g-.5)*.3))*there;
    float facet=texture2D(cracks,vAt*.32+vForm.w).r;
    float vein=ramp(.16,.02,facet);
    vec3 ice=mix(vColor.rgb*.5,vec3(.82,.93,1.),.35+.5*blade.b);
    matter=ice*(.65+.5*fine.g)+vec3(.75,.9,1.)*vein*.35;
    cover=grown*(.38+.42*blade.b+.35*vein);
    light=vColor.rgb*ramp(.25,.0,abs(front-.2))*hurt*.5;
  }
  cover=clamp(cover,0.,.97)*soft;
  light*=soft;
  float shown=max(cover,min(max(light.r,max(light.g,light.b)),1.));
  if(shown<.01)discard;
  diffuseColor=vec4(matter*cover/shown,shown);
  totalEmissiveRadiance+=light/shown;
`;

const system = (stage: Stage) =>
  shareSwarm(stage, "cracks", ({ floor, low, uniforms }) => ({
    capacity: low ? 14 : 28,
    material: solid({
      head: HEAD,
      mark: true,
      paint: PAINT,
      uniforms: {
        cracks: { value: crackTexture() },
        ground: uniforms.ground,
        noise: uniforms.noise,
        now: uniforms.now,
        raw: { value: floor.raw },
        sun: uniforms.sun,
      },
      vertex: VERTEX,
    }).material,
    order: 2,
    form: card(),
    slots: ["a0", "a1", "a2", "a3"],
  }));

const styles = { frost: 2, scorch: 1, stone: 0, void: 3 };

export interface CrackOptions {
  /** The middle, or where a lane or a cone begins. */
  at: T.Vector3;
  /** Needed for a lane and a cone. */
  way?: T.Vector3 | undefined;
  /** Metres it reaches around `at`, or half the width of a lane. */
  radius: number;
  /** Makes it a lane this long. */
  length?: number;
  /** Radians to each side of `way`, for a cone. Left out: all round. */
  arc?: number;
  /** `stone` splits the floor, `scorch` leaves soot, `frost` covers it in rime, `void` eats it away. Default stone. */
  style?: keyof typeof styles;
  /** What glows in the seams. Default a dull ember. */
  color?: T.ColorRepresentation;
  /** How hot they start, 0 for dark cracks. They cool within two seconds. Default 0. */
  heat?: number;
  /** Seconds until it is gone. Default 5. */
  life?: number;
  /** Seconds it takes to run out to its edge. Default 0.12. */
  spread?: number;
  delay?: number;
}

const tone = new T.Color();

/** A mark that lies flat on the floor and stops at its edge. */
export const crack = (stage: Stage, options: CrackOptions) => {
  const { arc = 4, at, heat = 0, length = 0, life = 5, radius, way } = options;
  const swarm = system(stage);
  const birth = stage.now + (options.delay ?? 0);
  const turn = way ? Math.atan2(way.z, way.x) : Math.random() * 6.28;
  tone.set(options.color ?? "#ff6a2a");
  const one = swarm.claim(birth + life);
  swarm.put(one, 0, at.x, at.z, turn, birth);
  swarm.put(one, 1, radius, radius, life, styles[options.style ?? "stone"]);
  swarm.put(one, 2, tone.r, tone.g, tone.b, heat);
  swarm.put(one, 3, length, arc, options.spread ?? 0.12, Math.random());
};
