import * as T from "three";
import { glow } from "../fx/glow.ts";
import { RANDOM } from "../fx/noise.ts";
import { solid } from "../fx/solid.ts";
import { card, shareSwarm } from "../fx/swarm.ts";
import type { Body, Stage } from "../fx/types.ts";
import { clamp01, lilac, smooth, violet } from "./nyx-ink.ts";

const scytheForm = (radius: number) => {
  const position: number[] = [];
  const trim: number[] = [];
  const index: number[] = [];

  const ring = (
    corners: readonly (readonly [T.Vector3, number])[],
    along: number,
    first: boolean,
  ) => {
    const start = position.length / 3;

    for (const [at, edge] of corners) {
      position.push(at.x, at.y, at.z);
      trim.push(edge, along);
    }

    if (!first) {
      const n = corners.length;

      for (let i = 0; i < n; i += 1) {
        const [a, b] = [start + i, start + ((i + 1) % n)];
        index.push(a - n, b - n, b, a - n, b, a);
      }
    }
  };

  for (let i = 0; i <= 18; i += 1) {
    const s = i / 18;
    const z = T.MathUtils.lerp(-0.85, radius - 0.3, s);
    const x = Math.sin(s * 4.4) * 0.11;
    const r = 0.05 + 0.03 * Math.sin(s * 21) ** 8 + (i === 0 ? -0.045 : 0);

    const corners = Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * Math.PI * 2;

      return [new T.Vector3(x + Math.cos(a) * r, Math.sin(a) * r, z), 0] as const;
    });

    ring(corners, s * 0.4, i === 0);
  }

  for (let i = 0; i <= 26; i += 1) {
    const s = i / 26;
    const turn = -0.12 + s * 1.02;
    const spine = radius - 0.02 - 1.05 * s ** 2.3;
    const wide = 1.12 * (1 - s) ** 0.75 * (0.55 + 0.45 * smooth(0, 0.18, s)) + 0.004;
    const thick = 0.07 * (1 - s * 0.8);

    const at = (r: number, y: number) =>
      new T.Vector3(-Math.sin(turn) * r, y - 0.1 * s, Math.cos(turn) * r);

    ring(
      [
        [at(spine, 0), 0],
        [at(spine - wide * 0.3, thick), 0.25],
        [at(spine - wide, 0), 1],
        [at(spine - wide * 0.3, -thick), 0.25],
      ],
      0.4 + s * 0.6,
      i === 0,
    );
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("trim", new T.Float32BufferAttribute(trim, 2));
  geometry.setIndex(index);

  return geometry;
};

const BLADE_VERTEX = `
attribute vec2 trim;
varying vec2 vTrim;
varying vec3 vAt,vEye;
void main(){
  vTrim=trim;vAt=position;
  vec4 view=modelViewMatrix*vec4(position,1.);
  vEye=view.xyz;
  gl_Position=projectionMatrix*view;
}`;

const BLADE_FRAGMENT = `
uniform sampler2D noise;
uniform vec3 pale,murk,sun;
uniform float made,gone,now;
varying vec2 vTrim;
varying vec3 vAt,vEye;
void main(){
  vec4 n=texture2D(noise,vAt.xz*.28+vAt.y);
  float left_=min(made*1.5-vTrim.y*.9-n.g*.35,1.15-gone*1.5-n.r*.35+vTrim.y*.3);
  if(left_<0.)discard;
  vec3 facing=normalize(cross(dFdx(vEye),dFdy(vEye)));
  float rim=raise(1.-abs(dot(facing,normalize(vEye))),2.5);
  vec3 lamp=normalize((viewMatrix*vec4(sun,0.)).xyz);
  float shine=raise(max(dot(reflect(normalize(vEye),facing),lamp),0.),12.);
  // The edge is a sliver of violet fire; the steel behind it is night.
  float edge=ramp(.84,.97,vTrim.x+(n.b-.5)*.05);
  vec3 light=vec3(.006,.004,.012)+murk*(rim*.4+shine*.5+1.5*raise(ramp(.35,.97,vTrim.x),3.))+pale*edge*.75;
  light+=murk*ramp(.07,0.,left_)*2.;
  gl_FragColor=vec4(light,1.);
}`;

const WAKE_VERTEX = `
uniform float span,radius;
varying vec2 vAt;
void main(){
  float back=position.x*span;
  float r=mix(radius*.56,radius*.985,position.y*.5+.5);
  vAt=vec2(back,position.y*.5+.5);
  vec3 at=vec3(sin(back-.75)*r,(position.y*.5-.1)*.34*sin(back*1.3),cos(back-.75)*r);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
}`;

