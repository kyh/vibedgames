import * as T from "three";

const SECTIONS = [
  [0, 0.001, 0.001],
  [0.08, 0.029, 0.006],
  [0.2, 0.043, 0.009],
  [0.5, 0.047, 0.012],
  [0.66, 0.053, 0.014],
  [0.74, 0.036, 0.016],
] as const;

const PARTS = { blade: 0, grip: 2, guard: 1 };

type Corner = readonly [x: number, y: number, z: number];

const around: (end: Corner, turn?: number) => Corner = ([wide, y], turn = 0) => [
  Math.cos(turn) * wide,
  y,
  Math.sin(turn) * wide,
];

/**
 * A great sword one metre long: x across, y from the tip to the pommel, z its thickness. `part` tells
 * blade, guard and grip apart, and how far across the blade a corner is.
 */
export const swordForm = () => {
  const points: number[] = [];
  const parts: number[] = [];

  const face = (part: number, across: (x: number) => number, ...corners: readonly Corner[]) => {
    for (let i = 2; i < corners.length; i += 1) {
      for (const corner of [corners[0], corners[i - 1], corners[i]]) {
        if (corner) {
          points.push(...corner);
          parts.push(part, across(corner[0]));
        }
      }
    }
  };

  const rod = (from: Corner, to: Corner, part: number) => {
    for (let i = 0; i < 6; i += 1) {
      const [a, b] = [i, i + 1].map((k) => (k / 6) * Math.PI * 2);
      face(part, () => 0, around(from, a), around(from, b), around(to, b), around(to, a));
    }
  };

  for (let i = 1; i < SECTIONS.length; i += 1) {
    const [y0, w0, h0] = SECTIONS[i - 1] ?? SECTIONS[0];
    const [y1, w1, h1] = SECTIONS[i] ?? SECTIONS[0];

    for (const side of [-1, 1]) {
      for (const flat of [-1, 1]) {
        face(
          PARTS.blade,
          (x) => (Math.abs(x) < 0.0005 ? 0 : Math.sign(x)),
          [side * w0, y0, 0],
          [0, y0, flat * h0],
          [0, y1, flat * h1],
          [side * w1, y1, 0],
        );
      }
    }
  }

  for (const side of [-1, 1]) {
    const wing: (flat: number) => Corner[] = (flat) => [
      [0, 0.745, flat * 0.026],
      [side * 0.08, 0.755, flat * 0.014],
      [side * 0.165, 0.7, flat * 0.003],
      [side * 0.12, 0.768, flat * 0.01],
      [0, 0.79, flat * 0.026],
    ];

    const front = wing(1);
    const back = wing(-1);
    face(PARTS.guard, () => 0, ...front);
    face(PARTS.guard, () => 0, ...back);

    for (let i = 0; i < front.length; i += 1) {
      const next = (i + 1) % front.length;
      const edge = [front[i], front[next], back[next], back[i]].filter((one) => one !== undefined);
      face(PARTS.guard, () => 0, ...edge);
    }
  }

  rod([0.013, 0.79, 0], [0.011, 0.94, 0], PARTS.grip);
  rod([0.012, 0.935, 0], [0.027, 0.965, 0], PARTS.guard);
  rod([0.027, 0.965, 0], [0.002, 1, 0], PARTS.guard);

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(points, 3))
    .setAttribute("part", new T.Float32BufferAttribute(parts, 2));
};

/** GLSL: polished metal without an environment map. It mirrors a sky, a horizon and the floor. */
export const STEEL = `
uniform sampler2D noise;
uniform vec3 sun,sunlight,sky;
vec3 steel(vec3 tone,vec3 normal_,vec3 eye,float brushed,out vec3 shine){
  vec3 facing=normalize(normal_+vec3(brushed*.16,brushed*.1,0.));
  vec3 to=inverseTransformDirection(reflect(-eye,facing),viewMatrix);
  vec3 above=mix(vec3(.74,.72,.7),sky*1.15,ramp(0.,.75,to.y));
  // Broken walls stand between the horizon and the sky, so a face is never one flat tone.
  float far=texture2D(noise,vec2(atan(to.z,to.x)*.32,to.y*.35+.2)).r;
  above*=.32+1.35*ramp(.36,.66,far);
  vec3 seen=mix(vec3(.13,.11,.11),above,ramp(-.22,.1,to.y+brushed*.12));
  float rim=raise(1.-clamp(dot(facing,eye),0.,1.),3.);
  shine=seen*tone*.62+sky*rim*.3+sunlight*raise(max(dot(to,sun),0.),26.)*1.1;
  return tone*.16;
}
`;
