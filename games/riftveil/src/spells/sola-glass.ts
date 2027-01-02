import * as T from "three";
import { crackTexture } from "../fx/noise.ts";
import { solid } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const HEAVEN = `
uniform sampler2D noise;
uniform vec3 sun,sunlight,sky;
// What glass mirrors in this arena: warm haze low down, a cool broken sky above.
vec3 heaven(vec3 way){
  float up=clamp(way.y,0.,1.);
  float cloud_=textureLod(noise,way.xz/(up+.6)*.22,3.).r;
  return mix(vec3(.4,.29,.27),sky*.8,ramp(0.,.6,up))*(.25+1.7*ramp(.44,.6,cloud_))+sunlight*(raise(max(dot(way,sun),0.),220.)*5.+raise(max(dot(way,sun),0.),24.)*.35);
}
// From white heat through gold and honey to nothing.
vec3 molten(vec3 tone,float h){
  vec3 c=mix(vec3(.58,.22,.025),tone*vec3(1.,.8,.55),ramp(.3,.72,h));
  c=mix(c,vec3(1.,.93,.74)*1.7,ramp(.8,1.,h));
  return c*ramp(.03,.55,h)*(.3+h);
}
`;

const POOL = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // x z turn birth | half length life spread | color cool | seed point - -
varying vec2 vAt,vWorld;
varying vec4 vSize,vTone;
varying vec4 vForm;
varying float vAge;
vec3 place(){
  float t=now-a0.w,wide=a1.x*1.12;
  vec2 at=a1.y>0.?vec2((position.x*.5+.5)*a1.y,position.y*wide):position.xy*wide;
  float c=cos(a0.z),s=sin(a0.z);
  vec3 world=vec3(a0.x+at.x*c-at.y*s,.016,a0.y+at.x*s+at.y*c);
  vAt=at;vWorld=world.xz;vSize=a1;vTone=a2;vForm=vec4(a3.xy,c,s);vAge=t;
  return t<0.||t>=a1.z?vec3(a0.x,-9.,a0.y):world;
}
`;

const POOL_HEAD = `
uniform sampler2D cracks;
uniform float ground;
varying vec2 vAt,vWorld;
varying vec4 vSize,vTone;
varying vec4 vForm;
varying float vAge;
${HEAVEN}
float soft_(vec2 at){return textureLod(noise,at,1.).r;}
`;

const POOL_PAINT = `
  float edge=ground-length(vWorld);
  if(edge<0.)discard;
  float wide=vSize.x,long_=vSize.y,t=vAge,seed=vForm.x;
  float run=clamp(t/max(vSize.w,.01),0.,1.);
  float inside;
  vec2 rim;
  if(long_>0.){
    float u=vAt.x/long_;
    float side=soft_(vec2(vAt.x*.19+seed,.27+.31*step(0.,vAt.y)+seed*3.));
    float fine=soft_(vec2(vAt.x*.7+seed,.61+.23*step(0.,vAt.y)));
    float half_=wide*mix(1.,raise(max(1.-u,0.),.4)*ramp(-.12,.22,u),vForm.y)*clamp(.3+.62*side+.22*fine,.2,.96);
    half_*=min(1.,.25+t*7.);
    float off=vAt.y-(soft_(vec2(vAt.x*.13+seed,.9))-.5)*wide*.3;
    float front=run*long_-vAt.x,near_=min(vAt.x,front);
    vec2 q=vec2(max(half_-near_,0.)*(front<vAt.x?1.:-1.),off);
    float d=length(q);
    inside=half_-d;
    rim=q/max(d,1e-3);
  }else{
    float turn=atan(vAt.y,vAt.x)*.159155,r=length(vAt);
    float lobe=soft_(vec2(turn+seed,seed*1.7))*.65+soft_(vec2(turn*3.,seed*2.3+.4))*.35;
    inside=wide*(.74+.3*lobe)*(1.-raise(1.-run,2.5))-r;
    rim=vAt/max(r,1e-3);
  }
  float fine_=texture2D(noise,vWorld*.9).g;
  // The floor around it is singed.
  float singe=ramp(-.16,0.,inside+(fine_-.5)*.14)*step(inside,0.);
  if(inside<-.16)discard;
  float flow=(1.-exp(-t*1.3))*.16;
  vec2 q=vAt*.42+seed+vec2(flow,-flow*.6);
  float h0=texture2D(noise,q).r,hx=texture2D(noise,q+vec2(.02,0.)).r,hy=texture2D(noise,q+vec2(0.,.02)).r;
  float brim=exp(-inside*inside*60.);
  vec2 lean=vec2(h0-hx,h0-hy)*.9+rim*brim*.9;
  vec2 slope=vec2(lean.x*vForm.z-lean.y*vForm.w,lean.x*vForm.w+lean.y*vForm.z);
  vec3 face=normalize(vec3(slope.x,1.,slope.y));
  vec3 eye=normalize(cameraPosition-vec3(vWorld.x,0.,vWorld.y));
  float fresnel=.07+.8*raise(1.-clamp(dot(face,eye),0.,1.),3.2);
  float cool=t/vTone.a;
  float skin=texture2D(noise,q*1.7+vec2(-flow,flow)*1.6).b;
  float hot=(.34*exp(-t*16.)+.56*exp(-cool*(.7+.8*h0+1.1*exp(-max(inside,0.)*5.))));
  // It skins over as it cools: dark folds with the heat between them.
  hot*=mix(1.,.3+1.1*skin,ramp(-.1,.25,t));
  float old=t/vSize.z;
  vec2 plates=vAt*.23+seed;
  vec4 plate=texture2D(cracks,plates);
  // At the end it crazes and goes plate by plate.
  float there=1.-ramp(-.02,.03,old-.7-.29*plate.g);
  float craze=(ramp(.11,.02,plate.b)*.6+ramp(.09,.02,plate.r))*ramp(.35,.62,old);
  float thin=exp(-max(inside,0.)*7.);
  float clear_=clamp(thin*.95+.25*(h0-.4),0.,1.);
  vec3 amber=mix(vec3(.045,.013,.006),vTone.rgb*vec3(.5,.26,.05),clear_*clear_);
  vec3 matter=amber;
  vec3 light=molten(vTone.rgb,clamp(hot*(.72+.5*h0),0.,1.));
  light+=amber*(.2+.9*clear_)*(1.-craze*.6);
  light+=min(heaven(reflect(-eye,face))*vec3(1.,.82,.52),vec3(4.))*fresnel*(1.-hot)*(1.-craze*.5);
  vec2 to=normalize(sun.xz+1e-4);
  vec2 rimWorld=vec2(rim.x*vForm.z-rim.y*vForm.w,rim.x*vForm.w+rim.y*vForm.z);
  // Sunlight gathers in the brim on its far side, as in any lens.
  light+=vTone.rgb*sunlight*exp(-raise((inside-.07)/.035,2.))*max(dot(rimWorld,-to),0.)*.32;
  // The brim keeps its heat long after the middle has set.
  light+=vTone.rgb*vec3(1.,.78,.4)*exp(-raise((inside-.045)/.04,2.))*(.2+.95*exp(-cool*.55))*(1.-craze*.5);
  light+=vec3(.9,.7,.42)*craze*.16;
  float glass=step(0.,inside)*there;
  float cover=max(glass*mix(.95,.66,thin),singe*.5*there);
  light*=glass;
  matter=mix(vec3(.05,.032,.024),matter,step(0.,inside));
  float gone=ramp(0.,.12,edge);
  cover*=gone;light*=gone;
  float shown=max(cover,min(max(light.r,max(light.g,light.b)),1.));
  if(shown<.01)discard;
  diffuseColor=vec4(matter*cover/shown,shown);
  normal=normalize((viewMatrix*vec4(face,0.)).xyz);
  roughnessFactor=1.;
  totalEmissiveRadiance+=light/shown;
