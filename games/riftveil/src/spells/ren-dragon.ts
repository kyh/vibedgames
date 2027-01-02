import * as T from "three";
import { dust, streak } from "../fx/index.ts";
import { solid } from "../fx/solid.ts";
import type { Stage } from "../fx/types.ts";
import { ink, paper } from "./ren-ink.ts";
import { dragonHead } from "./ren-head.ts";

const LONG = 8;
const WOUND = 1.15;
const HIGH = 1.45;
const LASTS = 0.4;
const BENDS = 2.4;
const AHEAD = 1.3;

const PATH = `
uniform vec3 begin_,heading;
uniform float reach_;
vec3 path(float s){
  float k=ramp(0.,2.,s)*(1.-ramp(reach_-1.,reach_+2.5,s)),l=max(s-reach_,0.);
  float eases=${BENDS.toFixed(1)}*(1.-exp(-l/${BENDS.toFixed(1)}));
  float on=min(s,reach_)+l*.5+eases*.5,off=sin(s*1.3)*${WOUND.toFixed(2)}*k;
  vec3 side=vec3(-heading.z,0.,heading.x);
  float y=${HIGH.toFixed(2)}+.85*cos(s*1.3)*k+(l-eases)*.87;
  return begin_+heading*on+side*off+vec3(0.,y,0.);
}`;

const { smoothstep } = T.MathUtils;

const VERTEX = `
uniform float front,now,gone;
varying vec3 vOut,vSkin;
varying float vKind,vShare,vAway;
${PATH}
float girth(float u){return .34*(1.-gone)*(.66+.34*ramp(0.,.16,u))*(1.-.96*ramp(.25,1.,u));}
vec3 place(){
  float u=position.x,s=front-u*${LONG.toFixed(1)};
  float at=max(s,0.);
  vec3 middle=path(at),along=normalize(path(at+.12)-path(max(at-.12,0.))+heading*1e-4);
  vec3 side=normalize(cross(along,vec3(0.,1.,0.))),rise=cross(side,along);
  // Slim where it comes close to the camera, so that it never stands before the fighter inside it.
  float born=ramp(0.,1.3,s)*ramp(1.6,5.,length(middle-cameraPosition)),wide=girth(u)*born;
  float turn=position.y*6.28318;
  vec3 out_=rise*cos(turn)+side*sin(turn);
  vKind=position.z;
  vShare=u;
  vSkin=vec3(u*${LONG.toFixed(1)},position.y,position.y);
  vec3 world=middle+out_*wide*vec3(1.,1.06,1.);
  if(position.z>1.5){
    // Ribbons of wind wound about it, wide of its skin, which outrun its tail.
    float k=position.z-2.,a=k*2.1+u*(5.+k)-now*3.,reach=wide*1.25+(.16+.1*sin(u*9.+k*3.))*born*(1.-gone);
    vec3 off=rise*cos(a)+side*sin(a),over_=cross(off,along);
    out_=off;
    world=middle+off*reach+over_*(position.y-.5)*(.1+.16*sin(3.14159*u))*born*(1.-gone)*(1.+.5*sin(k*5.));
  }else if(position.z>.5){
    // The mane along its back, swept towards the tail.
    float tall=(.26+.05*sin(u*57.))*born*(1.-.65*u)*(1.-gone);
    out_=normalize(side+rise*.3);
    world=middle+rise*(wide*.9+tall*position.y)-along*position.y*(.22+tall);
    world+=side*sin(now*23.-u*60.+position.y*2.)*.07*position.y*born;
  }
  vOut=(viewMatrix*vec4(out_,0.)).xyz;
  vAway=length(world-cameraPosition);
  return s<0.?vec3(begin_.x,-9.,begin_.z):world;
}
`;

const HEAD = `
uniform sampler2D noise;
uniform vec3 sunlight,sky;
uniform float gone,now,charge;
varying vec3 vOut,vSkin;
varying float vKind,vShare,vAway;
// A row of round scales laid over the next: how far from its own middle, and which it is.
vec3 scale(vec2 p){
  float row=floor(p.y);
  vec2 f=vec2(fract(p.x+.5*mod(row,2.))-.5,fract(p.y));
  float d=length(f*vec2(1.,.82));
  if(d<.56)return vec3(d/.56,floor(p.x+.5*mod(row,2.)),row);
  row+=1.;
  f=vec2(fract(p.x+.5*mod(row,2.))-.5,f.y-1.);
  return vec3(min(length(f*vec2(1.,.82))/.56,1.),floor(p.x+.5*mod(row,2.)),row);
}
`;

