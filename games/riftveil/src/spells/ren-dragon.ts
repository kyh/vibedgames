import * as T from "three";
import { dust, shards, streak, trail } from "../fx/index.ts";
import { solid } from "../fx/solid.ts";
import type { Stage } from "../fx/types.ts";
import { ink, jade, paper } from "./ren-ink.ts";
import { dragonHead } from "./ren-head.ts";

const LONG = 9.5;
const COIL = 1.9;
const HIGH = 1.1;
const LEAPS = 6;
const LASTS = 1.7;
const RISES = 2.9;
const CLIMB = 5.5;
const AHEAD = 1.3;

const PATH = `
uniform vec3 begin_,heading;
uniform float reach_;
vec3 path(float s){
  float k=ramp(0.,2.5,s)*(1.-ramp(reach_-2.5,reach_,s)),l=max(s-reach_,0.),r=max(l-${LEAPS.toFixed(1)},0.);
  float out_=${COIL.toFixed(2)}*(1.-exp(-r/${COIL.toFixed(2)})),turn=r*r/(r+${COIL.toFixed(2)})/${COIL.toFixed(2)};
  float on=min(s,reach_)+min(l,${LEAPS.toFixed(1)})*.9+cos(turn)*out_,off=sin(s*1.25)*.58*k+sin(turn)*out_;
  vec3 side=vec3(-heading.z,0.,heading.x);
  float y=${HIGH.toFixed(2)}+.34*cos(s*1.25+.5)*k+${RISES.toFixed(1)}*ramp(0.,${CLIMB.toFixed(1)},l)+cos(turn)*out_*.55;
  return begin_+heading*on+side*off+vec3(0.,y,0.);
}`;

const { smoothstep } = T.MathUtils;