`;

const pools = (stage: Stage) =>
  shareSwarm(stage, "sola-pools", ({ low, uniforms }) => {
    const { material } = solid({
      head: POOL_HEAD,
      mark: true,
      paint: POOL_PAINT,
      uniforms: {
        cracks: { value: crackTexture() },
        ground: uniforms.ground,
        noise: uniforms.noise,
        now: uniforms.now,
        sky: uniforms.sky,
        sun: uniforms.sun,
        sunlight: uniforms.sunlight,
      },
      vertex: POOL,
    });

    material.forceSinglePass = true;

    return {
      capacity: low ? 24 : 56,
      form: card(),
      material,
      order: 3,
      slots: ["a0", "a1", "a2", "a3"],
    };
  });

export interface PoolOptions {
  /** Its middle, or where a seam begins. */
  at: T.Vector3;
  /** Metres to the rim at most, or half the width of a seam. */
  radius: number;
  /** Makes it a seam this long along `way`. */
  length?: number;
  way?: T.Vector3;
  color?: T.ColorRepresentation;
  /** Seconds it takes to run out to its rim. Default 0.15. */
  spread?: number;
  /** Seconds until the heat has dropped to a third. Default 0.5. */
  cool?: number;
  /** Seconds until the last plate is gone. Default 3.5. */
  life?: number;
  /** 1 draws a seam out to a point, as a ray of the sun is drawn. Default 0. */
  point?: number;
  delay?: number;
}

const tone = new T.Color();

/** Floor melted to glass: white hot, then honey, then a dark mirror that crazes and is gone. */
export const pool = (stage: Stage, options: PoolOptions) => {
  const { at, life = 3.5, radius, way } = options;
  const swarm = pools(stage);
  const birth = stage.now + (options.delay ?? 0);
  tone.set(options.color ?? "#ffc24a");
  const one = swarm.claim(birth + life);
  const turn = way ? Math.atan2(way.z, way.x) : Math.random() * 6.28;
  swarm.put(one, 0, at.x, at.z, turn, birth);
  swarm.put(one, 1, radius, options.length ?? 0, life, options.spread ?? 0.15);
  swarm.put(one, 2, tone.r, tone.g, tone.b, options.cool ?? 0.5);
  swarm.put(one, 3, Math.random(), options.point ?? 0, 0, 0);
};

const SIDES = 7;
const RINGS = 10;

const TONGUE = `
uniform float now;
attribute vec4 a0,a1,a2,a3; // foot birth | tall wide tilt curl | lean hold seed cool | color -
varying vec3 vOut,vSeen,vBit;
varying vec4 vHeat;
vec3 place(){
  float t=now-a0.w,seed=a2.z,u=position.y/float(RINGS),turn=position.x/float(SIDES)*6.28318;
  float up=t<0.?0.:(1.-exp(-t*13.))*(1.+.16*exp(-t*7.)*sin(t*26.));
  float gone=clamp((t-a2.y)/.14,0.,1.);
  // It was thrown, not grown: within half a second it slumps to below the knee.
  float sunk=ramp(.16,.52,t),low_=min(1.,.36/max(a1.x,.01));
  float tall=a1.x*up*mix(1.,low_,sunk),curl=a1.w*(.35+.65*up)*(1.+.5*sunk)+.03,a=a1.z,b=a+curl*u;
  vec2 spine=tall*vec2(cos(a)-cos(b),sin(b)-sin(a))/curl;
  vec2 face=vec2(cos(b),-sin(b));
  // Thrown glass: a broad skirt, a thin neck and a drop that did not quite let go.
  float drop=exp(-raise((u-.9)/.07,2.));
  float wide=a1.y*(mix(1.,.12,ramp(0.,.74,u))+.55*exp(-u*13.)+(.14+.2*rnd(seed,3.))*drop);
  wide*=sqrt(max(1.-raise(u,16.),0.))*(1.-gone*.8)*mix(1.,max(.45,low_),sunk);
  float flat_=mix(.34,1.,ramp(.35,.82,u));
  float cup=cos(turn)*cos(turn)*.6*(1.-u)*a1.y;
  float sway=(sin(u*4.+seed*9.)-sin(seed*9.))*.16*a1.y*3.*u;
  float out_=spine.x+face.x*sin(turn)*wide*flat_-cup;
  vec3 at=vec3(out_,max(spine.y+face.y*sin(turn)*wide*flat_,-.02),cos(turn)*wide+sway);
  vec3 way=vec3(face.x*sin(turn)/flat_,face.y*sin(turn)/flat_,cos(turn));
  float c=cos(a2.x),s=sin(a2.x);
  at.xz=vec2(at.x*c-at.z*s,at.x*s+at.z*c);
  way.xz=vec2(way.x*c-way.z*s,way.x*s+way.z*c);
  vOut=way;
  vBit=vec3(turn*.16,u,seed);
  vHeat=vec4(a3.rgb,(.4*exp(-max(t,0.)*13.)+.6*exp(-max(t,0.)/a2.w*(.5+u*.9))));
  vSeen=a0.xyz+at;
  return t<0.||gone>=1.?vec3(a0.x,-9.,a0.z):vSeen;
}
`;

const TONGUE_HEAD = `
varying vec3 vOut,vSeen,vBit;
varying vec4 vHeat;
${HEAVEN}`;

const TONGUE_PAINT = `
  vec3 eye=normalize(cameraPosition-vSeen);
  float ripple=textureLod(noise,vec2(vBit.x+vBit.z*3.,vBit.y*.3+vBit.z),1.).r-.5;
  vec3 face=normalize(vOut+ripple*.6);
  if(dot(face,eye)<0.)face=-face;
  float open_=1.-clamp(dot(face,eye),0.,1.);
  float fresnel=.05+.85*raise(open_,3.4);
  float through=raise(max(dot(-eye,sun)*.5+.5,0.),2.);
  float hot=vHeat.a;
  vec3 tone=vHeat.rgb;
  diffuseColor.rgb=mix(tone*vec3(.22,.1,.012),tone*vec3(.46,.31,.07),ripple+.5)*(1.-.55*raise(open_,2.))*mix(.45,1.1,vBit.y);
  vec3 light=heaven(reflect(-eye,face))*vec3(1.,.86,.6)*fresnel*(1.-hot*.8);
  light+=tone*vec3(1.,.72,.2)*sunlight*(.07+.42*through)*(.25+.75*raise(open_,1.5))*mix(.4,1.,vBit.y)*(1.-hot);
  light+=molten(tone,clamp(hot*(1.05-.3*open_+ripple*.4),0.,1.));
  float body=clamp(.46+.44*raise(open_,1.5)+.2*(1.-vBit.y)+hot,0.,1.);
  float shown=max(body,min(max(light.r,max(light.g,light.b)),1.));
  diffuseColor=vec4(diffuseColor.rgb*body/shown,shown);
  normal=normalize((viewMatrix*vec4(face,0.)).xyz);
  roughnessFactor=.95;
  totalEmissiveRadiance+=light/shown;
