import * as T from "three";
import { glow } from "../fx/glow.ts";
import { skinOf } from "../fx/skin.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Body, Stage } from "../fx/types.ts";

const MOTE = `
uniform float now;
attribute vec4 a0,a1,a2; // place birth | drift life | color size
varying vec2 vAt;
varying vec4 vTint;
varying float vLife,vSeed;
void main(){
  float t=now-a0.w,span=abs(a1.w),life=t/span;
  // A negative life runs the other way: it comes in and settles.
  float gone=a1.w>0.?1.-raise(1.-clamp(life,0.,1.),2.2):raise(1.-clamp(life,0.,1.),1.7);
  float seed=fract(a0.x*7.3+a0.y*13.1+a0.z*3.7);
  vec3 at=a0.xyz+a1.xyz*gone;
  at+=vec3(sin(seed*40.+t*5.),cos(seed*70.+t*4.),sin(seed*90.+t*6.))*.09*gone;
  vec4 view=viewMatrix*vec4(at,1.);
  vec2 run=(viewMatrix*vec4(a1.xyz,0.)).xy;
  float fast=length(run)*(a1.w>0.?raise(1.-clamp(life,0.,1.),1.2):clamp(1.-life,0.,1.));
  vec2 way=length(run)>1e-3?normalize(run):vec2(0.,1.);
  float size=max(a2.w*(1.-.55*life),-view.z*.0022);
  view.xy+=way*position.x*(size+min(fast*.16,.34))+vec2(-way.y,way.x)*position.y*size*.8;
  vAt=position.xy;
  vTint=vec4(a2.rgb,ramp(.5,1.4,-view.z));
  vLife=life;
  vSeed=seed;
  gl_Position=life<0.||life>=1.?vec4(2.,2.,2.,1.):projectionMatrix*view;
}`;

const MOTE_PAINT = `
uniform sampler2D noise;
varying vec2 vAt;
varying vec4 vTint;
varying float vLife,vSeed;
void main(){
  float r=length(vAt);
  if(r>1.)discard;
  float torn=texture2D(noise,vAt*.13+vSeed*7.).b;
  float body=ramp(1.,.35,r+(torn-.5)*.7);
  float heart=ramp(.6,0.,r)*ramp(.55,0.,vLife);
  float fade=(1.-ramp(.55,1.,vLife))*vTint.a;
  vec3 c=mix(vTint.rgb*vec3(.95,.62,.28),vTint.rgb*1.15,ramp(.7,.1,vLife))+vec3(1.,.92,.7)*heart*.4;
  float a=body*fade;
  if(a<.01)discard;
  gl_FragColor=vec4(c*a,a*.8);
}`;

const motes = (stage: Stage) =>
  shareSwarm(stage, "sola-motes", ({ low, uniforms }) => ({
    capacity: low ? 180 : 460,
    form: card(),
    material: glow({
      fragmentShader: MOTE_PAINT,
      uniforms: { ...uniforms },
      vertexShader: MOTE,
    }),
    order: 5,
    slots: ["a0", "a1", "a2"],
  }));

const tone = new T.Color();

const mote = (
  stage: Stage,
  one: {
    at: T.Vector3;
    color: T.ColorRepresentation;
    drift: T.Vector3;
    into?: boolean;
    life: number;
    size: number;
  },
) => {
  const swarm = motes(stage);
  const place = swarm.claim(stage.now + one.life);
  tone.set(one.color);
  swarm.put(place, 0, one.at.x, one.at.y, one.at.z, stage.now);
  swarm.put(
    place,
    1,
    one.drift.x,
    one.drift.y,
    one.drift.z,
    one.into === true ? -one.life : one.life,
  );
  swarm.put(place, 2, tone.r, tone.g, tone.b, one.size);
};

const between = (a: number, b: number) => a + (b - a) * Math.random();

const dashes = 0.13;
const dashSpeed = 27;
const at = new T.Vector3();
const drift = new T.Vector3();