const PAINT = `
float grain=texture2D(noise,vec2(vSkin.y*2.,vSkin.x*.16)).r;
float hair=texture2D(noise,vec2(vSkin.y*3.,vSkin.x*.09-now*.5)).b;
if(vAway<1.8)discard;
vec3 eye=normalize(vViewPosition);
vec3 n=normalize(vOut);
if(dot(n,eye)<0.)n=-n;
vec3 wet=vec3(.01,.11,.095);
if(vKind>1.5){
  float strand=texture2D(noise,vec2(vSkin.x*.05-now*.35+vKind,vSkin.y*.32+vKind*.3)).b*.7+texture2D(noise,vec2(vSkin.x*.09-now*.6,vSkin.y*.8+vKind)).b*.45;
  float rest=abs(vSkin.y-.5)*2.;
  if(strand<.47+.3*rest*rest+.25*ramp(.6,1.,vShare))discard;
  diffuseColor.rgb=vec3(.3,.78,.64);
  totalEmissiveRadiance+=vec3(.06,.5,.38)*(.4+charge);
  roughnessFactor=.95;
  normal=n;
}else if(vKind>.5){
  float lock=texture2D(noise,vec2(vSkin.x*.62+vSkin.y*.16,vSkin.y*.1)).b*.75+texture2D(noise,vec2(vSkin.x*1.3+vSkin.y*.3,.3)).r*.35;
  diffuseColor.rgb=mix(wet,vec3(.14,.62,.48),vSkin.y*lock);
  totalEmissiveRadiance+=vec3(.03,.34,.26)*vSkin.y*vSkin.y*(.4+charge);
  roughnessFactor=.9;
  normal=n;
}else{
  vec3 s=scale(vec2(vSkin.y*18.,vSkin.x*7.));
  float down=-cos(vSkin.y*6.28318);
  float belly=ramp(.35,.62,down);
  float own=rnd(s.y,s.z);
  float lip=ramp(.55,.9,s.x)*(1.-ramp(.9,1.,s.x));
  vec3 stone=mix(vec3(.03,.3,.23),vec3(.18,.62,.48),own*own)*(.3+1.1*s.x);
  stone=mix(stone+vec3(.3,.66,.52)*lip*.42,wet,ramp(.9,1.,s.x)*.9);
  stone=mix(stone,wet,ramp(-.55,-.95,down)*.85);
  // Whole stretches are only ink, where the brush ran wet.
  float bare=ramp(.52,.66,texture2D(noise,vec2(vSkin.y,vSkin.x*.11+.4)).r+.12*own);
  vec3 skin=mix(stone,wet*(.7+1.2*hair),bare*.5);
  float rib=.5+.5*cos(vSkin.x*24.);
  skin=mix(skin,vec3(.42,.62,.5)*(.4+.7*rib),belly);
  diffuseColor.rgb=skin;
  roughnessFactor=mix(.3,.85,max(bare,belly));
  vec2 tip=vec2(dFdx(s.x),dFdy(s.x))*(1.-belly)*(1.-bare);
  normal=normalize(n+vec3(tip*.9,0.));
  float rim=raise(1.-clamp(dot(n,eye),0.,1.),3.);
  totalEmissiveRadiance+=vec3(.2,.5,.36)*rim*.3*(1.-bare);
  // Thunder runs under the scales from tail to head.
  float pulse=exp(-raise((fract(vSkin.x*.16+now*2.6)-.5)*5.,2.));
  totalEmissiveRadiance+=vec3(.35,1.9,1.45)*charge*(.3+1.3*pulse)*ramp(.8,1.,s.x)*(1.-belly*.6);
}
`;

const ALONG = 150;
const AROUND = 16;

