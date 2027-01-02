import * as T from "three";
import { glow } from "../fx/glow.ts";
import { solid } from "../fx/solid.ts";
import { strip } from "../fx/swarm.ts";
import type { Body, Stage } from "../fx/types.ts";
import { PLUME, VANE } from "./nyx-feathers.ts";
import { clamp01, lilac, smooth, violet } from "./nyx-ink.ts";

const CLOTH_VERTEX = `
uniform sampler2D noise;
uniform float now,seed,wide,melt,front,worn;
uniform vec3 drift,crown;
varying vec3 vAt,vEye;
varying float vDown,vGap;
void main(){
  float down=1.-position.y,turn=position.x*6.28318;
  vec2 round_=vec2(cos(turn),sin(turn));
  float lump=texture2D(noise,round_*.23+vec2(seed,down*.35-now*.42)).g-.5;
  // A hood, shoulders, and a hem that spreads over the floor.
  float r=.02+.19*ramp(0.,.1,down)+.15*ramp(.15,.28,down)+wide*.2*raise(down,2.);
  r+=(sin(turn*5.+seed*9.+lump*5.)*.06+sin(turn*11.-seed*5.)*.025)*down*(1.+wide);
  float curl=texture2D(noise,round_*.6+vec2(now*.3+seed,down*.8-now*.7)).r-.5;
  // Worn, it hangs from the shoulders, falls in at the waist and is open in front.
  float ahead=cos(turn-front);
  float hung=.17*ramp(0.,.06,down)-.05*ramp(.09,.15,down)+.2*ramp(.15,.22,down)-.12*ramp(.28,.5,down)+.24*wide*raise(ramp(.5,1.,down),1.5)*(.75-.35*ahead);
  r=mix(r,hung+sin(turn*7.+seed*9.+lump*6.)*.06*down,worn);
  float loose=1.-.55*worn;
  vGap=worn*ramp(.1,.75,ahead)*ramp(.2,.42,down);
  r+=(lump*(.1+.55*down)+curl*.34*ramp(0.,.3,down))*wide*loose;
  float tall=mix(crown.y+.24,.05,melt);
  float y=(1.-down)*tall+mix(.12,.0,melt);
  // What melts runs down and out.
  r*=1.+melt*(1.1+1.6*down+lump);
  float lag=down*down;
  vec3 at=vec3(round_.x*r,y+lump*.22*(1.-melt),round_.y*r)+drift*(.25*down+lag)+vec3(crown.x,0.,crown.z)*(1.-melt)*(1.-lag);
  at.y=max(at.y,.03);
  vAt=vec3(position.x,down,lump);
  vDown=down;
  vec4 view=modelViewMatrix*vec4(at,1.);
  vEye=view.xyz;
  gl_Position=projectionMatrix*view;
}`;

const CLOTH_FRAGMENT = `
uniform sampler2D noise;
uniform vec3 pale,murk,sunlight,sun;
uniform float now,seed,power,gone,thin,worn;
varying vec3 vAt,vEye;
varying float vDown,vGap;
void main(){
  float a=vAt.x;
  float smoke=wrapped(noise,vec2(a*2.+seed,vDown*.55-now*.55)).g;
  float wisp=wrapped(noise,vec2(a*3.-seed,vDown*.35-now*.9)).b;
  // Long rags from the shoulder down.
  float rag=wrapped(noise,vec2(a*4.+seed*3.,vDown*.12-now*.12)).g;
  float mass=smoke*.4+wisp*.35+rag*.4;
  // Torn open from the hem upwards, and everywhere as it goes.
  float left_=mass+.1-thin-ramp(.22,1.,vDown)*.5-gone*1.1-vGap*.9;
  left_-=worn*(.6-rag)*2.4*ramp(.34,.8,vDown);
  float body=ramp(0.,.16,left_);
  if(body<.01)discard;
  vec3 facing=normalize(cross(dFdx(vEye),dFdy(vEye)));
  float face=abs(dot(facing,normalize(vEye)));
  float lit=max(dot(facing,normalize((viewMatrix*vec4(sun,0.)).xyz)),0.);
  float alpha=body*mix(.22,.86,ramp(.0,.6,face)*ramp(.0,.5,left_-.1+.2*(1.-vDown)))*power;
  vec3 light=vec3(.007,.005,.013)*(.6+smoke)+sunlight*lit*.012*smoke;
  float edge=ramp(.1,.02,left_)*ramp(0.,.03,left_);
  light+=mix(murk*1.5,pale,.45*smoke*smoke)*edge*2.3*(1.-.6*gone);
  gl_FragColor=vec4(light*alpha,alpha);
}`;

const ORBIT = `
uniform float now,power;
uniform vec3 drift;
attribute vec4 a0; // seed, distance, height, long
varying vec3 vVane;
${PLUME}
void spun(inout vec2 p,float by){p=mat2(cos(by),sin(by),-sin(by),cos(by))*p;}
vec3 place(){
  float seed=a0.x,quick=2.6+2.4*rnd(seed,1.),t=now*quick+seed*40.;
  vec3 at=plume(a0.w*power,seed);
  spun(at.yz,.9*sin(now*5.+seed*50.)+.9);
  spun(at.xy,.35*sin(now*3.7+seed*30.));
  float out_=a0.y*(1.+.25*sin(now*2.+seed*9.))*(.35+.65*power);
  float high=a0.z+.16*sin(now*2.9+seed*17.);
  // It points along its own circle.
  vec2 flat_=at.xz;spun(flat_,t+1.5708);at.xz=flat_;
  vVane=vec3(position.xy,seed);
  return at+vec3(cos(t)*out_,high,sin(t)*out_)+drift*(1.1-high*.4);
}
`;

const FEATHERS = 22;

