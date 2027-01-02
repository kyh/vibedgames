import * as T from "three";
import { solid } from "../fx/solid.ts";
import { shareSwarm } from "../fx/swarm.ts";
import type { Body, Stage } from "../fx/types.ts";
import { STEEL, swordForm } from "./cael-steel.ts";

const DROP = 0.13;

const SHOWN = 0.62;

const HEAD = `
varying vec3 vBit;
varying vec2 vPart;
varying vec4 vTone;
varying float vCut;
${STEEL}`;

const PAINT = `
vec3 eye=normalize(vViewPosition),shine;
float across=vPart.y,line=texture2D(noise,vec2(vBit.x*.9,vBit.y*.03)).a-.5;
float cloud_=texture2D(noise,vBit.xy*.16+vBit.z).r;
bool blade=vPart.x<.5;
vec3 tone=blade?vTone.rgb:vPart.x<1.5?vTone.rgb*vec3(.62,.66,.72):vec3(.07,.1,.13);
diffuseColor.rgb=steel(tone*(.75+.5*cloud_),normal,eye,blade?line:line*.4,shine);
roughnessFactor=.32;
if(blade){
  // Ground edges, and a crack of the rift that runs down the middle.
  shine+=vec3(.9,.97,1.)*ramp(.84,.97,abs(across))*.34;
  float wander=(texture2D(noise,vec2(vBit.y*.34,.6)).b-.35)*.34;
  float crack_=abs(across-wander),wide=.17+.1*texture2D(noise,vec2(vBit.y*.5,.2)).r;
  float hole=1.-ramp(wide*.6,wide,crack_);
  diffuseColor.rgb*=1.-hole;
  shine=mix(shine,vec3(.006,.014,.02),hole)+vTone.rgb*exp(-abs(crack_-wide)*26.)*(.28+vTone.a);
}
// In the air it is white hot from the rift; it cools in the stone.
float hot=ramp(.36,1.4,vTone.a);
shine+=(vec3(.16,.62,.86)*(.5+.5*abs(across))+shine*.9)*hot*(blade?1.:.5);
totalEmissiveRadiance+=shine+vec3(.72,.95,1.)*exp(-max(vCut,0.)*16.)*step(vCut,9.)*.9;
`;

const CLEAR = `
// What stands between the camera and its fighter thins out instead of filling the picture.
float grain_=fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
if(ramp(3.2,6.4,length(vViewPosition))<grain_)discard;
`;

const FALL = `
uniform float now;
attribute vec2 part;
attribute vec4 a0,a1,a2,a3; // foot, landing | long yaw tilt lean | high hang hold seed | color deep
varying vec3 vBit;
varying vec2 vPart;
varying vec4 vTone;
varying float vCut;
vec3 place(){
  float t=now-a0.w,tall=a1.x,deep=a3.w;
  float out_=ramp(-DROP-a2.y,-DROP,t)*SHOWN*tall;
  float u=clamp((t+DROP)/DROP,0.,1.);
  float tip=mix(a2.x-out_,-deep,raise(u,1.7));
  float gone=clamp((t-a2.z)/.55,0.,1.);
  float high=position.y*tall,top=t<0.?a2.x-tip:tall*(1.-gone*gone);
  float thin=high>top?0.:1.;
  high=min(high,top);
  vec3 at=vec3(position.x*thin*tall,tip+high,position.z*thin*tall);
  float c=cos(a1.y),s=sin(a1.y);
  at.xz=vec2(at.x*c-at.z*s,at.x*s+at.z*c);
  // It rings in the stone: the further from the floor, the wider it swings.
  float swing=t<0.?0.:exp(-t*2.9)*sin(t*44.)*.05+exp(-t*9.)*.06;
  float lever=max(high-deep,0.)/tall;
  at.xz+=vec2(cos(a1.w),sin(a1.w))*swing*lever*lever*tall;
  c=cos(a1.z);s=sin(a1.z);
  vec2 way=vec2(cos(a1.w),sin(a1.w));
  float along=dot(at.xz,way),over=along*c+at.y*s;
  at.xz+=way*(over-along);
  at.y=at.y*c-along*s;
  vBit=position*tall+a2.w*3.;
  vPart=part;
  vTone=vec4(a3.rgb,1.5*exp(-max(t,0.)*4.5));
  vCut=gone>0.?top-position.y*tall:99.;
  return t<-DROP-a2.y||gone>=1.?vec3(a0.x,-9.,a0.z):a0.xyz+at;
}
`;

const reflections = ({ noise, now, sky, sun, sunlight }: Stage["uniforms"]) => ({
  noise,
  now,
  sky,
  sun,
  sunlight,
});

const falling = (stage: Stage) =>
  shareSwarm(stage, "cael-swords", ({ low, uniforms }) => ({
    ...solid({
      head: HEAD,
      paint: CLEAR + PAINT,
      roughness: 0.3,
      uniforms: reflections(uniforms),
      vertex: FALL.replaceAll("DROP", DROP.toFixed(3)).replaceAll("SHOWN", SHOWN.toFixed(3)),
    }),
    capacity: low ? 18 : 36,
    form: swordForm(),
    slots: ["a0", "a1", "a2", "a3"],
  }));