`;

const splash = () => {
  const points: number[] = [];

  for (let i = 0; i < SIDES; i += 1) {
    for (let ring = 0; ring < RINGS; ring += 1) {
      const lower = [i, ring, 0, i, ring + 1, 0, i + 1, ring, 0];
      points.push(...lower, i + 1, ring, 0, i, ring + 1, 0, i + 1, ring + 1, 0);
    }
  }

  return new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3));
};

const tongues = (stage: Stage) =>
  shareSwarm(stage, "sola-tongues", ({ low, uniforms }) => {
    const { depth, material } = solid({
      head: TONGUE_HEAD,
      paint: TONGUE_PAINT,
      roughness: 0.14,
      uniforms: {
        noise: uniforms.noise,
        now: uniforms.now,
        sky: uniforms.sky,
        sun: uniforms.sun,
        sunlight: uniforms.sunlight,
      },
      vertex: TONGUE.replaceAll("SIDES", String(SIDES)).replaceAll("RINGS", String(RINGS)),
    });

    material.transparent = true;
    material.forceSinglePass = true;

    return {
      capacity: low ? 60 : 150,
      depth,
      form: splash(),
      material,
      slots: ["a0", "a1", "a2", "a3"],
    };
  });

export interface Tongue {
  /** Its foot. */
  at: T.Vector3;
  /** Metres along its bend. */
  tall: number;
  /** Half the width of its foot in metres. */
  wide: number;
  /** Radians from upright at the foot, towards the ground angle `lean` (from x towards z). */
  tilt: number;
  /** Radians it bends further on the way up. */
  curl: number;
  lean: number;
  color?: T.ColorRepresentation;
  /** Seconds it stands. Add `shards` at that moment. */
  hold: number;
  /** Seconds until its heat has dropped to a third. Default 0.4. */
  cool?: number;
  delay?: number;
}

/** A splash of molten glass that is thrown up, and sets before it can fall. Casts a shadow. */
export const tongue = (stage: Stage, one: Tongue) => {
  const swarm = tongues(stage);
  const birth = stage.now + (one.delay ?? 0);
  tone.set(one.color ?? "#ffc24a");
  const place = swarm.claim(birth + one.hold + 0.2);
  swarm.put(place, 0, one.at.x, one.at.y, one.at.z, birth);
  swarm.put(place, 1, one.tall, one.wide, one.tilt, one.curl);
  swarm.put(place, 2, one.lean, one.hold, Math.random(), one.cool ?? 0.4);
  swarm.put(place, 3, tone.r, tone.g, tone.b, 0);
};