const WAKE_FRAGMENT = `
${RANDOM}
uniform sampler2D noise;
uniform vec3 pale,murk;
uniform float span,old,seed,turned;
varying vec2 vAt;
void main(){
  float back=vAt.x/max(span,.01),v=vAt.y;
  // The air it cut, fixed in the world while the blade runs on.
  float along=vAt.x+turned;
  float bow=v+(texture2D(noise,vec2(along*.09+seed,.2)).r-.5)*.16*(1.-v);
  float hair=texture2D(noise,vec2(along*.045+seed,bow*1.15)).b;
  float fine=texture2D(noise,vec2(along*.1-seed,bow*3.1)).b;
  float mass=texture2D(noise,vec2(along*.13-seed,v*.35+old*.12)).g;
  float age=clamp(back*.5+old*.85,0.,1.);
  // Strokes of a loaded brush: solid under the edge, dry further in and further back.
  float brush=hair*.62+fine*.4+mass*.3;
  float dry=mix(.95,.22,ramp(.05,.92,v))+age*.62;
  float ink_=ramp(dry-.1,dry+.16,brush)*(1.-ramp(.985,1.,v))*(1.-ramp(.72,1.,back));
  float line=exp(-(1.-v)*46.)*ramp(age*1.1-.1,age*1.1+.2,hair*.7+.4)*(1.-age)*(1.-ramp(.5,.95,back));
  float second=ramp(.72,.95,fine)*ramp(.35,.8,v)*(1.-age)*(1.-age)*.3;
  float fore=ramp(0.,.05,back);
  float alpha=clamp(ink_*.96*(1.-old*old),0.,.96)*fore;
  vec3 light=vec3(.006,.004,.012)*alpha+murk*((raise(hair,2.)*1.1*ramp(.25,.95,v)*(1.-age)+.05)*alpha+(line*1.5+second*2.4*ink_)*fore)+pale*line*line*.7*fore;
  if(alpha+line<.006)discard;
  gl_FragColor=vec4(light,max(alpha,line*.6));
}`;

const wakeForm = () => {
  const plane = new T.PlaneGeometry(1, 2, 72, 4);
  plane.translate(0.5, 0, 0);

  return plane;
};

const SWEEP = 6.9;
const QUICK = 0.3;
const LEAVES = 0.42;

const middle = new T.Vector3();

const make = (stage: Stage) => {
  const own = {
    gone: { value: 0 },
    made: { value: 0 },
    murk: { value: new T.Color(violet) },
    old: { value: 0 },
    pale: { value: new T.Color(lilac) },
    radius: { value: 4.8 },
    seed: { value: 0 },
    span: { value: 0 },
    turned: { value: 0 },
  };

  const uniforms = { ...stage.uniforms, ...own };
  const object = new T.Group();

  const blade = new T.Mesh(
    scytheForm(4.75),
    glow({ fragmentShader: BLADE_FRAGMENT, uniforms, vertexShader: BLADE_VERTEX }),
  );

  const { material } = blade;
  material.depthWrite = true;
  blade.castShadow = true;

  const wake = new T.Mesh(
    wakeForm(),
    glow({ fragmentShader: WAKE_FRAGMENT, uniforms, vertexShader: WAKE_VERTEX }),
  );

  for (const [order, mesh] of [blade, wake].entries()) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 5 + order;
    object.add(mesh);
  }

  let body: Body | undefined;
  let heading = 0;
  let windup = 0;
  let clock = Infinity;
  let cut = false;

  const pose = (turn: number, height: number, tip: number, roll: number) => {
    body?.foot(middle);
    object.position.set(middle.x, height, middle.z);
    object.rotation.set(0, 0, 0);
    object.rotateY(heading - turn);
    object.rotateX(-tip);
    blade.rotation.z = roll;
  };

  return {
    object,
    start: (owner: Body, way: T.Vector3, seconds: number) => {
      body = owner;
      heading = Math.atan2(way.x, way.z);
      windup = seconds;
      clock = 0;
      cut = false;
      own.seed.value = Math.random();
      own.gone.value = 0;
      own.made.value = 0;
      own.old.value = 0;
      own.span.value = 0;
    },
    swing: () => {
      cut = true;
      clock = 0;
    },
    update: (dt: number) => {
      clock += dt;

      if (clock > (cut ? QUICK + LEAVES : windup + 0.3)) {
        return false;
      }

      if (!cut) {
        const t = clamp01(clock / windup);
        own.made.value = smooth(0, 0.85, t);
        pose(-1.1 - 0.6 * smooth(0, 1, t), 1.5 + 0.35 * t, 0.62 - 0.12 * t, -1.35);
        wake.visible = false;

        return true;
      }

      const t = clamp01(clock / QUICK);
      const run = 1 - (1 - t) ** 2.6;
      const after = clamp01((clock - QUICK * 0.8) / LEAVES);
      const turn = -1.7 + SWEEP * run + 0.25 * after;
      own.made.value = 1;
      own.gone.value = after;
      own.old.value = after;
      own.span.value = Math.min(5.7, SWEEP * run + 0.05);
      own.turned.value = -turn;
      pose(
        turn,
        T.MathUtils.lerp(1.45, 1.02, run),
        T.MathUtils.lerp(0.5, 0.05, smooth(0, 0.3, t)),
        T.MathUtils.lerp(-1.35, -0.34, smooth(0, 0.22, t)),
      );
      wake.visible = true;

      return true;
    },
  };
};