const makeCloak = (stage: Stage) => {
  const own = {
    crown: { value: new T.Vector3(0, 1.74, 0) },
    drift: { value: new T.Vector3() },
    front: { value: 0 },
    gone: { value: 0 },
    melt: { value: 0 },
    murk: { value: new T.Color(violet) },
    pale: { value: new T.Color(lilac) },
    power: { value: 1 },
    thin: { value: 0.1 },
    seed: { value: 0 },
    wide: { value: 1 },
    worn: { value: 0 },
  };

  const uniforms = { ...stage.uniforms, ...own };
  const object = new T.Group();
  const shell = new T.PlaneGeometry(1, 1, 40, 30);
  shell.translate(0.5, 0.5, 0);

  const cloth = new T.Mesh(
    shell,
    glow({ fragmentShader: CLOTH_FRAGMENT, uniforms, vertexShader: CLOTH_VERTEX }),
  );

  cloth.renderOrder = 4;
  const form = strip(6, 2);
  const ring = new T.InstancedBufferGeometry();
  ring.setIndex(form.index);
  ring.setAttribute("position", form.getAttribute("position"));
  ring.instanceCount = stage.low ? 10 : FEATHERS;

  const seeds = Array.from({ length: FEATHERS }, (_, i) => {
    const share = ((i * 7) % FEATHERS) / FEATHERS;

    return [
      Math.random(),
      0.7 + 0.85 * Math.random(),
      0.25 + 1.6 * share,
      0.32 + 0.3 * Math.random(),
    ];
  });

  ring.setAttribute("a0", new T.InstancedBufferAttribute(new Float32Array(seeds.flat()), 4));

  const plumes = new T.Mesh(
    ring,
    solid({
      head: "uniform sampler2D noise;\nvarying vec3 vVane;",
      paint: VANE,
      uniforms,
      vertex: ORBIT,
    }).material,
  );

  for (const mesh of [cloth, plumes]) {
    mesh.frustumCulled = false;
    object.add(mesh);
  }

  return { cloth, object, own, plumes };
};

const foot = new T.Vector3();
const head = new T.Vector3();

const makeShroud = (stage: Stage) => {
  const { object, own } = makeCloak(stage);
  const last = new T.Vector3();
  const facing = new T.Vector3();
  const wind = new T.Vector3();
  let body: Body | undefined;
  let age = 0;
  let whole = 0;

  return {
    object,
    start: (wearer: Body, seconds: number) => {
      body = wearer;
      body.foot(last);
      age = 0;
      whole = seconds;
      own.seed.value = Math.random();
      own.drift.value.setScalar(0);
      own.melt.value = 0;
      own.worn.value = 1;
    },
    update: (dt: number) => {
      age += dt;

      if (!body || age > whole + 0.45) {
        body = undefined;

        return false;
      }

      body.foot(foot);
      object.position.copy(foot);
      own.crown.value.lerp(body.head(head).sub(foot), age > dt ? 1 - Math.exp(-dt * 20) : 1);
      last.sub(foot);

      if (dt > 0) {
        const fast = Math.min(7, last.length() / dt);
        last.setLength(fast * 0.13 + 1e-5);
        body.forward(facing);
        own.front.value = Math.atan2(facing.z, facing.x);
        const idle = 1 - Math.min(1, fast / 3);
        wind.set(-facing.z, 0, facing.x).addScaledVector(facing, -0.25);
        last.addScaledVector(wind, idle * (0.36 + 0.14 * Math.sin(age * 5)));
        own.drift.value.lerp(last, 1 - Math.exp(-dt * 9));
      }

      last.copy(foot);
      const opens = smooth(0, 0.18, age);
      const ends = smooth(whole - 0.1, whole + 0.45, age);
      own.wide.value = 0.7 + 0.45 * opens + 0.9 * ends;
      own.gone.value = ends;
      own.power.value = opens * (1 - smooth(0.7, 1, ends));

      return true;
    },
  };
};

/** A cloak of smoke with feathers circling in it, worn by the fighter for `seconds`. */
export const shroudCloak = (stage: Stage, body: Body, seconds: number) => {
  stage.take("nyx shroud", makeShroud).start(body, seconds);
};

const makeGhost = (stage: Stage) => {
  const { object, own, plumes } = makeCloak(stage);
  plumes.visible = false;
  let age = Infinity;
  let life = 0.4;
  let rises = false;

  return {
    object,
    start: (at: T.Vector3, way: T.Vector3, seconds: number, up: boolean) => {
      object.position.copy(at);
      own.seed.value = Math.random();
      own.drift.value.copy(way).multiplyScalar(0.3);
      own.thin.value = -0.12;
      own.wide.value = 0.8;
      age = 0;
      life = seconds;
      rises = up;
    },
    update: (dt: number) => {
      plumes.visible = false;

      if (age > life) {
        return false;
      }

      const t = clamp01(age / life);
      const sunk = rises ? 1 - smooth(0, 0.55, t) : smooth(0.05, 1, t) ** 1.2;
      own.melt.value = sunk;
      own.gone.value = rises ? smooth(0.4, 1, t) : 0.25 * t;
      own.power.value = rises ? 1 - smooth(0.75, 1, t) : 1 - smooth(0.82, 1, t);
      age += dt;

      return true;
    },
  };
};

/** The shape a fighter leaves in the air, which melts into the floor, or wells up out of it. */
export const ghost = (
  stage: Stage,
  at: T.Vector3,
  way: T.Vector3,
  seconds: number,
  rises = false,
) => {
  stage.take("nyx ghost", makeGhost).start(at, way, seconds, rises);
};

export const warmCloaks = (stage: Stage) => {
  stage.take("nyx shroud", makeShroud);
  stage.take("nyx ghost", makeGhost);
};
