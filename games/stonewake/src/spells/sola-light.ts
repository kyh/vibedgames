import * as T from "three";
import { glow } from "../fx/glow.ts";
import { crackTexture } from "../fx/noise.ts";
import { card, shareSwarm, strip } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const LOOP = `
uniform float now;
attribute vec4 a0,a1,a2,a3,a4; // from birth | bend life | bend width | to seed | color lash
varying vec2 vAt;
varying vec3 vColor;
varying vec4 vForm;
vec3 curve(float u,float grown,float t){
  vec3 p1=mix(a0.xyz,a1.xyz,grown),p2=mix(a0.xyz,a2.xyz,grown),p3=mix(a0.xyz,a3.xyz,grown);
  float v=1.-u;
  vec3 at=a0.xyz*v*v*v+3.*p1*u*v*v+3.*p2*u*u*v+p3*u*u*u;
  // It whips: a wave runs out along it and dies.
  vec3 side=normalize(cross(a3.xyz-a0.xyz,vec3(0.,1.,0.))+1e-4);
  float wave=sin(u*7.-t*19.+a3.w*6.)*u*v*4.;
  return at+(side+vec3(0.,.5,0.))*wave*(.1+.24*exp(-t*5.));
}
void main(){
  float t=now-a0.w,life=t/a1.w;
  float grown=1.-exp(-max(t,0.)/a4.w*3.);
  float u=position.x;
  // The near foot lets go first and the rest is pulled out after it.
  float from=ramp(.42,1.,life)*.96;
  u=mix(from,1.,u);
  vec3 at=curve(u,grown,t),way=curve(min(u+.02,1.02),grown,t)-curve(u-.02,grown,t);
  vec4 view=viewMatrix*vec4(at,1.);
  vec3 side=normalize(cross((viewMatrix*vec4(way,0.)).xyz,view.xyz)+vec3(1e-6));
  float width=a2.w*(.55+.75*sin(3.14159*clamp(u,0.,1.)))*(1.-.4*life);
  view.xyz+=side*position.y*max(width,-view.z*.006);
  vAt=vec2(u,position.y);
  vColor=a4.rgb;
  vForm=vec4(life,a3.w,t,ramp(1.,4.5,-view.z)*ramp(0.,.05,position.x+.01));
  gl_Position=life<0.||life>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const LOOP_PAINT = `
