import * as T from "three";
import { glow } from "../fx/glow.ts";
import type { Body, Stage } from "../fx/types.ts";
import { lilac, violet } from "./nyx-ink.ts";

const LONG = 3.2;
const AHEAD = 0.5;
const RIBBON = 0;
const SPEAR = 1;
const MOON = 2;

const strips = [
  { columns: 28, kind: RIBBON },
  { columns: 1, kind: MOON },
  { columns: 1, kind: SPEAR },
];

const lanceForm = () => {
  const points: number[] = [];
  const index: number[] = [];

  for (const { columns, kind } of strips) {
    const first = points.length / 3;

    for (let i = 0; i <= columns; i += 1) {
      points.push(i / columns, -1, kind, i / columns, 1, kind);
    }

    for (let i = 0; i < columns; i += 1) {
      const a = first + i * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(points, 3))
    .setIndex(index);
};

const VERTEX = `
uniform vec3 tip,way;
uniform float flown,seed;
varying vec3 vAt;
void main(){
  float kind=position.z,s=position.x,y=position.y;
  vec3 to=cameraPosition-tip;
  float grown=1.+max(length(to)-6.,0.)*.06;
  float long_=min(${LONG.toFixed(2)},.7+flown);
  vec3 at;
  if(kind<.5){
    // Ink that hangs where it was laid: it sways by its place on the way, not by its age.
    float behind=long_*.45+s*min(flown,6.5),laid=flown-behind;
    at=tip-way*behind;
    vec3 across=normalize(cross(way,cameraPosition-at)+vec3(0.,1e-4,0.));
    at+=across*(y*.24*grown+sin(laid*1.9+seed)*.2*s)+vec3(0.,cos(laid*1.4+seed*2.)*.12*s,0.);
    vAt=vec3(s,y,0.);
  }else if(kind<1.5){
    at=tip+way*((s-1.)*long_+${AHEAD.toFixed(2)});
    vec3 across=normalize(cross(way,cameraPosition-at)+vec3(0.,1e-4,0.));
    at+=across*y*.2*grown;
    vAt=vec3(s,y*.2,1.);
  }else{
    at=tip+way*(${AHEAD.toFixed(2)}-long_*.4);
    vec3 eye=normalize(cameraPosition-at),across=normalize(cross(vec3(0.,1.,0.),eye));
    at+=(across*(s*2.-1.)+cross(eye,across)*y)*.25*grown;
    vAt=vec3(s*2.-1.,y,2.);
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}`;

const ECLIPSE = `
vec4 eclipse(vec2 at,vec3 pale,vec3 murk,float open){
  float r=length(at),soft=fwidth(r)+.004,turn=atan(at.y,at.x);
  float lean=.5+.5*cos(turn-.8);
  float rim=.035+.17*lean*lean;
  float outer=.7+rim;
  float ring=ramp(.7-soft,.7+soft,r)*(1.-ramp(outer-soft,outer+soft,r));
  float ray=texture2D(noise,vec2(turn*.6366,.3)).g;
  float crown=ramp(.72+.28*ray,outer-.05,r)*ramp(.7,.75,r);
  float dark=(1.-ramp(.7,.7+soft*2.,r))*ramp(open-.03,open+.03,r);
  float light=max(ring,crown*.8);
  float hair=exp(-raise((r-.725)/(.02+soft),2.));
  return vec4(murk*light*2.1+pale*hair*.9+vec3(.003,.002,.005)*dark,max(dark,light));
}
`;

const FRAGMENT = `
uniform sampler2D noise;
uniform vec3 pale,murk;
uniform float gone,flown,seed;
varying vec3 vAt;
${ECLIPSE}
void main(){
  vec3 black=vec3(.003,.002,.006);
  if(vAt.z<.5){
    float s=vAt.x,laid=flown-s*min(flown,6.5);
    vec4 n=texture2D(noise,vec2(laid*.16+seed,vAt.y*.17+seed));
    float half_=(.3+.6*raise(1.-s,.8))*(1.-ramp(.75,1.,s))*ramp(0.,.06,s);
    float in_=half_-abs(vAt.y)-(n.g-.35)*.75*s-gone*1.1+(n.r-.5)*.2;
    float soft=fwidth(in_)+.01,cover=ramp(0.,soft*2.,in_);
    float edge=cover*(1.-ramp(.02,.16+soft*2.,in_))*(1.-ramp(.35,.9,s));
    float alpha=cover*.95;
    gl_FragColor=vec4((black+murk*(edge*1.5+.5*raise(n.b,2.)*(1.-s)))*alpha,alpha);
  }else if(vAt.z<1.5){
    float s=vAt.x,b=clamp((s-.64)/.36,0.,1.);
    float half_=max(.045+.02*s,.165*ramp(0.,.16,b)*raise(1.-b,.8))*(1.-step(.998,s))*ramp(0.,.25,s);
    half_=mix(half_,.165*raise(1.-b,.8),step(.16,b));
    float in_=half_-abs(vAt.y)-gone*.2,soft=fwidth(vAt.y)*.8+.001;
    float cover=ramp(0.,soft*2.,in_),rim=mix(.014,.036,ramp(.6,.75,s));
    float edge=1.-ramp(rim,rim+soft*2.,in_);
    gl_FragColor=vec4((mix(black,murk*2.2,edge)+pale*(1.-ramp(rim*.2,rim*.5+soft,in_))*.6)*cover,cover);
  }else{
    gl_FragColor=eclipse(vAt.xy*(1.+gone*2.),pale,murk,-1.)*(1.-gone);
  }
  if(gl_FragColor.a<.004)discard;
}`;

const make = (stage: Stage) => {
  const own = {
    flown: { value: 0 },
    gone: { value: 0 },
    murk: { value: new T.Color(violet) },
    pale: { value: new T.Color(lilac) },
    seed: { value: 0 },
    tip: { value: new T.Vector3() },
    way: { value: new T.Vector3(0, 0, 1) },
  };

  const object = new T.Mesh(
    lanceForm(),
    glow({
      fragmentShader: FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 7;
  let ending = false;
  let begun = false;

  return {
    object,
    start: () => {
      ending = false;
      begun = false;
      own.gone.value = 0;
      own.flown.value = 0;
      own.seed.value = Math.random();
      own.tip.value.set(0, -40, 0);
    },
    move: (at: T.Vector3, way: T.Vector3) => {
      if (begun) {
        own.flown.value += at.distanceTo(own.tip.value);
      }

      begun = true;
      own.tip.value.copy(at);
      own.way.value.copy(way);
    },
    end: () => {
      ending = true;
    },
    update: (dt: number) => {
      if (ending) {
        own.gone.value += dt / 0.3;
      }

      return own.gone.value < 1;
    },
  };
};

/** A black lance with a violet edge, an eclipse at its neck and a ribbon of ink: `move` it, then `end` it. */
export const lanceBody = (stage: Stage) => {
  const one = stage.take("nyx lance", make);
  one.start();

  return one;
};

const MARK_VERTEX = `
varying vec2 vAt;
void main(){
  vAt=position.xy*2.;
  vec3 at=modelMatrix[3].xyz;
  vec3 eye=normalize(cameraPosition-at),across=normalize(cross(vec3(0.,1.,0.),eye));
  at+=(across*vAt.x+cross(eye,across)*vAt.y)*length(modelMatrix[0].xyz)+eye*.55;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}`;

const MARK_FRAGMENT = `
uniform sampler2D noise;
uniform vec3 pale,murk;
uniform float age;
varying vec2 vAt;
${ECLIPSE}
void main(){
  // The dark opens from the middle, so the wounded shows again first.
  gl_FragColor=eclipse(vAt,pale,murk,mix(-.1,.8,ramp(.5,1.,age)))*(1.-ramp(.8,1.,age));
  if(gl_FragColor.a<.004)discard;
}`;

const MARKED = 0.27;

const makeMark = (stage: Stage) => {
  const own = {
    age: { value: 0 },
    murk: { value: new T.Color(violet) },
    pale: { value: new T.Color(lilac) },
  };

  const object = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    glow({
      fragmentShader: MARK_FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: MARK_VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 9;
  let victim: Body | undefined;
  const size = 0.66;

  return {
    object,
    start: (body: Body | undefined) => {
      victim = body;
      own.age.value = 0;
      object.position.set(0, -40, 0);
    },
    update: (dt: number) => {
      if (!victim || own.age.value >= 1) {
        victim = undefined;

        return false;
      }

      victim.chest(object.position);
      const far = object.position.distanceTo(stage.camera.position);
      const opens = 1 - (1 - Math.min(1, own.age.value * 5 + 0.35)) ** 2;
      object.scale.setScalar(size * opens * (1 + Math.max(0, far - 6) * 0.04));
      own.age.value += dt / MARKED;

      return true;
    },
  };
};

/** A black sun that stands over the wounded for a quarter of a second. */
export const eclipseMark = (stage: Stage, victim?: Body) => {
  stage.take("nyx eclipse", makeMark).start(victim);
};
