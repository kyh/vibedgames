import * as T from "three";
import { glow } from "../fx/glow.ts";
import { card, strip } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const DISC = `
uniform float size;
varying vec2 vAt;
void main(){
  vec4 view=modelViewMatrix*vec4(0.,0.,0.,1.);
  view.xy+=position.xy*max(size,-view.z*.036*min(size*2.,1.));
  vAt=position.xy;
  gl_Position=projectionMatrix*view;
}`;

const DISC_PAINT = `
uniform sampler2D noise;
uniform float age,power,seed,veil;
uniform vec3 color;
varying vec2 vAt;
void main(){
  float r=length(vAt),a=atan(vAt.y,vAt.x);
  if(r>1.)discard;
  // A sun as it is cut in gold: a disc, a dark groove, and a turning crown of bent rays.
  float turn=(a+age*7.+r*1.5)*1.43239+seed;
  float k=floor(turn),x=abs(fract(turn)-.5)*2.;
  float great=step(.5,fract(k*.5+.01)),tip=mix(.68,1.,great);
  float u=clamp((r-.34)/(tip-.34),0.,1.);
  float wide=mix(.8,.62,great)*raise(1.-u,.8)*step(.34,r)*step(r,tip);
  float ray=ramp(wide,wide-.16-.1*u,x)*step(.01,wide);
  float boil=texture2D(noise,vAt*.34+vec2(age*.5,-age*.37)+seed).g;
  float disc=ramp(.33,.29,r);
  float groove=ramp(.31,.35,r)*ramp(.43,.37,r);
  vec3 face=mix(color*vec3(1.,.72,.34),vec3(1.,.95,.78)*1.35,ramp(.3,.02,r+(boil-.5)*.24));
  vec3 crown=mix(color*1.15,vec3(.86,.36,.05),u*.85);
  float ray_=ray*(1.-groove*.8);
  // A burnt haze behind the rays, so they stand off a bright floor.
  float haze=raise(1.-r,1.6)*.5;
  float cover=clamp(disc+ray_*.95*(1.-disc)+haze*(1.-disc)*(1.-ray_)*.75+groove*.3,0.,1.);
  vec3 c=face*disc+crown*ray_*(1.-disc)+vec3(.34,.13,.02)*haze*(1.-disc)*(1.-ray_);
  cover*=power*veil;
  if(cover<.006)discard;
  gl_FragColor=vec4(c*power*veil,cover*.95);
}`;

