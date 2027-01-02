import * as T from "three";
import { glow } from "../fx/glow.ts";
import { crackTexture } from "../fx/noise.ts";
import { solid, STONE } from "../fx/solid.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
attribute vec4 rock; // heat seed grain pale
varying vec3 vBit;
varying vec4 vRock;
vec3 place(){
  vBit=position*rock.z+rock.y*7.3;
  vRock=rock;
  return position;
}
`;

const HEAD = `
uniform sampler2D noise,cracks;
uniform vec3 raw;
varying vec3 vBit;
varying vec4 vRock;
${STONE}`;

const PAINT = `
vec3 way=normalize(cross(dFdx(vBit),dFdy(vBit)));
vec4 a=threefold(noise,vBit*.7,way),b=threefold(noise,vBit*2.3+.3,way);
vec4 split_=threefold(cracks,vBit*.15,way);
float heat=vRock.x;
vec3 crust=mix(vec3(.085,.07,.066),raw,vRock.w)*(.45+1.1*(a.g*.5+b.r*.5));
// Only some seams are open: the crust between them is whole.
float open_=ramp(.36,.68,a.r);
float wide=.03+(.03+.1*b.r)*open_*min(heat+.3,1.5);
float seam=ramp(wide,wide*.3,split_.r),hair=ramp(.1,.02,split_.b)*.3*open_;
float vein=max(seam*(.25+.75*open_),hair*step(.2,heat));
crust*=1.-.8*max(seam,hair);
diffuseColor.rgb=crust;
normal=normalize(normal+(viewMatrix*vec4(a.r-.5,b.g-.5,a.g-.5,0.)).xyz*.5);
roughnessFactor=.92;
// The seam runs from a dull red lip to a yellow floor; the crust beside it only warms.
float deep=vein*heat*(.45+.9*b.b);
vec3 lava=mix(vec3(.75,.06,.01),vec3(1.,.5,.12),clamp(deep*1.15-.2,0.,1.));
totalEmissiveRadiance+=lava*min(deep,1.5)*1.7+vec3(.5,.05,.01)*heat*.16*exp(-split_.r*5.);
// The hottest stones glow through the crust in patches.
totalEmissiveRadiance+=vec3(1.,.2,.02)*max(heat-2.,0.)*.55*ramp(.45,.8,a.g*.6+b.g*.4);
`;

type Cuts = readonly (readonly [x: number, y: number, z: number, far: number])[];

const hewn = (cuts: Cuts, detail = 4) => {
  const geometry = new T.IcosahedronGeometry(1, detail);
  const points = geometry.getAttribute("position");
  const at = new T.Vector3();
  const way = new T.Vector3();

  for (let i = 0; i < points.count; i += 1) {
    at.fromBufferAttribute(points, i);

    for (const [x, y, z, far] of cuts) {
      way.set(x, y, z).normalize();
      at.addScaledVector(way, -Math.max(0, at.dot(way) - far));
    }

    points.setXYZ(i, at.x, at.y, at.z);
  }

  return new T.BufferGeometry().setAttribute("position", points);
};

const boulder = () =>
  hewn([
    [1, 0.3, 0.2, 0.72],
    [-0.8, 0.7, 0.3, 0.68],
    [-0.5, -0.9, 0.2, 0.74],
    [0.3, 0.9, -0.5, 0.66],
    [0.1, -0.4, 1, 0.7],
    [-0.2, 0.5, 1, 0.76],
    [0.6, -0.8, -0.3, 0.7],
    [-0.9, -0.1, -0.6, 0.73],
    [0.3, -0.1, -1, 0.68],
    [0.8, 0.7, 0.7, 0.8],
  ]);

const flat: Cuts = [
  [0, 0.06, 1, 0.13],
  [0.08, 0, -1, 0.11],
  [1, 0.16, 0, 0.56],
  [-1, 0.1, 0, 0.6],
  [0.12, 1, 0, 0.66],
  [-0.1, -1, 0, 0.7],
  [-0.8, 0.9, 0.1, 0.76],
  [0.9, -0.7, 0.1, 0.72],
];

const plate = () => hewn(flat);

/** The same plate with fewer corners, for a swarm. */
export const slate = () => hewn(flat, 2);

const forms = { boulder, plate };
const capacity = 64;
const away = new T.Matrix4().makeScale(1e-4, 1e-4, 1e-4).setPosition(0, -50, 0);
const matrix = new T.Matrix4();

const yard = (form: keyof typeof forms) => (stage: Stage) => {
  const geometry = forms[form]();
  const looks = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  looks.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("rock", looks);

  const { depth, material } = solid({
    head: HEAD,
    paint: PAINT,
    uniforms: {
      cracks: { value: crackTexture() },
      noise: stage.uniforms.noise,
      raw: { value: stage.floor.raw },
    },
    vertex: VERTEX,
  });

  const object = new T.InstancedMesh(geometry, material, capacity);
  object.instanceMatrix.setUsage(T.DynamicDrawUsage);
  object.customDepthMaterial = depth;
  object.castShadow = true;
  object.receiveShadow = true;
  object.frustumCulled = false;
  object.visible = false;
  const owners = Array.from({ length: capacity }, () => 0);
  let handed = 0;

  const clear = () => {
    owners.fill(0);

    for (let i = 0; i < capacity; i += 1) {
      object.setMatrixAt(i, away);
    }
  };

  clear();

  return {
    clear,
    object,
    take: () => {
      const slot = owners.indexOf(0);
      const seed = Math.random();
      handed += 1;
      const ticket = handed;

      if (slot !== -1) {
        owners[slot] = ticket;
      }

      const mine = () => owners[slot] === ticket;

      return {
        free: () => {
          if (mine()) {
            owners[slot] = 0;
            object.setMatrixAt(slot, away);
          }
        },
        place: (at: T.Vector3, turn: T.Quaternion, size: T.Vector3, heat: number, pale = 0) => {
          if (mine()) {
            object.setMatrixAt(slot, matrix.compose(at, turn, size));
            looks.setXYZW(slot, heat, seed, 0.8 + size.y * 0.5, pale);
          }
        },
      };
    },
    update: () => {
      const last = owners.findLastIndex((owner) => owner > 0);
      object.visible = last !== -1;
      object.count = last + 1;
      object.instanceMatrix.needsUpdate = true;
      looks.needsUpdate = true;
    },
  };
};

const makeYard = { boulder: yard("boulder"), plate: yard("plate") };

/** One held stone with lava in its seams, lit and shadowed: place it every frame, then free it. */
export const stone = (stage: Stage, form: keyof typeof forms) =>
  stage.share(`varr-${form}`, makeYard[form]).take();

export type Stone = ReturnType<typeof stone>;

const SHEATH_VERTEX = `
uniform float size;
varying vec3 vAt,vEye,vOut;
varying float vBack;
void main(){
  float back=position.z;
  float wide=(1.-exp(-back*4.2))*(1.42-.35*back)+.02;
  vec3 at=vec3(position.xy*wide,1.3-back*4.6);
  vAt=position;
  vBack=back;
  vec4 view=modelViewMatrix*vec4(at*size,1.);
  vEye=-view.xyz;
  vOut=mat3(modelViewMatrix)*vec3(position.xy,.25);
  gl_Position=projectionMatrix*view;
}`;

const SHEATH_FRAGMENT = `
uniform sampler2D noise;
uniform float now,power,seed;
varying vec3 vAt,vEye,vOut;
varying float vBack;
void main(){
  float rim=1.-abs(dot(normalize(vOut),normalize(vEye)));
  vec2 q=vec2(atan(vAt.y,vAt.x)*.47746+seed,vBack*.34-now*1.9);
  float strand=wrapped(noise,q*vec2(2.,1.)).b,cloud=wrapped(noise,q*vec2(1.,.7)+.4).g;
  float torn=ramp(.3+.5*vBack,.75+.45*vBack,strand*.42+cloud*.8);
  float front=exp(-vBack*4.5);
  float cover=torn*(.4+.7*rim)*(1.-ramp(.7,.98,rim+(strand-.4)*.3))*(1.-ramp(.55,1.,vBack))*power;
  float heat=clamp(front*.9+strand*.75-vBack*.6,0.,1.);
  vec3 light=mix(vec3(.05,.035,.03),vec3(.95,.2,.03),ramp(.08,.4,heat));
  light=mix(light,vec3(1.,.66,.3)*1.5,ramp(.55,1.,heat));
  if(cover<.01)discard;
  gl_FragColor=vec4(light*cover,cover*.8);
}`;

const makeSleeve = () => {
  const around = 28;
  const along = 14;
  const points: number[] = [];
  const index: number[] = [];

  for (let j = 0; j <= along; j += 1) {
    for (let i = 0; i <= around; i += 1) {
      const turn = (i / around) * Math.PI * 2;
      points.push(Math.cos(turn), Math.sin(turn), (j / along) ** 1.5);

      if (i < around && j < along) {
        const at = j * (around + 1) + i;
        index.push(at, at + 1, at + around + 1, at + 1, at + around + 2, at + around + 1);
      }
    }
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(points, 3))
    .setIndex(index);
};

const sleeve = makeSleeve();
const ahead = new T.Vector3(0, 0, 1);

const makeSheath = (stage: Stage) => {
  const own = { power: { value: 0 }, seed: { value: 0 }, size: { value: 1 } };

  const object = new T.Mesh(
    sleeve,
    glow({
      fragmentShader: SHEATH_FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: SHEATH_VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 6;
  let held = false;

  return {
    end: () => {
      held = false;
      own.power.value = 0;
    },
    move: (at: T.Vector3, way: T.Vector3, size: number, power: number) => {
      object.position.copy(at);
      object.quaternion.setFromUnitVectors(ahead, way);
      own.size.value = size;
      own.power.value = power;
    },
    object,
    start: () => {
      held = true;
      own.power.value = 0;
      own.seed.value = Math.random();
    },
    update: () => held,
  };
};

/** The air that burns round a falling rock: a torn sleeve, hot where it meets the front. */
export const sheath = (stage: Stage) => {
  const one = stage.take("varr-sheath", makeSheath);
  one.start();

  return one;
};

type Tick = (age: number, dt: number) => void;

const makeSpan = () => {
  let age = 0;
  let whole = 0;
  let tick: Tick | undefined;
  let after: (() => void) | undefined;

  return {
    object: new T.Object3D(),
    start: (seconds: number, each: Tick, last?: () => void) => {
      age = 0;
      whole = seconds;
      tick = each;
      after = last;
    },
    update: (dt: number) => {
      age += dt;

      if (age < whole) {
        tick?.(age, dt);

        return true;
      }

      after?.();

      return false;
    },
  };
};

/** Calls `tick` every frame for `seconds`, then `after` once. */
export const during = (stage: Stage, seconds: number, tick: Tick, after?: () => void) => {
  stage.take("varr-span", makeSpan).start(seconds, tick, after);
};
