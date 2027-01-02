import * as T from "three";
import { MATH } from "../fx/glow.ts";
import { RANDOM } from "../fx/noise.ts";
import type { Stage } from "../fx/types.ts";

type Spot = readonly [x: number, y: number, z: number];

const RINGS = [
  [-0.4, 0.02, 0.03],
  [-0.24, 0.075, 0.01],
  [-0.04, 0.125, 0],
  [0.14, 0.13, 0.01],
  [0.27, 0.085, 0.05],
  [0.36, 0.085, 0.085],
  [0.44, 0.055, 0.08],
  [0.47, 0.034, 0.07],
  [0.57, 0.024, 0.05],
  [0.66, 0.003, 0.02],
] as const;

const SIDES = 7;
const BEAK = 7;

const round = (ring: number, side: number) => {
  const [z, r, y] = RINGS[ring] ?? RINGS[0];
  const turn = (side / SIDES) * Math.PI * 2;
  const spot: Spot = [Math.cos(turn) * r, y + Math.sin(turn) * r * 0.9, z];

  return spot;
};

const ravenForm = () => {
  const position: number[] = [];
  const part: number[] = [];

  const face = (corners: readonly Spot[], wing: number, pale: number, own: number) => {
    for (const i of corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      const spot = corners[i];

      if (spot) {
        position.push(...spot);
        part.push(wing, pale, own);
      }
    }
  };

  for (let ring = 0; ring < RINGS.length - 1; ring += 1) {
    for (let side = 0; side < SIDES; side += 1) {
      const corners = [
        round(ring, side),
        round(ring, side + 1),
        round(ring + 1, side + 1),
        round(ring + 1, side),
      ];

      face(corners, 0, ring >= BEAK ? 1 : 0, side * 0.1);
    }
  }

  const quill = (
    root: Spot,
    turn: number,
    long: number,
    wide: number,
    wing: number,
    own: number,
  ) => {
    const [x, y, z] = root;
    const [ox, oz] = [Math.sin(turn), -Math.cos(turn)];

    const at = (far: number, side: number, drop: number) =>
      [x + ox * far - oz * side, y - drop, z + oz * far + ox * side] satisfies Spot;

    face(
      [
        at(0, -wide * 0.6, 0),
        at(0, wide * 0.6, 0.012),
        at(long * 0.66, wide, 0.03),
        at(long * 0.6, -wide, 0.01),
      ],
      wing,
      0,
      own,
    );
    face(
      [at(long * 0.6, -wide, 0.01), at(long * 0.66, wide, 0.03), at(long, wide * 0.1, 0.03)],
      wing,
      0,
      own,
    );
  };

  for (let i = 0; i < 7; i += 1) {
    const turn = (i - 3) * 0.14;
    quill(
      [turn * 0.1, 0.02 - Math.abs(i - 3) * 0.006, -0.26],
      turn,
      0.46 - Math.abs(i - 3) * 0.05,
      0.045,
      0,
      i * 0.13,
    );
  }

  for (const wing of [-1, 1]) {
    const flip = ([x, y, z]: Spot) => [x * wing, y, z] satisfies Spot;

    const arm: readonly Spot[] = [
      [0.05, 0.05, 0.16],
      [0.34, 0.07, 0.25],
      [0.62, 0.06, 0.17],
      [0.74, 0.05, 0.08],
    ];

    const back: readonly Spot[] = [
      [0.05, 0.03, -0.14],
      [0.34, 0.045, -0.02],
      [0.62, 0.04, -0.02],
      [0.74, 0.04, 0.02],
    ];

    for (let i = 0; i < 3; i += 1) {
      const corners = [arm[i], arm[i + 1], back[i + 1], back[i]].flatMap((spot) =>
        spot ? [flip(spot)] : [],
      );

      face(corners, wing, 0, i * 0.17);
    }

    for (let i = 0; i < 3; i += 1) {
      const [a, b] = [arm[i], arm[i + 1]];

      if (a && b) {
        const thick = 0.045 - i * 0.01;

        const lower = (spot: Spot, drop: number, aft: number) =>
          flip([spot[0], spot[1] + drop, spot[2] - aft]);

        face(
          [lower(a, 0, 0), lower(b, 0, 0), lower(b, thick, 0.06), lower(a, thick, 0.06)],
          wing,
          0,
          0.3,
        );
        face(
          [lower(a, 0, 0), lower(b, 0, 0), lower(b, -thick, 0.06), lower(a, -thick, 0.06)],
          wing,
          0,
          0.4,
        );
      }
    }

    for (let i = 0; i < 14; i += 1) {
      const inner = Math.min(1, i / 7);
      const outer = Math.max(0, (i - 7) / 6);

      const root: Spot = [
        0.1 + 0.52 * inner + 0.12 * outer,
        0.045 - i * 0.001,
        -0.04 + 0.05 * inner + 0.06 * outer,
      ];

      const long =
        0.3 + 0.1 * inner + 0.32 * Math.sin(Math.min(1, outer * 1.25) * 1.57) - 0.16 * outer ** 3;

      quill(
        flip(root),
        wing * (0.05 + 0.12 * inner + 1.25 * outer),
        long,
        0.062 - 0.024 * outer,
        wing,
        i * 0.07,
      );
    }
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(position, 3))
    .setAttribute("part", new T.Float32BufferAttribute(part, 3));
};