export interface Sword {
  /** Where it enters the floor. */
  at: T.Vector3;
  /** Seconds until it lands. */
  delay: number;
  /** Metres from tip to pommel. */
  tall: number;
  /** Angle on the ground that its edges point along. */
  turn: number;
  /** Radians it leans over, towards the ground angle `lean`. */
  tilt: number;
  lean: number;
  /** Metres along its own line that it comes from. */
  high: number;
  /** Seconds it hangs out of the sky first. */
  hang: number;
  /** Seconds it stands. */
  hold: number;
  color: T.ColorRepresentation;
}

const tone = new T.Color();

/** A sword that slides out of the sky, falls, goes into the floor and rings there. */
export const sword = (stage: Stage, one: Sword) => {
  const swarm = falling(stage);
  const lands = stage.now + one.delay;
  tone.set(one.color);
  const place = swarm.claim(lands + one.hold + 0.55);
  swarm.put(place, 0, one.at.x, 0, one.at.z, lands);
  swarm.put(place, 1, one.tall, one.turn, one.tilt, one.lean);
  swarm.put(place, 2, one.high, one.hang, one.hold, Math.random());
  swarm.put(place, 3, tone.r, tone.g, tone.b, one.tall * 0.17);
};

const SWEPT = `
uniform vec3 middle;
uniform vec4 pose; // turn, metres to the tip, height, share that is gone
uniform vec3 color;
uniform float roll;
attribute vec2 part;
varying vec3 vBit;
varying vec2 vPart;
varying vec4 vTone;
varying float vCut;
vec3 place(){
  float s=min(position.y/.74,1.),far=mix(pose.y,min(.9,pose.y*.4),s);
  float wide=part.x>.5?0.:1.,size=pose.y*1.08*min(1.,(1.-pose.w)*3.);
  // Broad in the belly, narrow where it leaves the hand, and bent back like a sabre.
  wide*=mix(1.,.16,ramp(.55,1.,s))*1.25;
  vec3 way=vec3(cos(pose.x),0.,sin(pose.x)),side=vec3(-way.z*cos(roll),sin(roll),way.x*cos(roll));
  vec3 at=way*far+(side*position.x+cross(way,side)*position.z*1.4)*size*wide;
  at+=side*(raise(1.-s,2.2)-.35*(1.-s))*.3*pose.y;
  vBit=position*6.;
  vPart=part;
  vTone=vec4(color,.35);
  vCut=(s-pose.w*1.15+.12)*3.;
  return middle+at+vec3(0.,pose.z,0.);
}
`;

const LEAVES = 0.2;
const LASH = 0.065;
const ENDS = 0.04;

const foot = new T.Vector3();
const ahead = new T.Vector3();

const makeBlade = (stage: Stage) => {
  const own = {
    color: { value: new T.Color() },
    middle: { value: new T.Vector3() },
    pose: { value: new T.Vector4() },
    roll: { value: 0 },
  };

  const { depth, material } = solid({
    head: HEAD,
    paint: `if(vCut<(texture2D(noise,vBit.xy*.3).r-.5)*.5)discard;\n${PAINT}`,
    roughness: 0.3,
    uniforms: { ...reflections(stage.uniforms), ...own },
    vertex: SWEPT,
  });

  const object = new T.Mesh(swordForm(), material);
  object.customDepthMaterial = depth;
  object.castShadow = true;
  object.frustumCulled = false;
  let body: Body | undefined;
  let age = 0;
  let draws = 0;
  let reach = 0;
  let arc = 0;

  const swung = (t: number) => {
    const back = Math.min(1, Math.max(0, 1 + (t + LASH) / Math.max(0.01, draws - LASH)));
    const drawn = draws > 0 ? 1 - (1 - back) ** 3 : 1;
    const u = T.MathUtils.smoothstep(t, -LASH, ENDS);
    const over = Math.max(0, t - ENDS);
    const turn = T.MathUtils.lerp(arc + 0.35 + 0.5 * drawn, -arc, u);
    own.pose.value.set(
      turn - 0.08 * (1 - Math.exp(-over * 9)),
      reach * T.MathUtils.lerp(0.14 + 0.3 * drawn, 1, Math.min(1, u * 2.2)),
      0.95 - 0.35 * u,
      Math.min(1, over / LEAVES),
    );
    own.roll.value = T.MathUtils.lerp(-0.45, 0.16, u);
  };

  return {
    object,
    start: (options: Swing) => {
      ({ arc, body, reach } = options);
      draws = options.draws ?? 0;
      own.color.value.set(options.color);
      age = 0;
    },
    update: (dt: number) => {
      if (!body) {
        return false;
      }

      age += dt;
      swung(age - draws);
      body.forward(ahead);
      own.middle.value.copy(body.foot(foot));
      own.pose.value.x += Math.atan2(ahead.z, ahead.x);

      return draws > 0 ? age < draws + 0.012 : age < ENDS + LEAVES;
    },
  };
};

export interface Swing {
  body: Body;
  /** Radians to each side of where the fighter faces. */
  arc: number;
  /** Metres to its point. */
  reach: number;
  color: T.ColorRepresentation;
  /** Seconds it is drawn back for. Left out: it cuts. */
  draws?: number;
}

/**
 * One blade as long as the spell reaches: drawn back at the right, then swept round to the left. The
 * drawn one already lashes out as its time ends, and the cut goes on from the middle of the arc, so
 * steel, blow and number meet.
 */
export const swing = (stage: Stage, options: Swing) => {
  stage.take("cael-blade", makeBlade).start(options);
};