const skin = () => {
  const points: number[] = [];
  const index: number[] = [];

  const sheet = (across: number, kind: number) => {
    const first = points.length / 3;

    for (let i = 0; i <= ALONG; i += 1) {
      for (let j = 0; j <= across; j += 1) {
        points.push(i / ALONG, j / across, kind);
      }
    }

    for (let i = 0; i < ALONG; i += 1) {
      for (let j = 0; j < across; j += 1) {
        const a = first + i * (across + 1) + j;
        const b = a + across + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  };

  sheet(AROUND, 0);
  sheet(3, 1);

  for (const ribbon of [2, 3, 4, 5]) {
    sheet(1, ribbon);
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(points, 3))
    .setIndex(index);
};

const spot = new T.Vector3();
const last = new T.Vector3();
const bend = new T.Vector3();
const along = new T.Vector3();
const side = new T.Vector3();
const rise = new T.Vector3();
const basis = new T.Matrix4();
const world = new T.Vector3(0, 1, 0);

const make = (stage: Stage) => {
  const own = {
    begin_: { value: new T.Vector3() },
    charge: { value: 1 },
    front: { value: 0 },
    gone: { value: 0 },
    heading: { value: new T.Vector3(0, 0, 1) },
    reach_: { value: 11 },
  };

  const { noise, now, sky, sunlight } = stage.uniforms;

  const { depth, material } = solid({
    head: HEAD,
    paint: PAINT,
    roughness: 0.4,
    uniforms: { ...own, noise, now, sky, sunlight },
    vertex: VERTEX,
  });

  const torso = new T.Mesh(skin(), material);
  torso.customDepthMaterial = depth;
  torso.castShadow = true;
  torso.receiveShadow = true;
  torso.frustumCulled = false;
  const head = dragonHead(stage);
  const object = new T.Group();
  object.add(torso, head);
  let after = -1;
  let since = 0;

  const path = (s: number, out: T.Vector3) => {
    const length = own.reach_.value;
    const way = own.heading.value;
    const k = smoothstep(s, 0, 2) * (1 - smoothstep(s, length - 1, length + 2.5));
    const leap = Math.max(s - length, 0);
    const eases = BENDS * (1 - Math.exp(-leap / BENDS));
    const on = Math.min(s, length) + leap * 0.5 + eases * 0.5;
    const off = Math.sin(s * 1.3) * WOUND * k;
    const y = HIGH + 0.85 * Math.cos(s * 1.3) * k + (leap - eases) * 0.87;

    return out
      .set(-way.z * off, y, way.x * off)
      .addScaledVector(way, on)
      .add(own.begin_.value);
  };

  const lead = () => {
    const s = own.front.value;
    path(s - 0.25, spot);
    path(s + 0.35, along)
      .sub(spot)
      .normalize();
    side.crossVectors(world, along).normalize();
    rise.crossVectors(along, side);
    head.matrix.copy(basis.makeBasis(side, rise, along)).setPosition(spot);
    const size = 1.05 * smoothstep(s, 0, 2) * (1 - own.gone.value);
    head.matrix.scale(last.setScalar(Math.max(size, 0.001)));
  };

  const shed = () => {
    const s = own.front.value - Math.random() ** 1.4 * LONG * 0.8;

    if (s < 0.4) {
      return;
    }

    path(s, spot);
    path(Math.max(s - 1.1, 0), bend);
    path(Math.max(s - 2.6, 0), last);
    along.subVectors(spot, bend).normalize();
    const turn = Math.random() * 6.28;
    const off = 0.45 + Math.random() * 0.4;
    side.set(-along.z * Math.cos(turn) * off, Math.sin(turn) * off, along.x * Math.cos(turn) * off);

    streak(stage, {
      color: Math.random() < 0.5 ? ink : paper,
      from: last.add(side),
      life: 0.3 + Math.random() * 0.25,
      over: bend.add(side),
      share: 1,
      solid: 0.85,
      to: spot.add(side),
      width: 0.03 + Math.random() ** 2 * 0.07,
    });

    dust(stage, {
      at: spot.sub(side),
      color: "#4f9a88",
      count: 1,
      density: 0.22,
      life: [0.7, 1.4],
      size: [0.25, 0.5],
      speed: [0.5, 2],
      way: along,
    });

  };

  return {
    object,
    path,
    end: () => {
      after = 0;
    },
    move: (front: number) => {
      own.front.value = front + AHEAD;
    },
    start: (from: T.Vector3, way: T.Vector3, length: number) => {
      own.begin_.value.copy(from);
      own.heading.value.copy(way);
      own.reach_.value = length;
      own.front.value = 0;
      own.gone.value = 0;
      own.charge.value = stage.reduced ? 0.3 : 1;
      after = -1;
    },
    update: (dt: number) => {
      if (after >= 0) {
        after += dt;
        own.front.value = own.reach_.value + AHEAD + 40 * after + 55 * after * after;
        own.gone.value = smoothstep(after, 0.2, LASTS);
        own.charge.value = Math.max(0, own.charge.value - dt * 1.4);
      }

      lead();
      since += dt;

      if (since > (stage.low ? 0.035 : 0.014)) {
        since = 0;
        shed();
        shed();
      }

      return after < LASTS;
    },
  };
};

/** A dragon of wind, thunder and jade scales that winds down a lane and is gone into the sky. */
export const dragon = (stage: Stage, from: T.Vector3, way: T.Vector3, length: number) => {
  const one = stage.take("ren-dragon", make);
  one.start(from, way, length);

  return one;
};