const makeDisc = (stage: Stage) => {
  const own = {
    age: { value: 0 },
    color: { value: new T.Color() },
    power: { value: 0 },
    seed: { value: 0 },
    size: { value: 0.5 },
    veil: { value: 1 },
  };

  const object = new T.Mesh(
    card(),
    glow({
      fragmentShader: DISC_PAINT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: DISC,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 6;
  const light = { color: own.color.value, distance: 6, intensity: 0, position: object.position };
  let wanted = 0.5;
  let bright = 5;
  let ending = false;
  let burst = 1.5;

  return {
    object,
    start: ({ color, light: candela = 5, size, veil = 1 }: DiscOptions) => {
      own.color.value.set(color);
      own.age.value = 0;
      own.power.value = 0;
      own.seed.value = Math.random();
      own.veil.value = veil;
      wanted = size;
      bright = candela;
      ending = false;
    },
    move: (at: T.Vector3) => {
      object.position.copy(at);
    },
    end: () => {
      ending = true;
      burst = 1.5;
    },
    burst: () => {
      own.power.value = 1;
      ending = true;
      burst = 3;
    },
    update: (dt: number) => {
      const { age, power, size } = own;
      age.value += dt * (stage.reduced ? 0.3 : 1);
      power.value = T.MathUtils.damp(power.value, ending ? 0 : 1, ending ? 17 - 3 * burst : 26, dt);
      size.value =
        wanted * (ending ? burst - (burst - 1) * power.value : 0.35 + 0.65 * power.value);
      light.intensity = bright * power.value;
      stage.shine(light);

      return !ending || power.value > 0.03;
    },
  };
};

export interface DiscOptions {
  color: T.ColorRepresentation;
  /** Metres from the middle to the tips of its rays. */
  size: number;
  light?: number;
  /** How solid, 0 to 1. Default 1. */
  veil?: number;
}

/** A turning sun disc with a crown of bent rays, always face on. Returns `move`, `end` and `burst`. */
export const disc = (stage: Stage, options: DiscOptions) => {
  const one = stage.take("sola-disc", makeDisc);
  one.start(options);

  return one;
};

const LANCE = `
uniform vec3 from,to;
uniform float wide;
varying vec2 vAt;
varying float vLong,vWide,vNear;
void main(){
  float u=position.x*position.x;
  vec3 way=to-from;
  vLong=length(way);
  vec4 view=viewMatrix*vec4(from+way*u,1.);
  vec3 side=normalize(cross((viewMatrix*vec4(way,0.)).xyz,view.xyz)+vec3(1e-6));
  // It leaves the hand as wide as the lane and is drawn together on its way.
  vWide=wide*(.6+.4*exp(-u*vLong*.28))*ramp(-.02,.05,u);
  view.xyz+=side*position.y*vWide*1.25;
  vAt=vec2(u,position.y*1.25);
  vNear=ramp(.6,2.4,-view.z);
  gl_Position=projectionMatrix*view;
}`;

const LANCE_PAINT = `
uniform sampler2D noise;
uniform float now,age,life,seed;
uniform vec3 color;
varying vec2 vAt;
varying float vLong,vWide,vNear;
void main(){
  float along=vAt.x*vLong,old=age/life;
  float front=ramp(age*260.+.5,age*260.-1.,along);
  // Hot air pulls at its edges.
  float shake=texture2D(noise,vec2(along*.11-now*2.3,seed)).r-.5;
  float fine=texture2D(noise,vec2(along*.37-now*3.9,seed+.4+vAt.y*.05)).g-.5;
  float y=vAt.y+shake*.24+fine*.12,x=abs(y);
  vec4 t=texture2D(noise,vec2(along*.045-now*1.9,y*.16+seed));
  vec4 s=texture2D(noise,vec2(along*.1-now*3.1,y*.37-seed));
  float shut=1.-ramp(.5,1.,old)*.85;
  float core=exp(-raise(x/(.2*shut),2.2));
  float body=1.-ramp(.55*shut,.86*shut,x);
  float strand=ramp(.5,.78,t.b*.6+s.b*.5)*body;
  float rim=exp(-raise((x-.8*shut)/.07,2.))*(.35+1.2*s.g);
  float wisp=exp(-raise((x-1.03+.1*fine)/.05,2.))*ramp(.45,.75,s.r)*.35;
  // It tears open from the hand outwards, so what it struck shows again at once.
  float torn=ramp(old*1.5-.5,old*1.5-.2,t.g*.7+s.r*.3+vAt.x*.12);
  float fade=front*torn*(1.-ramp(.55,1.,old))*vNear*(1.-ramp(.97,1.,vAt.x));
  vec3 hot=vec3(1.,.95,.78);
  vec3 c=hot*core*1.15+color*(body*.34+strand*.8)+color*vec3(1.,.7,.3)*rim*.75+vec3(1.,.9,.72)*wisp;
  float cover=clamp(core*.85+body*.34+strand*.4+rim*.5+wisp*.3,0.,.9);
  if((cover+c.r)*fade<.005)discard;
  gl_FragColor=vec4(c*fade,cover*fade);
}`;

const makeLance = (stage: Stage) => {
  const own = {
    age: { value: 0 },
    color: { value: new T.Color() },
    from: { value: new T.Vector3() },
    life: { value: 0.3 },
    seed: { value: 0 },
    to: { value: new T.Vector3() },
    wide: { value: 1 },
  };

  const object = new T.Mesh(
    strip(40, 2),
    glow({
      fragmentShader: LANCE_PAINT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: LANCE,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 6;

  return {
    object,
    start: (one: LanceOptions) => {
      own.age.value = 0;
      own.color.value.set(one.color);
      own.from.value.copy(one.from);
      own.to.value.copy(one.to);
      own.life.value = one.life;
      own.wide.value = one.wide;
      own.seed.value = Math.random();
    },
    update: (dt: number) => {
      own.age.value += dt;

      return own.age.value < own.life.value;
    },
  };
};

export interface LanceOptions {
  color: T.ColorRepresentation;
  from: T.Vector3;
  to: T.Vector3;
  /** Half its width at the hand in metres. */
  wide: number;
  life: number;
}

/** A ray as wide as its lane at the hand, with a white heart and edges that shimmer with heat. */
export const lance = (stage: Stage, options: LanceOptions) => {
  stage.take("sola-lance", makeLance).start(options);
};

/** Compiles both, far under the floor. */
export const warmRay = (stage: Stage) => {
  const at = new T.Vector3(0, -40, 0);
  const one = disc(stage, { color: "#ffffff", light: 0, size: 0.01 });
  one.move(at);
  one.end();
  lance(stage, { color: "#ffffff", from: at, life: 0.01, to: at, wide: 0.01 });
};