uniform sampler2D noise;
varying vec2 vAt;
varying vec3 vColor;
varying vec4 vForm;
void main(){
  float life=vForm.x,seed=vForm.y,t=vForm.z,y=vAt.y;
  float flow=vAt.x*.35-t*.9;
  // Plasma hangs on threads of a field: three strands that part and braid.
  float light=0.,body=0.;
  for(int i=0;i<3;i++){
    float k=float(i);
    vec4 n=texture2D(noise,vec2(vAt.x*.22-t*.22+seed+k*.37,seed*2.+k*.29));
    float off=y-(n.r-.5)*1.5*(.5+life)-(k-1.)*.22;
    float beads=texture2D(noise,vec2(flow*1.6+k*.41,seed+k*.13)).g;
    float wide=.03+.05*beads;
    light+=exp(-off*off/(wide*wide))*raise(beads,1.6)*1.5;
    body+=exp(-off*off*9.);
  }
  float veil=texture2D(noise,vec2(flow,y*.16+seed)).b;
  float edge=1.-ramp(.6,1.,abs(y));
  float torn=ramp(life*1.15-.3,life*1.15+.15,veil*.6+.45*(1.-abs(y))+.1);
  float fade=(1.-ramp(.55,1.,life))*edge*vForm.w;
  float hot=exp(-t*15.);
  vec3 rose=mix(vColor,vec3(1.,.16,.13),.72);
  vec3 c=mix(vColor,vec3(1.,.95,.8)*1.5,hot)*light*torn;
  c+=rose*body*(.1+veil*veil*1.1)*torn*.5;
  float cover=clamp(light*.6+body*.24*torn,0.,.85);
  c*=fade;cover*=fade*torn;
  if(cover+c.r<.006)discard;
  gl_FragColor=vec4(c,cover);
}`;

const loops = (stage: Stage) =>
  shareSwarm(stage, "sola-loops", ({ low, uniforms }) => ({
    capacity: low ? 20 : 48,
    form: strip(30, 2),
    material: glow({
      fragmentShader: LOOP_PAINT,
      uniforms: { ...uniforms },
      vertexShader: LOOP,
    }),
    order: 6,
    slots: ["a0", "a1", "a2", "a3", "a4"],
  }));

export interface Loop {
  from: T.Vector3;
  /** The two points it bends towards on its way. */
  over: T.Vector3;
  past: T.Vector3;
  to: T.Vector3;
  color: T.ColorRepresentation;
  /** Half its width in metres. */
  width: number;
  life: number;
  /** Seconds it takes to lash out. Default 0.1. */
  lash?: number;
  delay?: number;
}

const tone = new T.Color();

/** A prominence: plasma on braided threads that lashes out from one foot, lands, and lets go. */
export const loop = (stage: Stage, one: Loop) => {
  const swarm = loops(stage);
  const birth = stage.now + (one.delay ?? 0);
  tone.set(one.color);
  const place = swarm.claim(birth + one.life);
  swarm.put(place, 0, one.from.x, one.from.y, one.from.z, birth);
  swarm.put(place, 1, one.over.x, one.over.y, one.over.z, one.life);
  swarm.put(place, 2, one.past.x, one.past.y, one.past.z, one.width);
  swarm.put(place, 3, one.to.x, one.to.y, one.to.z, Math.random());
  swarm.put(place, 4, tone.r, tone.g, tone.b, one.lash ?? 0.1);
};

const NEEDLE = `
uniform float now;
attribute vec4 a0,a1,a2; // middle birth | radius turn sweep time | color trace
varying vec2 vAt;
varying vec4 vTint;
varying float vRun,vSeed;
vec3 foot(float run){
  float r=a1.x*(1.-raise(run,1.6)),a=a1.y+a1.z*raise(run,1.35);
  return a0.xyz+vec3(cos(a)*r,0.,sin(a)*r);
}
void main(){
  float run=(now-a0.w)/a1.w;
  bool trace=a2.w>.5;
  float there=clamp(run,0.,1.),u=position.x;
  vec3 at,side;
  if(trace){
    // The line it has burned into the floor behind it.
    float here=max(there-.42*(1.-u),0.);
    at=foot(here)+vec3(0.,.035,0.);
    vec3 way=foot(here+.01)-foot(here-.01);
    side=normalize(vec3(-way.z,0.,way.x)+1e-5)*(.05+.1*u);
    at+=side*position.y;
  }else{
    at=foot(there)+vec3(0.,u*13.,0.);
    vec3 eye=at-cameraPosition;
    side=normalize(vec3(-eye.z,0.,eye.x)+1e-5)*(.07+.09*there+.05*u)*1.6;
    at+=side*position.y;
  }
  vAt=position.xy;
  vTint=vec4(a2.rgb,a2.w);
  vRun=run;
  vSeed=a1.y;
  gl_Position=run<0.||run>=1.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(at,1.);
}`;

const NEEDLE_PAINT = `
uniform sampler2D noise;
uniform float now;
varying vec2 vAt;
varying vec4 vTint;
varying float vRun,vSeed;
void main(){
  float y=abs(vAt.y),born=ramp(0.,.16,vRun);
  vec3 white=vec3(1.,.95,.82);
  if(vTint.w>.5){
    float line=1.-ramp(.35,1.,y);
    float h=vAt.x;
    vec3 c=mix(vec3(.45,.13,.02),mix(vTint.rgb,white*1.5,ramp(.8,1.,h)),ramp(.15,.8,h));
    float a=line*ramp(0.,.3,h)*born;
    gl_FragColor=vec4(c*a*(.5+h),a*.85);
    return;
  }
  float mote=texture2D(noise,vec2(vAt.x*1.7-now*.5+vSeed,vAt.y*.1+vSeed)).g;
  float core=exp(-y*y*26.),sheath=exp(-y*y*5.)*(1.-y);
  float tall=1.-ramp(.3,1.,vAt.x);
  float a=(core*.85+sheath*(.12+.3*mote))*tall*born*(.45+.55*vRun);
  gl_FragColor=vec4((white*core*1.1+vTint.rgb*sheath*(.25+.6*mote))*a,a*.75);
}`;

const needles = (stage: Stage) =>
  shareSwarm(stage, "sola-needles", ({ uniforms }) => ({
    capacity: 48,
    form: strip(24),
    material: glow({
      fragmentShader: NEEDLE_PAINT,
      uniforms: { ...uniforms },
      vertexShader: NEEDLE,
    }),
    order: 6,
    slots: ["a0", "a1", "a2"],
  }));

export interface NeedlesOptions {
  at: T.Vector3;
  radius: number;
  count: number;
  /** Seconds until they meet in the middle. */
  time: number;
  color: T.ColorRepresentation;
}

/** Thin rays that stand on the rim of a circle and wind in to its middle, burning their path. */
export const converge = (stage: Stage, { at, color, count, radius, time }: NeedlesOptions) => {
  const swarm = needles(stage);
  const start = Math.random() * 6.28;
  tone.set(color);

  for (let i = 0; i < count; i += 1) {
    const turn = start + (i / count) * Math.PI * 2;

    for (const trace of [0, 1]) {
      const one = swarm.claim(stage.now + time);
      swarm.put(one, 0, at.x, at.y, at.z, stage.now);
      swarm.put(one, 1, radius, turn, 2.3, time);
      swarm.put(one, 2, tone.r, tone.g, tone.b, trace);
    }
  }
};

const SHAFT = `
uniform vec3 spot;
uniform float wide,tall;
varying vec2 vAt;
varying float vHigh,vNear;
void main(){
  // The half of a round shaft that faces the camera, so its foot sits in the circle it strikes.
  vec2 to=cameraPosition.xz-spot.xz;
  float away=max(length(to),.01);
  to/=away;
  float y=position.y,bulge=min(wide*sqrt(max(1.-y*y,0.)),max(away-1.,0.));
  vec3 at=spot+vec3(-to.y*y*wide+to.x*bulge,position.x*tall,to.x*y*wide+to.y*bulge);
  vAt=vec2(position.x,y);
  vHigh=at.y;
  vec4 view=viewMatrix*vec4(at,1.);
  vNear=ramp(.8,3.,-view.z);
  gl_Position=projectionMatrix*view;
}`;

const SHAFT_PAINT = `
uniform sampler2D noise;
uniform float now,white,power,seed,mild;
uniform vec3 color;
varying vec2 vAt;
varying float vHigh,vNear;
void main(){
  float y=vAt.y,thick=sqrt(max(1.-y*y,0.));
  float around=asin(clamp(y,-1.,1.))*.32;
  float ray=texture2D(noise,vec2(around*1.1+seed,vHigh*.006+now*.03)).r;
  float fine=texture2D(noise,vec2(around*3.7-seed,vHigh*.012-now*.05)).b;
  vec4 dust_=texture2D(noise,vec2(around*1.5+now*.02,vHigh*.11+now*.16));
  // Parted into separate rays, as light is that comes down through a broken roof.
  float beams=ramp(.42,.62,ray)*.7+raise(fine,2.)*.5;
  float rim=raise(1.-thick,4.);
  float body=thick*(.07+.6*beams)+.2*rim;
  body*=.5+.8*dust_.g;
  float top=1.-ramp(.25,1.,vAt.x);
  // It is thinner where the fighters stand, or nobody would see who was struck.
  float foot=(ramp(0.,.5,vHigh+dust_.r*.3)*.35+.65)*mix(.38,1.,ramp(.8,3.2,vHigh));
  float a=clamp(body*top*foot*power,0.,1.)*vNear*mild;
  vec3 hot=vec3(1.,.96,.84);
  vec3 c=mix(mix(color*vec3(1.,.82,.55),vec3(1.,.9,.66),clamp(beams,0.,1.))*(.5+.6*beams),hot*1.2,clamp(white*(.45+.55*thick),0.,1.));
  a=mix(a,max(a,thick*.85*top*vNear),white);
  if(a<.004)discard;
  gl_FragColor=vec4(c*a,a*mix(.3,.75,white));
}`;

const makeShaft = (stage: Stage) => {
  const own = {
    color: { value: new T.Color() },
    mild: { value: 1 },
    power: { value: 0 },
    seed: { value: 0 },
    spot: { value: new T.Vector3() },
    tall: { value: 20 },
    white: { value: 0 },
    wide: { value: 1 },
  };

  const object = new T.Mesh(
    strip(10, 14),
    glow({
      fragmentShader: SHAFT_PAINT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: SHAFT,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 7;
  const blaze = stage.low ? 0.35 : 0.65;
  let age = 0;
  let life = 1;
  let radius = 1;

  return {
    object,
    start: (
      at: T.Vector3,
      color: T.ColorRepresentation,
      wide: number,
      seconds: number,
      mild: number,
    ) => {
      own.mild.value = mild;
      own.spot.value.copy(at);
      own.color.value.set(color);
      own.seed.value = Math.random();
      radius = wide;
      life = seconds;
      age = 0;
    },
    update: (dt: number) => {
      const old = age / life;
      const shut = T.MathUtils.smoothstep(old, 0.3, 0.95);
      own.wide.value = radius * (1 - Math.exp(-age * 45 - 0.6)) * (1 - 0.93 * shut);
      own.white.value = stage.reduced || own.mild.value < 1 ? 0 : blaze * Math.exp(-age * 22);
      own.power.value = (1 - T.MathUtils.smoothstep(old, 0.72, 1)) * (1 + 1.2 * shut);
      age += dt;

      return old < 1;
    },
  };
};

/** Noon comes down: a round shaft of light with its foot in a circle, which then closes to a thread. */
export const shaft = (
  stage: Stage,
  at: T.Vector3,
  color: T.ColorRepresentation,
  radius: number,
  seconds: number,
  mild = 1,
) => {
  stage.take("sola-shaft", makeShaft).start(at, color, radius, seconds, mild);
};

const STAR = `
uniform float size;
varying vec3 vAt,vFace,vEye;
void main(){
  vAt=position;
  vec4 view=modelViewMatrix*vec4(position*size,1.);
  vFace=normalize(mat3(modelViewMatrix)*position);
  vEye=normalize(-view.xyz);
  gl_Position=projectionMatrix*view;
}`;

const STAR_PAINT = `
uniform sampler2D noise,cracks;
uniform float now,power,beat;
uniform vec3 color;
varying vec3 vAt,vFace,vEye;
void main(){
  float face=clamp(dot(normalize(vFace),normalize(vEye)),0.,1.);
  vec3 p=vAt;
  float turn=now*.25;
  p.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p.xz;
  vec3 w=abs(p);w*=w;w*=w;w/=w.x+w.y+w.z;
  vec2 drift=vec2(now*.012,-now*.02);
  // Grains of boiling light with darker lanes between them, and a few spots.
  float lane=texture2D(cracks,p.zy*.5+drift).r*w.x+texture2D(cracks,p.xz*.5+drift).r*w.y+texture2D(cracks,p.xy*.5+drift).r*w.z;
  float cloud_=texture2D(noise,p.xy*.35+p.z*.2+drift*3.).r;
  float braid=texture2D(noise,p.xy*.5+p.z*.35-drift*4.).b;
  float grain=clamp(mix(ramp(0.,.8,lane)*.55+.25,1.,braid*.8)*(.25+1.05*cloud_),0.,1.);
  float spotted=ramp(.36,.24,cloud_);
  vec3 deep=color*vec3(.85,.42,.12),bright=vec3(1.,.86,.5)*1.55;
  vec3 c=mix(deep,mix(color*1.1,bright,ramp(.45,.95,grain)),ramp(.12,.55,grain)*(1.-.75*spotted));
  c*=mix(.3,1.,raise(face,.7))*(1.+.7*beat);
  c+=color*vec3(1.,.5,.25)*raise(1.-face,3.)*.5;
  gl_FragColor=vec4(c*power,power);
}`;

const AIR = `
uniform float size;
varying vec2 vAt;
void main(){
  vec4 view=modelViewMatrix*vec4(0.,0.,0.,1.);
  view.xy+=position.xy*size*5.;
  vAt=position.xy*5.;
  gl_Position=projectionMatrix*view;
}`;

const AIR_PAINT = `
uniform sampler2D noise;
uniform float now,power,beat,seed;
uniform vec3 color;
varying vec2 vAt;
void main(){
  float r=length(vAt);
  if(r>5.||r<.9)discard;
  float turn=atan(vAt.y,vAt.x)*.159155;
  float out_=r-1.;
  float broad=wrapped(noise,vec2(turn+seed,out_*.05-now*.035)).r;
  float hair=wrapped(noise,vec2(turn*4.+broad*.25,out_*.05-now*.09)).b;
  // Streamers, long where the field is open.
  float reach=.35+3.2*raise(ramp(.35,.85,broad),1.6)+.6*beat;
  float stream=exp(-out_/reach*2.4)*(.25+1.1*hair*hair);
  float close_=exp(-out_*4.5)*.8;
  float a=(stream*.55+close_)*power*(1.-ramp(3.6,5.,r));
  if(a<.004)discard;
  gl_FragColor=vec4(mix(color,vec3(1.,.9,.66),close_)*a*(1.+.5*beat),a*.3);
}`;

const NEAR = 0.21;

const makeStar = (stage: Stage) => {
  const own = {
    beat: { value: 0 },
    color: { value: new T.Color() },
    cracks: { value: crackTexture() },
    power: { value: 0 },
    seed: { value: 0 },
    size: { value: 0.4 },
  };

  const object = new T.Group();
  const uniforms = { ...stage.uniforms, ...own };

  const body = new T.Mesh(
    new T.IcosahedronGeometry(1, 4),
    glow({
      fragmentShader: STAR_PAINT,
      side: T.FrontSide,
      uniforms,
      vertexShader: STAR,
    }),
  );

  const air = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    glow({ fragmentShader: AIR_PAINT, uniforms, vertexShader: AIR }),
  );

  body.renderOrder = 7;
  air.renderOrder = 6;

  for (const mesh of [air, body]) {
    mesh.frustumCulled = false;
    object.add(mesh);
  }

  const light = { color: own.color.value, distance: 9, intensity: 0, position: object.position };
  let radius = 0.4;
  let risen = 0;
  let ending = false;

  return {
    object,
    start: (color: T.ColorRepresentation, size: number) => {
      own.color.value.set(color);
      own.seed.value = Math.random();
      own.power.value = 0;
      own.beat.value = 0;
      risen = 0;
      radius = size;
      ending = false;
    },
    move: (at: T.Vector3) => {
      object.position.copy(at);
    },
    beat: () => {
      own.beat.value = stage.reduced ? 0.3 : 1;
    },
    end: () => {
      ending = true;
    },
    update: (dt: number) => {
      const { beat, power, size } = own;
      risen = T.MathUtils.damp(risen, ending ? 0 : 1, ending ? 9 : 7, dt);
      const { aspect, fov } = stage.camera;
      const away = object.position.distanceTo(stage.camera.position);
      const view = Math.tan(T.MathUtils.degToRad(fov / 2)) * Math.sqrt(Math.min(1, aspect / 1.78));
      power.value = risen * T.MathUtils.smoothstep(away, 1, 3.4);
      beat.value = T.MathUtils.damp(beat.value, 0, 5, dt);
      const whole = radius * risen * (1 + 0.22 * beat.value);
      size.value = Math.max(0.01, Math.min(whole, away * view * NEAR));
      light.intensity = (17 + 20 * beat.value) * risen;
      stage.shine(light);

      return !ending || risen > 0.04;
    },
  };
};

/** A small sun that stands in the air. Held: `move`, `beat` for a pulse, `end`. */
export const star = (stage: Stage, color: T.ColorRepresentation, size: number) => {
  const one = stage.take("sola-star", makeStar);
  one.start(color, size);

  return one;
};

const SEATS = 8;

const DAY = `
uniform vec3 spot;
uniform float wide;
varying vec2 vAt,vWorld;
void main(){
  vAt=position.xy*wide*1.5;
  vWorld=spot.xz+vAt;
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld.x,.03,vWorld.y,1.);
}`;

const DAY_PAINT = `
uniform sampler2D noise;
uniform float now,ground,wide,power,wave,high;
uniform vec2 lamp; // where the sun stands over it, from the middle
uniform vec3 color;
uniform vec3 casters[SEATS]; // x z from the middle, 1 when someone stands there
varying vec2 vAt,vWorld;
void main(){
  float r=length(vAt);
  if(length(vWorld)>ground)discard;
  float torn=texture2D(noise,vWorld*.16).r-.5;
  float lit=1.-ramp(wide*.9,wide*.97,r+torn*.5);
  lit*=ramp(r-.3,r+.3,wide*1.2*power);
  // Everyone in its light throws a long hard shadow away from it.
  float shade=0.;
  for(int i=0;i<SEATS;i++){
    vec3 one=casters[i];
    if(one.z<.5)continue;
    vec2 here=vAt-lamp;
    one.xy-=lamp;
    float d=length(one.xy);
    vec2 way=normalize(one.xy+vec2(1e-4,0.));
    float along=dot(here,way)-d,across=abs(dot(here,vec2(-way.y,way.x)));
    float long_=max(d,.35)*1.75/max(high-1.75,.4);
    float part=clamp(along/long_,0.,1.);
    // Feet, hips, shoulders, head.
    float girth=(.16+.16*ramp(.15,.6,part)-.2*ramp(.78,.86,part)+.03*part)*(1.+part*1.1);
    float own=(1.-ramp(girth*.8,girth,across))*ramp(-.05,.05,along)*(1.-ramp(.94,1.,part));
    shade=max(shade,own);
  }
  vec2 q=vWorld*.24;
  float a=texture2D(noise,q+vec2(now*.022,now*.013)).b;
  float b=texture2D(noise,q*1.27+vec2(-now*.019,now*.026)+.4).b;
  // Light as it falls through moving glass: a web of bright folds.
  float web=raise(min(a,b)*1.55,1.5);
  float pass=exp(-raise((r-wave*wide)/.5,2.))*step(wave,1.1);
  float glow_=(.25+web*(.55+.7*pass))*lit*power*(1.-shade);
  glow_*=.75+.25*ramp(0.,wide*.3,r);
  float dark=shade*power*.92*(1.-ramp(wide*1.05,wide*1.48,r));
  // Around the pool the day is dimmer, and that is what shows from afar.
  float dusk=ramp(wide*.74,wide*.96,r+torn*.35)*(1.-ramp(wide,wide*1.3,r+torn*.25))*power;
  float pool_=lit*power*(1.-shade)*(.5-.2*web);
  dark=max(dark,dusk*.8);
  vec3 dawn=mix(color*vec3(1.,.85,.6),vec3(1.,.42,.3),ramp(wide*.45,wide,r));
  vec3 c=mix(dawn,vec3(1.,.9,.68),clamp(web*web*.7,0.,1.))*glow_+vec3(.035,.016,.02)*dark+vec3(.62,.3,.05)*pool_;
  float cover=clamp(dark+pool_+web*lit*power*.2,0.,.93);
  if(cover+c.r<.004)discard;
  gl_FragColor=vec4(c,cover);
}`;

const makeDay = (stage: Stage) => {
  const casters = Array.from({ length: SEATS }, () => new T.Vector3());

  const own = {
    casters: { value: casters },
    color: { value: new T.Color() },
    high: { value: 3 },
    lamp: { value: new T.Vector2() },
    power: { value: 0 },
    spot: { value: new T.Vector3() },
    wave: { value: 9 },
    wide: { value: 1 },
  };

  const object = new T.Mesh(
    card(),
    glow({
      defines: { SEATS },
      fragmentShader: DAY_PAINT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: DAY,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 4;
  const foot = new T.Vector3();
  const full = stage.low ? 0.7 : 1;
  let ending = false;

  return {
    object,
    start: (at: T.Vector3, color: T.ColorRepresentation, radius: number) => {
      own.spot.value.copy(at);
      own.color.value.set(color);
      own.wide.value = radius;
      own.power.value = 0;
      own.wave.value = 9;
      ending = false;
    },
    lamp: (x: number, metres: number, z: number) => {
      own.lamp.value.set(x, z);
      own.high.value = metres;
    },
    beat: () => {
      own.wave.value = 0;
    },
    end: () => {
      ending = true;
    },
    update: (dt: number) => {
      const { power, spot, wave, wide } = own;
      power.value = T.MathUtils.damp(power.value, ending ? 0 : full, ending ? 5 : 6, dt);
      wave.value += dt * 2.9;

      if (ending && power.value <= 0.02) {
        return false;
      }

      for (const [i, caster] of casters.entries()) {
        const body = stage.body(i);
        body.foot(foot).sub(spot.value);
        const near = Math.hypot(foot.x, foot.z) < wide.value + 0.3;
        caster.set(foot.x, foot.z, Number(body.alive && near));
      }

      return true;
    },
  };
};

/** The floor in the light of that sun, with the shadow of everyone who stands in it. */
export const daylight = (
  stage: Stage,
  at: T.Vector3,
  color: T.ColorRepresentation,
  radius: number,
) => {
  const one = stage.take("sola-day", makeDay);
  one.start(at, color, radius);

  return one;
};

/** Compiles everything here, far under the floor. */
export const warmLight = (stage: Stage) => {
  const at = new T.Vector3(0, -40, 0);
  const color = "#ffffff";
  loop(stage, { color, from: at, life: 0.01, over: at, past: at, to: at, width: 0.01 });
  converge(stage, { at, color, count: 1, radius: 0.01, time: 0.01 });
  shaft(stage, at, color, 0.01, 0.01);
  star(stage, color, 0.01).end();
  daylight(stage, at, color, 0.01).end();
};