const VERTEX = `
uniform float front,now;
varying vec3 vOut,vSkin;
varying float vKind,vShare,vAway;
${PATH}
float girth(float u){return .42*(.66+.34*ramp(0.,.16,u))*(1.-.94*ramp(.3,1.,u));}
vec3 place(){
  float u=position.x,s=front-u*${LONG.toFixed(1)};
  float at=max(s,0.);
  vec3 middle=path(at),along=normalize(path(at+.12)-path(max(at-.12,0.))+heading*1e-4);
  vec3 side=normalize(cross(along,vec3(0.,1.,0.))),rise=cross(side,along);
  float born=ramp(0.,1.3,s),wide=girth(u)*born;
  float turn=position.y*6.28318;
  vec3 out_=rise*cos(turn)+side*sin(turn);
  vKind=position.z;
  vShare=u;
  vSkin=vec3(u*${LONG.toFixed(1)},position.y,position.y);
  vec3 world=middle+out_*wide*vec3(1.,1.06,1.);
  if(position.z>1.5){
    // Ribbons of wind wound about it, wide of its skin, which outrun its tail.
    float k=position.z-2.,a=k*2.1+u*(5.+k)-now*3.,reach=wide*1.25+(.16+.1*sin(u*9.+k*3.))*born;
    vec3 off=rise*cos(a)+side*sin(a),over_=cross(off,along);
    out_=off;
    world=middle+off*reach+over_*(position.y-.5)*(.1+.16*sin(3.14159*u))*born*(1.+.5*sin(k*5.));
  }else if(position.z>.5){
    // The mane along its back, swept towards the tail.
    float tall=(.3+.07*sin(u*57.))*born*(1.-.65*u);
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
// It frays towards the tail, and is torn into ink as it goes.
float hold=grain*.6+hair*.5+.12-.36*ramp(.55,1.,vShare)-gone*(1.15+.35*vShare);
if(hold<.0)discard;
if(vAway<2.6&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>vAway/1.4-.86)discard;
vec3 eye=normalize(vViewPosition);
vec3 n=normalize(vOut);
if(dot(n,eye)<0.)n=-n;
vec3 wet=vec3(.012,.026,.03);
if(vKind>1.5){
  float strand=texture2D(noise,vec2(vSkin.x*.05-now*.35+vKind,vSkin.y*.32+vKind*.3)).b*.7+texture2D(noise,vec2(vSkin.x*.09-now*.6,vSkin.y*.8+vKind)).b*.45;
  float rest=abs(vSkin.y-.5)*2.;
  if(strand<.47+.3*rest*rest+.25*ramp(.6,1.,vShare)+gone*.4)discard;
  diffuseColor.rgb=mod(vKind,2.)<.5?wet:vec3(.8,.74,.6);
  roughnessFactor=.95;
  normal=n;
}else if(vKind>.5){
  float lock=texture2D(noise,vec2(vSkin.x*.62+vSkin.y*.16,vSkin.y*.1)).b*.75+texture2D(noise,vec2(vSkin.x*1.3+vSkin.y*.3,.3)).r*.35;
  if(lock<vSkin.y*.72-.02)discard;
  diffuseColor.rgb=mix(wet,vec3(.07,.26,.18),vSkin.y*lock);
  roughnessFactor=.9;
  normal=n;
}else{
  vec3 s=scale(vec2(vSkin.y*18.,vSkin.x*7.));
  float down=-cos(vSkin.y*6.28318);
  float belly=ramp(.35,.62,down);
  float own=rnd(s.y,s.z);
  float lip=ramp(.55,.9,s.x)*(1.-ramp(.9,1.,s.x));
  vec3 stone=mix(vec3(.025,.17,.1),vec3(.2,.46,.3),own*own)*(.3+1.1*s.x);
  stone=mix(stone+vec3(.42,.5,.34)*lip*.42,wet,ramp(.9,1.,s.x)*.9);
  stone=mix(stone,wet,ramp(-.55,-.95,down)*.85);
  // Whole stretches are only ink, where the brush ran wet.
  float bare=ramp(.52,.66,texture2D(noise,vec2(vSkin.y,vSkin.x*.11+.4)).r+.12*own);
  vec3 skin=mix(stone,wet*(.7+1.2*hair),bare*.92);
  float rib=.5+.5*cos(vSkin.x*24.);
  skin=mix(skin,vec3(.56,.49,.36)*(.4+.7*rib),belly);
  skin=mix(skin,wet,ramp(.13,.02,hold));
  diffuseColor.rgb=skin;
  roughnessFactor=mix(.3,.85,max(bare,belly));
  vec2 tip=vec2(dFdx(s.x),dFdy(s.x))*(1.-belly)*(1.-bare);
  normal=normalize(n+vec3(tip*.9,0.));
  float rim=raise(1.-clamp(dot(n,eye),0.,1.),3.);
  totalEmissiveRadiance+=vec3(.2,.5,.36)*rim*.3*(1.-bare);
  // Thunder runs under the scales from tail to head.
  float pulse=exp(-raise((fract(vSkin.x*.16+now*2.6)-.5)*5.,2.));
  totalEmissiveRadiance+=vec3(1.3,1.05,.5)*charge*pulse*ramp(.84,1.,s.x)*(1.-belly);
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
  const head = dragonHead(stage, own.gone);
  const object = new T.Group();
  object.add(torso, head);
  let after = -1;
  let since = 0;
  let whiskers: ReturnType<typeof trail>[] = [];

  const path = (s: number, out: T.Vector3) => {
    const length = own.reach_.value;
    const way = own.heading.value;
    const k = smoothstep(s, 0, 2.5) * (1 - smoothstep(s, length - 2.5, length));
    const leap = Math.max(s - length, 0);
    const r = Math.max(leap - LEAPS, 0);
    const reach = COIL * (1 - Math.exp(-r / COIL));
    const turn = (r * r) / (r + COIL) / COIL;
    const on = Math.min(s, length) + Math.min(leap, LEAPS) * 0.9 + Math.cos(turn) * reach;
    const off = Math.sin(s * 1.25) * 0.58 * k + Math.sin(turn) * reach;

    const y =
      HIGH +
      0.34 * Math.cos(s * 1.25 + 0.5) * k +
      RISES * smoothstep(leap, 0, CLIMB) +
      Math.cos(turn) * reach * 0.55;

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
    const size = 1.2 * smoothstep(s, 0, 2);
    head.matrix.scale(last.setScalar(Math.max(size, 0.001)));

    for (const [i, whisker] of whiskers.entries()) {
      last
        .copy(spot)
        .addScaledVector(along, 1.2)
        .addScaledVector(side, i === 0 ? 0.42 : -0.42)
        .addScaledVector(rise, 0.12);
      whisker.push(last);
    }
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
      color: Math.random() < 0.6 ? "#18282b" : undefined,
      count: 1,
      density: 0.34,
      life: [0.7, 1.4],
      size: [0.25, 0.5],
      speed: [0.5, 2],
      way: along,
    });

    if (own.gone.value > 0.05) {
      shards(stage, {
        at: spot,
        color: jade,
        count: 3,
        gravity: 7,
        life: [0.7, 1.5],
        long: [1.1, 1.6],
        radius: 0.4,
        size: [0.03, 0.07],
        speed: [0.8, 3],
        spread: 3,
      });
    }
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

      whiskers = [0, 1].map(() =>
        trail(stage, { color: "#d8c48c", life: 0.34, solid: 0.9, width: 0.035 }),
      );
    },
    update: (dt: number) => {
      if (after >= 0) {
        after += dt;
        own.front.value = own.reach_.value + AHEAD + 12 * (1 - Math.exp(-after * 6));
        own.gone.value = smoothstep(after, 0.5, LASTS);
        own.charge.value = Math.max(0, own.charge.value - dt * 1.4);
      }

      lead();
      since += dt;

      if (since > (stage.low ? 0.035 : 0.014)) {
        since = 0;
        shed();
        shed();
      }

      if (after > 0.9 && whiskers.length > 0) {
        for (const whisker of whiskers) {
          whisker.end();
        }

        whiskers = [];
      }

      return after < LASTS;
    },
  };
};

/** A dragon of ink, wind and jade scales that swims down a lane and coils up from its end. */
export const dragon = (stage: Stage, from: T.Vector3, way: T.Vector3, length: number) => {
  const one = stage.take("ren-dragon", make);
  one.start(from, way, length);

  return one;
};
