import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Stage } from "../fx/types.ts";

type Spot = readonly [x: number, y: number, z: number, radius: number];

interface Limb {
  color: string;
  flat?: number;
  sides?: number;
  glow?: number;
  fine?: number;
}

const center = new T.Vector3();
const ahead = new T.Vector3();
const right = new T.Vector3();
const above = new T.Vector3();
const tone = new T.Color();

const limb = (spots: readonly Spot[], options: Limb) => {
  const { color, fine = 3, flat = 1, glow = 0, sides = 7 } = options;
  const curve = new T.CatmullRomCurve3(spots.map(([x, y, z]) => new T.Vector3(x, y, z)));
  const rings = (spots.length - 1) * fine;
  const points: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  tone.set(color);

  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const at = t * (spots.length - 1);
    const low = Math.min(Math.floor(at), spots.length - 2);
    const radius = T.MathUtils.lerp(spots[low]?.[3] ?? 0, spots[low + 1]?.[3] ?? 0, at - low);
    curve.getPoint(t, center);
    curve.getTangent(t, ahead);
    right.crossVectors(Math.abs(ahead.y) > 0.9 ? above.set(0, 0, 1) : above.set(0, 1, 0), ahead);
    right.normalize();
    above.crossVectors(ahead, right);

    for (let j = 0; j < sides; j += 1) {
      const turn = (j / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(turn) * radius, Math.sin(turn) * radius * flat];
      points.push(
        center.x + right.x * c + above.x * s,
        center.y + right.y * c + above.y * s,
        center.z + right.z * c + above.z * s,
      );
      colors.push(tone.r, tone.g, tone.b, glow);
    }
  }

  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < sides; j += 1) {
      const a = i * sides + j;
      const b = i * sides + ((j + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(points, 3))
    .setAttribute("tint", new T.Float32BufferAttribute(colors, 4))
    .setIndex(index);
};

const both = (spots: readonly Spot[], options: Limb) =>
  [1, -1].map((side) =>
    limb(
      spots.map(([x, y, z, r]) => [x * side, y, z, r] as const),
      options,
    ),
  );

const skull = "#2f7d63";
const wet = "#0c1a1c";
const bone = "#d9c69a";
const gold = "#b98f3c";

const lock = (turn: number, long: number, color: string) => {
  const [x, y] = [Math.sin(turn), Math.cos(turn)];

  return limb(
    [
      [x * 0.24, y * 0.24, 0.16, 0.05],
      [x * 0.44, y * 0.42, -0.14, 0.12],
      [x * 0.56, y * 0.54 + 0.05, -0.14 - long * 0.5, 0.085],
      [x * 0.5, y * 0.5 + 0.16, -0.14 - long, 0.005],
    ],
    { color, flat: 0.35, sides: 5 },
  );
};

const build = () => {
  const mane = Array.from({ length: 17 }, (_, i) => {
    const turn = ((i - 8) / 8) * 2.6;
    const long = 0.75 + 0.4 * Math.abs(Math.sin(i * 2.7));

    return lock(turn, long, i % 3 === 1 ? "#2c6f5a" : wet);
  });

  const teeth = [0.72, 0.84, 0.96, 1.08].flatMap((z, i) => {
    const long = i === 2 ? 0.17 : 0.09;

    return both(
      [
        [0.13 - i * 0.008, -0.06, z, 0.028],
        [0.135 - i * 0.008, -0.06 - long, z + 0.03, 0.002],
      ],
      { color: bone, fine: 1, sides: 4 },
    );
  });

  const under = [0.66, 0.8, 0.92].flatMap((z, i) =>
    both(
      [
        [0.1 - i * 0.01, -0.3 - z * 0.13, z, 0.024],
        [0.1 - i * 0.01, -0.19 - z * 0.13 - (i === 2 ? -0.05 : 0), z + 0.01, 0.002],
      ],
      { color: bone, fine: 1, sides: 4 },
    ),
  );

  return mergeGeometries([
    limb(
      [
        [0, 0, -0.25, 0.34],
        [0, 0.08, 0.1, 0.38],
        [0, 0.1, 0.4, 0.34],
        [0, 0.06, 0.66, 0.22],
        [0, 0.03, 0.92, 0.185],
        [0, 0.06, 1.14, 0.2],
        [0, 0, 1.3, 0.09],
      ],
      { color: skull, flat: 0.74, sides: 10 },
    ),
    limb(
      [
        [0, -0.12, 0.05, 0.24],
        [0, -0.26, 0.4, 0.2],
        [0, -0.38, 0.78, 0.13],
        [0, -0.4, 1.04, 0.11],
        [0, -0.36, 1.14, 0.03],
      ],
      { color: "#256550", flat: 0.45, sides: 8 },
    ),
    limb(
      [
        [0, -0.1, 0.2, 0.17],
        [0, -0.2, 0.62, 0.11],
        [0, -0.22, 0.98, 0.07],
        [0, -0.1, 1.2, 0.01],
      ],
      { color: "#8f2f26", flat: 0.3, sides: 6 },
    ),
    ...both(
      [
        [0.1, 0.3, 0.3, 0.07],
        [0.2, 0.52, 0.02, 0.06],
        [0.33, 0.68, -0.4, 0.045],
        [0.32, 0.92, -0.82, 0.006],
      ],
      { color: bone, sides: 6 },
    ),
    ...both(
      [
        [0.27, 0.6, -0.16, 0.042],
        [0.42, 0.82, -0.24, 0.03],
        [0.46, 0.98, -0.46, 0.004],
      ],
      { color: bone, sides: 5 },
    ),
    ...both(
      [
        [0.06, 0.3, 0.74, 0.03],
        [0.19, 0.34, 0.56, 0.065],
        [0.33, 0.34, 0.3, 0.05],
        [0.45, 0.46, 0.02, 0.004],
      ],
      { color: gold, flat: 0.6, sides: 5 },
    ),
    ...both(
      [
        [0.2, 0.18, 0.64, 0.01],
        [0.235, 0.19, 0.56, 0.055],
        [0.25, 0.19, 0.47, 0.01],
      ],
      { color: "#ffd166", fine: 2, glow: 2.2, sides: 6 },
    ),
    ...both(
      [
        [0.07, 0.16, 1.04, 0.03],
        [0.11, 0.2, 1.16, 0.06],
        [0.09, 0.14, 1.26, 0.02],
      ],
      { color: gold, fine: 2, sides: 5 },
    ),
    ...both(
      [
        [0.3, -0.02, 0.22, 0.03],
        [0.48, -0.04, -0.02, 0.1],
        [0.62, 0.02, -0.34, 0.004],
      ],
      { color: skull, flat: 0.3, sides: 5 },
    ),
    limb(
      [
        [0, -0.42, 0.9, 0.06],
        [0, -0.64, 0.72, 0.08],
        [0, -0.78, 0.38, 0.004],
      ],
      { color: wet, flat: 0.5, sides: 5 },
    ),
    ...teeth,
    ...under,
    ...mane,
  ]).toNonIndexed();
};

/** The dragon's head, its neck at the origin and its nose along +z. It tears away with `gone`. */
export const dragonHead = (stage: Stage, gone: T.IUniform<number>) => {
  const material = new T.MeshStandardMaterial({
    flatShading: true,
    roughness: 0.88,
    side: T.DoubleSide,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { gone, noise: stage.uniforms.noise });

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 tint;varying vec4 vTint;varying vec3 vBone;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTint=tint;vBone=position;");

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D noise;uniform float gone;varying vec4 vTint;varying vec3 vBone;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `{
  float torn=texture2D(noise,vBone.yz*.5+vBone.x*.3).r,strand=texture2D(noise,vec2(vBone.x*2.+vBone.y*1.7,vBone.z*.35)).b;
  float hold=torn*.6+strand*.4+.16-gone*1.25;
  if(hold<0.)discard;
  diffuseColor.rgb=vTint.rgb*(.55+.75*torn+.35*strand*strand);
  diffuseColor.rgb=mix(vec3(.012,.026,.03),diffuseColor.rgb,smoothstep(.02,.16,hold));
  totalEmissiveRadiance+=vTint.rgb*vTint.a;
}`,
      );
  };

  material.customProgramCacheKey = () => "ren-head";
  const head = new T.Mesh(build(), material);
  head.castShadow = true;
  head.frustumCulled = false;
  head.matrixAutoUpdate = false;

  return head;
};
