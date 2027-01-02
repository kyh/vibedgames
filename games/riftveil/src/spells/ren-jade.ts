import * as T from "three";
import { dustRing, embers, flare, streak } from "../fx/index.ts";
import type { Body, Stage } from "../fx/types.ts";
import { enso } from "./ren-brush.ts";
import { ink, leaves, pale, paper } from "./ren-ink.ts";

const STAVES = 8;
const DROP = 0.1;
const OPENS = 0.3;
const OPEN = 0.34;
const SETS = 0.35;

const PROFILE = [
  [0.98, 0],
  [0.9, 0.12],
  [0.79, 0.5],
  [0.73, 1],
  [0.69, 1.5],
  [0.62, 1.86],
  [0.42, 2.14],
  [0.12, 2.28],
] as const;

const stave = () => {
  const across = 4;
  const half = (Math.PI / STAVES) * 0.9;
  const points: number[] = [];
  const marks: number[] = [];
  const index: number[] = [];
  const wide = across + 1;

  for (const side of [0, 1]) {
    for (const [r, y] of PROFILE) {
      for (let i = 0; i <= across; i += 1) {
        const turn = ((i / across) * 2 - 1) * half;
        const out = r - side * 0.07;
        points.push(Math.cos(turn) * out - 0.7, y - 1, Math.sin(turn) * out);
        marks.push((i / across) * 2 - 1, y / 2.28, 1 - side * 2);
      }
    }
  }

  const rows = PROFILE.length;
  const inner = rows * wide;
  const quad = (a: number, b: number, c: number, d: number) => index.push(a, c, b, b, c, d);

  for (let row = 0; row < rows - 1; row += 1) {
    for (let i = 0; i < across; i += 1) {
      const a = row * wide + i;
      quad(a, a + 1, a + wide, a + wide + 1);
      quad(inner + a + 1, inner + a, inner + a + wide + 1, inner + a + wide);
    }

    const [left, right] = [row * wide, row * wide + across];
    quad(inner + left, left, inner + left + wide, left + wide);
    quad(right, inner + right, right + wide, inner + right + wide);
  }

  for (let i = 0; i < across; i += 1) {
    quad(inner + i, inner + i + 1, i, i + 1);
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(points, 3))
    .setAttribute("mark", new T.Float32BufferAttribute(marks, 3))
    .setIndex(index)
    .toNonIndexed();
};

const HEAD = `
uniform sampler2D noise;
uniform vec3 sun,sunlight,sky;
uniform float ring;
varying vec2 vMark;
varying vec3 vStone;
varying float vShare;
float carved(vec2 m){
  float frame=ramp(.93,.84,abs(m.x))*ramp(.01,.035,m.y)*ramp(.985,.95,m.y);
  float bands=1.-ramp(.0,.012,abs(abs(m.y-.52)-.06)-.012);
  // Three rows of bosses, as on an old bronze bell, over a scroll of cloud.
  vec2 b=vec2(m.x*1.5,(m.y-.6)*11.);
  vec2 f=vec2(fract(b.x+.5)-.5,fract(b.y)-.5);
  float boss=step(.6,m.y)*step(m.y,.87)*step(abs(m.x),.98)*ramp(.4,.1,length(f*vec2(1.,.82)));
  vec2 c=vec2(abs(m.x)-.42,(m.y-.25)*3.2);
  float curl=sin(length(c)*19.-atan(c.y,c.x)*1.);
  float cloud=ramp(.1,.6,curl)*step(m.y,.44)*ramp(.05,.1,m.y)*ramp(.62,.5,length(c));
  return frame*.35+bands*.35+boss*.8+cloud*.35;
}`;