/** A scythe as long as the spell reaches. It hangs in the air through the wind-up until `swing`. */
export const scythe = (stage: Stage, body: Body, way: T.Vector3, seconds: number) => {
  const one = stage.take("nyx scythe", make);
  one.start(body, way, seconds);

  return one;
};

export const warmScythe = (stage: Stage) => {
  stage.take("nyx scythe", make);
};

const SCAR_VERTEX = `
uniform float now;
attribute vec4 a0,a1; // x z turn birth | radius life spread seed
varying vec2 vAt,vWorld;
varying vec4 vForm;
varying float vAge;
vec3 place(){
  float t=now-a0.w;
  vec2 at=position.xy*a1.x*1.12;
  float c=cos(a0.z),s=sin(a0.z);
  vec3 world=vec3(a0.x+at.x*c+at.y*s,.016,a0.y-at.x*s+at.y*c);
  vAt=at;vWorld=world.xz;vForm=a1;vAge=t;
  return t<0.||t>=a1.y?vec3(a0.x,-9.,a0.y):world;
}`;

const SCAR_HEAD = `
uniform sampler2D noise;
uniform float ground;
uniform vec3 raw,pale;
varying vec2 vAt,vWorld;
varying vec4 vForm;
varying float vAge;
`;

const SCAR_PAINT = `
  if(length(vWorld)>ground)discard;
  float r=length(vAt),turn=atan(-vAt.x,vAt.y);
  turn=turn<0.?turn+6.28318:turn;
  vec4 n=texture2D(noise,vWorld*.16),fine=texture2D(noise,vWorld*.9);
  float there=ramp(0.,.25,vAge/vForm.z*6.5-turn);
  // One stroke that does not quite meet its own beginning.
  float line=vForm.x*(.9+.075*turn/6.28318)+(n.r-.5)*.2;
  float press=ramp(0.,.7,turn)*ramp(6.28,5.3,turn)*(.55+.9*n.g);
  float off=r-line,wide=.15*press+.004;
  float cut=ramp(wide,wide*.55,abs(off)+(fine.g-.5)*.05);
  float lip=ramp(wide*3.2+.05,wide,abs(off+.02))*(1.-cut)*ramp(.25,.7,fine.g+.3*n.r);
  float powder=ramp(.75,0.,abs(off-.16))*(.2+.5*fine.r)*n.g*.7;
  float old=vAge/vForm.y,left_=(1.-ramp(.7,1.,old+(n.g-.5)*.15))*there;
  float heat=exp(-vAge*2.6);
  float cover=max(cut*.97,max(lip*.75,powder*.6))*left_;
  vec3 matter=mix(raw*(.8+.5*fine.r),vec3(.006,.004,.01),cut);
  vec3 light=pale*cut*ramp(wide*.5,0.,abs(off))*(heat*2.6+.22)*left_;
  float shown=max(cover,max(light.r,light.g));
  if(shown<.01)discard;
  diffuseColor=vec4(matter*cover/shown,shown);
  totalEmissiveRadiance+=light/shown;
`;

const scars = (stage: Stage) =>
  shareSwarm(stage, "nyx scars", ({ floor, uniforms }) => ({
    capacity: 8,
    form: card(),
    material: solid({
      head: SCAR_HEAD,
      mark: true,
      paint: SCAR_PAINT,
      uniforms: {
        ground: uniforms.ground,
        noise: uniforms.noise,
        now: uniforms.now,
        pale: { value: new T.Color(violet) },
        raw: { value: floor.raw },
      },
      vertex: SCAR_VERTEX,
    }).material,
    order: 2,
    slots: ["a0", "a1"],
  }));

/** The cut a full turn of the blade leaves in the floor. */
export const scar = (stage: Stage, at: T.Vector3, way: T.Vector3, radius: number, life: number) => {
  const swarm = scars(stage);
  const one = swarm.claim(stage.now + life);
  swarm.put(one, 0, at.x, at.z, Math.atan2(way.x, way.z), stage.now);
  swarm.put(one, 1, radius, life, QUICK, Math.random());
};