const makeStep = (stage: Stage) => {
  const way = new T.Vector3();
  const glowing = { color: new T.Color(), distance: 7, intensity: 0, position: new T.Vector3() };
  let body: Body | undefined;
  let age = 0;
  let owed = 0;

  const show = (hidden: boolean) => {
    if (body) {
      skinOf(body.model, stage).uniforms.fate.value.w = Number(hidden);
    }
  };

  const shed = (one: Body) => {
    skinOf(one.model, stage).point(at);

    if (age < dashes * 0.8) {
      drift.copy(way).multiplyScalar(between(-0.9, 0.5));
      drift.y += between(0, 0.25);
      const color = Math.random() < 0.5 ? "#ffe3a6" : "#ffc24a";
      mote(stage, { at, color, drift, life: between(0.16, 0.42), size: between(0.022, 0.06) });

      return;
    }

    at.addScaledVector(way, Math.max(0, dashes - age) * dashSpeed + 0.1);
    drift.set(between(-0.6, 0.6), between(-0.3, 0.8), between(-0.6, 0.6)).addScaledVector(way, -1);
    mote(stage, {
      at,
      color: "#ffe3a6",
      drift,
      into: true,
      life: between(0.08, 0.17),
      size: between(0.03, 0.07),
    });
  };

  return {
    object: new T.Object3D(),
    start: (wearer: Body, along: T.Vector3, color: T.ColorRepresentation) => {
      show(false);
      body = wearer;
      way.copy(along);
      glowing.color.set(color);
      age = 0;
      owed = 0;
      const skin = skinOf(wearer.model, stage);

      for (let i = 0; i < (stage.low ? 50 : 120); i += 1) {
        skin.point(at);
        drift.copy(way).multiplyScalar(between(0.1, 1.1));
        drift.y += between(0.1, 0.8);
        const pick = Math.random() < 0.35 ? "#ffe3a6" : color;
        mote(stage, {
          at,
          color: pick,
          drift,
          life: between(0.28, 0.75),
          size: between(0.022, 0.055),
        });
      }
    },
    update: (dt: number) => {
      if (!body) {
        return false;
      }

      age += dt;
      const { fate, touched } = skinOf(body.model, stage).uniforms;

      if (!body.alive || age > 0.45) {
        fate.value.w = 0;
        touched.value.w = 0;
        body = undefined;

        return false;
      }

      show(age < dashes * 0.85);
      const left = T.MathUtils.clamp(1 - (age - dashes) / 0.28, 0, 1);
      touched.value.set(1.25, 0.95, 0.5, (stage.reduced ? 0.4 : 0.95) * left * left);
      body.chest(glowing.position);
      glowing.intensity = 16 * left;
      stage.shine(glowing);

      if (age < dashes * 1.4) {
        owed += dt * (stage.low ? 380 : 1100);

        for (; owed > 1; owed -= 1) {
          shed(body);
        }
      }

      return true;
    },
  };
};

/** The fighter comes apart into grains of light, runs as light, and is whole again where it stops. */
export const dissolve = (
  stage: Stage,
  body: Body,
  way: T.Vector3,
  color: T.ColorRepresentation,
) => {
  stage.take(`sola-step ${body.index}`, makeStep).start(body, way, color);
};

const makeShade = (stage: Stage) => {
  let body: Body | undefined;
  let age = 0;

  return {
    object: new T.Object3D(),
    start: (wearer: Body) => {
      body = wearer;
      age = 0;
    },
    update: (dt: number) => {
      if (!body) {
        return false;
      }

      const { touched } = skinOf(body.model, stage).uniforms;
      const left = body.alive ? 1 - T.MathUtils.smoothstep(age, 0.14, 0.4) : 0;
      touched.value.set(0.075, 0.028, 0.012, 0.94 * left);
      age += dt;

      if (left > 0) {
        return true;
      }

      body = undefined;

      return false;
    },
  };
};

/** In light too strong to look at, a body is a dark shape: it keeps its silhouette. */
export const silhouette = (stage: Stage, body: Body) => {
  stage.take(`sola-shade ${body.index}`, makeShade).start(body);
};

const aside = new T.Vector3();

/** Burning drops that are thrown on along `way` from a blow. */
export const spatter = (
  stage: Stage,
  from: T.Vector3,
  way: T.Vector3,
  { count, size }: { count: number; size: number },
) => {
  aside.set(-way.z, 0, way.x);

  for (let i = 0; i < count; i += 1) {
    const fan = between(-1, 1);
    const reach = between(0.5, 2.2) * (1 - 0.45 * Math.abs(fan));
    drift
      .copy(way)
      .multiplyScalar(reach)
      .addScaledVector(aside, fan * between(0.5, 1.3));
    drift.y = between(-0.35, 1.1) * (1 - 0.4 * Math.abs(fan));

    mote(stage, {
      at: from,
      color: i % 3 === 0 ? "#ffe3a6" : "#ffb52e",
      drift,
      life: between(0.22, 0.6),
      size: size * between(0.4, 1),
    });
  }
};

/** Compiles the grains, far under the floor. */
export const warmBody = (stage: Stage) => {
  at.set(0, -40, 0);
  drift.set(0, 0, 0);
  mote(stage, { at, color: "#ffffff", drift, life: 0.01, size: 0.01 });
};