const PAINT = `
{
  float cut=carved(vMark);
  vec2 slope=vec2(dFdx(cut),dFdy(cut));
  vec3 eye=normalize(vViewPosition);
  normal=normalize(normal-vec3(slope*1.6,0.));
  float veil=texture2D(noise,vStone.xy*.35+vShare).r,vein=texture2D(noise,vStone.yz*.5+vShare*.7).b;
  vec3 deep=vec3(.012,.085,.05),milk=vec3(.13,.36,.225);
  diffuseColor.rgb=mix(deep,milk,ramp(.25,.85,veil*.7+cut*.35))*(.8+.4*vein);
  // Rust in the seams of an old stone.
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.2,.08),ramp(.72,.95,vein)*.35*(1.-cut));
  roughnessFactor=mix(.5,.26,cut);
  vec3 lamp=normalize((viewMatrix*vec4(sun,0.)).xyz);
  float rim=raise(1.-clamp(dot(normal,eye),0.,1.),2.6);
  float through=raise(clamp(dot(-lamp,eye)*.5+.5,0.,1.),2.)+.25*clamp(dot(-normal,lamp),0.,1.);
  totalEmissiveRadiance+=vec3(.06,.3,.16)*through*.36*(.3+veil)+sky*rim*.22+milk*rim*.5;
  totalEmissiveRadiance+=vec3(.8,1.,.78)*ring*ring*(.05+cut*.75);
}`;