const VERTEX = `
attribute vec3 part;
attribute vec4 pose; // shoulder, wrist, folded, gone
varying vec3 vPart,vAt;
varying float vGone;
vec3 flown(vec3 p){
  vPart=part;vAt=p;vGone=pose.w;
  if(part.x==0.)return p;
  // Each wing meets the air at an angle, so it is never seen edge on for long.
  float x=p.x*part.x,z=p.z,y=p.y+(z-.15)*.28*ramp(.05,.3,x);
  // The outer half trails the shoulder, and its tips bend most.
  float over=max(x-.45,0.),bend=pose.y*(1.+over*.5);
  x=min(x,.45)+over*cos(bend);
  y+=over*sin(bend);
  float deep=y-.05,c=cos(pose.x),s=sin(pose.x);
  float ox=x*c-deep*s;y=.05+x*s+deep*c;x=ox;
  float fold=pose.z*(.35+.95*ramp(.05,.6,x));
  float fx_=x*cos(fold)+(z-.1)*sin(fold),fz=-x*sin(fold)+(z-.1)*cos(fold);
  return vec3(fx_*part.x,y,fz+.1);
}
`;

const HEAD = `
uniform sampler2D noise;
varying vec3 vPart,vAt;
varying float vGone;
float whole(){return texture2D(noise,vAt.xz*.55+vPart.z).g*.7+texture2D(noise,vAt.zx*1.9).r*.3-vGone*1.25+.12;}
`;

const PAINT = `
{
  float left_=whole();
  if(left_<0.)discard;
  vec3 eye=normalize(vViewPosition);
  float rim=raise(1.-abs(dot(normal,eye)),2.6);
  float barb=texture2D(noise,vAt.xz*vec2(.7,2.3)+vPart.z).b;
  diffuseColor.rgb=mix(vec3(.008,.007,.015)+.016*barb,vec3(.62,.5,.32),vPart.y*.85);
  roughnessFactor=mix(.6,.8,barb);
  metalnessFactor=.85*(1.-vPart.y);
  totalEmissiveRadiance+=vec3(.16,.13,.27)*rim*.55+vec3(.6,.52,.62)*ramp(.1,0.,left_)*step(.01,vGone);
}
`;

const makeMaterials = (stage: Stage) => {
  const place = (shader: T.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.noise = stage.uniforms.noise;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${MATH}${RANDOM}${VERTEX}`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal=vec3(0.,1.,0.);")
      .replace("#include <begin_vertex>", "vec3 transformed=flown(position);");
  };

  const material = new T.MeshStandardMaterial({ flatShading: true, side: T.DoubleSide });

  material.onBeforeCompile = (shader) => {
    place(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${MATH}${HEAD}`)
      .replace("#include <emissivemap_fragment>", PAINT);
  };

  material.customProgramCacheKey = () => "nyx raven";
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide });

  depth.onBeforeCompile = (shader) => {
    place(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${MATH}${HEAD}`)
      .replace("#include <map_fragment>", "if(whole()<0.)discard;");
  };

  depth.customProgramCacheKey = () => "nyx raven shadow";

  return { depth, material };
};

const built = new WeakMap<Stage, ReturnType<typeof makeMaterials> & { form: T.BufferGeometry }>();

const partsFor = (stage: Stage) => {
  const found = built.get(stage) ?? { ...makeMaterials(stage), form: ravenForm() };
  built.set(stage, found);

  return found;
};

export interface Pose {
  at: T.Vector3;
  /** Where it flies, as a unit vector. */
  way: T.Vector3;
  /** Radians it leans into its turn. */
  bank: number;
  size: number;
  /** Radians its wings are raised at the shoulder and at the wrist. */
  shoulder: number;
  wrist: number;
  /** 0 spread, 1 swept back for a dive. */
  fold: number;
  /** 0 whole, 1 dissolved. */
  gone: number;
}

const side = new T.Vector3();
const over = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const matrix = new T.Matrix4();
const grown = new T.Vector3();

/** A few ravens in one draw call, posed one by one every frame. */
export const ravenMesh = (stage: Stage, count: number) => {
  const { depth, form, material } = partsFor(stage);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", form.getAttribute("position"));
  geometry.setAttribute("part", form.getAttribute("part"));
  const poses = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  poses.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("pose", poses);
  const object = new T.InstancedMesh(geometry, material, count);
  object.customDepthMaterial = depth;
  object.castShadow = true;
  object.receiveShadow = true;
  object.frustumCulled = false;

  return {
    object,
    pose: (index: number, pose: Pose) => {
      side.crossVectors(up, pose.way);

      if (side.lengthSq() < 1e-4) {
        side.set(1, 0, 0);
      }

      side.normalize().applyAxisAngle(pose.way, pose.bank);
      over.crossVectors(pose.way, side);
      matrix.makeBasis(side, over, pose.way);
      matrix.scale(grown.setScalar(pose.size)).setPosition(pose.at);
      object.setMatrixAt(index, matrix);
      poses.setXYZW(index, pose.shoulder, pose.wrist, pose.fold, pose.gone);
    },
    done: () => {
      object.instanceMatrix.needsUpdate = true;
      poses.needsUpdate = true;
    },
  };
};