const material = (stage: Stage, ring: T.IUniform<number>, open: T.IUniform<number>) => {
  const made = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.3 });

  made.onBeforeCompile = (shader) => {
    const { noise, sky, sun, sunlight } = stage.uniforms;
    Object.assign(shader.uniforms, { noise, open_: open, ring, sky, sun, sunlight });

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float open_;attribute vec3 mark;varying vec2 vMark;varying vec3 vStone;varying float vShare;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vMark=mark.xy;vStone=position;vShare=float(gl_InstanceID)*.137;
// Once it opens, each stave closes up into a flat carved tablet.
vec3 tablet=vec3(.13*(1.-mark.x*mark.x)+.075*mark.z,(mark.y-.45)*2.1,mark.x*.36*(1.-.35*smoothstep(.86,1.,mark.y)));
transformed=mix(transformed,tablet,open_);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
float raise(float x,float y){return pow(abs(x),y);}
float ramp(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
${HEAD}`,
      )
      .replace("#include <emissivemap_fragment>", PAINT);
  };

  made.customProgramCacheKey = () => "ren-jade";

  return made;
};

const foot = new T.Vector3();
const chest = new T.Vector3();
const spot = new T.Vector3();
const past = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const { clamp, damp, lerp, smoothstep } = T.MathUtils;

const make = (stage: Stage) => {
  const ring = { value: 0 };
  const opened = { value: 0 };
  const object = new T.InstancedMesh(stave(), material(stage, ring, opened), STAVES);
  object.castShadow = true;
  object.receiveShadow = true;
  object.frustumCulled = false;
  const place = new T.Object3D();
  place.rotation.order = "YXZ";
  let body: Body | undefined;
  let age = 0;
  let span = 3;
  let left = 1;
  let lift = 0;
  let rung = false;
  let beat = 0;
  let facing = 0;

  const toll = () => {
    rung = true;
    ring.value = 1;
    spot.copy(foot).setY(0.1);
    dustRing(stage, {
      at: spot,
      count: 14,
      density: 0.42,
      life: [0.6, 1.2],
      radius: 0.95,
      size: [0.3, 0.6],
      speed: [3, 5.5],
    });
    leaves(stage, {
      at: spot,
      count: 16,
      life: [1.8, 3.4],
      radius: 1,
      speed: [2.5, 5],
      spread: 0.9,
      turn: 0.7,
      way: up,
    });
    embers(stage, {
      at: spot,
      color: pale,
      count: 14,
      life: [0.8, 1.8],
      radius: 0.9,
      speed: [0.4, 1.4],
    });

    for (const [i, reach] of [1.25, 1.75, 2.3].entries()) {
      enso(stage, {
        at: spot,
        color: i === 1 ? paper : ink,
        delay: i * 0.06,
        draw: 0.22,
        flat: true,
        from: facing + i * 2.1,
        grow: 0.25,
        life: 1.5 - i * 0.2,
        radius: reach,
        sweep: 5.9,
        width: 0.17 - i * 0.04,
      });
    }

    spot.setY(1.1);
    flare(stage, { at: spot, color: pale, distance: 7, intensity: 16, life: 0.4 });
    stage.shock(spot, 0.35);
    stage.shake(spot, 0.14);
  };

  const breeze = () => {
    beat = 0;
    const moved = past.distanceTo(foot);
    spot.copy(past).lerp(foot, 0.5);

    if (moved > 0.35) {
      const high = lift + 0.3 + Math.random() * 1.3;
      const off = (Math.random() - 0.5) * 0.9;
      spot.copy(foot).setY(high);
      spot.x += off;
      past.setY(high);
      past.x += off;
      streak(stage, {
        color: Math.random() < 0.4 ? ink : paper,
        from: past,
        life: 0.4,
        share: 1,
        solid: 0.7,
        to: spot,
        width: 0.03 + Math.random() * 0.05,
      });
    } else {
      spot.copy(foot).setY(lift + 0.3 + Math.random() * 0.6);
      enso(stage, {
        at: spot,
        climb: 0.8,
        color: Math.random() < 0.4 ? ink : paper,
        from: Math.random() * 6.3,
        life: 0.5,
        radius: 0.9,
        solid: 0.55,
        sweep: 2.4,
        width: 0.05,
      });
    }

    past.copy(foot);
  };

  const pose = () => {
    const fall = clamp(age / DROP, 0, 1) ** 2;
    const open = smoothstep(age, OPENS, OPENS + OPEN);
    opened.value = open;
    const after = Math.max(0, age - DROP);
    const hum = Math.exp(-after * 9) * Math.sin(after * 62) * 0.035 * (1 - open);
    const gone = smoothstep(age, span - SETS, span);

    for (let i = 0; i < STAVES; i += 1) {
      const lag = smoothstep(open, (i % 4) * 0.09, 0.7 + (i % 4) * 0.09);
      const turn = facing + ((i + 0.5) / STAVES) * Math.PI * 2 + lag * (age - OPENS) * 1.5;
      const row = i % 2;
      const burst = Math.sin(lag * Math.PI) * 0.45;
      const reach = lerp(0.7 * (1 + hum), 0.82, lag) + burst - gone * 0.55;

      const high = lerp(
        1 + (1 - fall) * 2.1,
        0.72 + row * 0.62 + Math.sin(age * 2.4 + i) * 0.05,
        lag,
      );

      const size = lerp(1, 0.36, lag) * (1 - gone) * left * (0.55 + 0.45 * fall);
      place.position.set(
        foot.x + Math.cos(turn) * reach,
        high + lift * open,
        foot.z + Math.sin(turn) * reach,
      );
      place.rotation.set(0, -turn, hum * 2 - lag * 0.14);
      place.scale.setScalar(size);
      place.updateMatrix();
      object.setMatrixAt(i, place.matrix);
    }

    object.instanceMatrix.needsUpdate = true;
  };

  return {
    object,
    start: (wearer: Body, seconds: number) => {
      body = wearer;
      age = 0;
      left = 1;
      span = seconds;
      rung = false;
      lift = 0;
      ring.value = 0;
      facing = Math.random() * 6;
      wearer.foot(past);
    },
    update: (dt: number) => {
      age += dt;
      beat += dt;
      body?.foot(foot);
      const risen = body ? Math.max(0, body.chest(chest).y - 1.5) : 0;
      lift = damp(lift, risen, 16, dt);

      if (body?.alive === false) {
        left = damp(left, 0, 12, dt);
      }

      ring.value = damp(ring.value, 0, 5, dt);

      if (!rung && age >= DROP) {
        toll();
      }

      if (age > OPENS && age < span - SETS && beat > (stage.low ? 0.2 : 0.11)) {
        breeze();
      }

      pose();

      return age < span && left > 0.02;
    },
  };
};

/** A bell of carved jade falls over a fighter, tolls, and opens into plates that circle as a guard. */
export const bell = (stage: Stage, body: Body, seconds: number) => {
  stage.take("ren-bell", make).start(body, seconds);
};
