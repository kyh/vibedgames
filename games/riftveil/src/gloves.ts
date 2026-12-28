import * as T from "three";

const centers = [
  [-282, 48, 255, 50],
  [-276, 41, 273, 51],
  [-255, 49, 241, 50],
  [-276, 54, 253, 46],
  [-288, 48, 262, 59],
  [-252, 49, 266, 44],
] as const;

const cache = new Map<number, T.BufferGeometry>();

const leather = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.47,
  metalness: 0.12,
  emissive: 0x0e_0b_15,
});

const make = (hero: number, right: boolean) => {
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const dye = new T.Color(
    [0x37_33_42, 0x38_1b_26, 0x57_59_79, 0x43_25_30, 0x18_24_33, 0x37_19_39][hero] ?? 0x33_28_48,
  );

  const trim = new T.Color(hero === 2 || hero === 5 ? 0xad_c9_e8 : 0xd8_a1_55);
  const sign = right ? 1 : -1;

  const ring = (
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    color: T.Color,
    join: boolean,
  ) => {
    const start = vertices.length / 3;

    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      vertices.push(
        (x + Math.cos(angle) * w) * 0.001,
        y * 0.001,
        (z + Math.sin(angle) * d) * 0.001,
      );
      colors.push(color.r, color.g, color.b);

      if (join) {
        const a = start + i;
        const b = start + ((i + 1) % 8);
        indices.push(a - 8, b - 8, a, b - 8, b, a);
      }
    }
  };

  ring(0, 12, 0, 23, 28, dye, false);
  ring(0, -5, 0, 30, 34, dye, true);
  ring(0, -10, 0, 32, 37, trim, true);
  ring(0, -14, 0, 32, 37, trim, true);
  ring(0, -17, 0, 31, 37, dye, true);
  ring(0, -48, 0, 25, 41, dye, true);
  ring(-sign * 4, -67, 0, 17, 40, dye, true);
  ring(-sign * 6, -73, 0, 1, 1, dye, true);

  for (let i = 0; i < 5; i += 1) {
    const thumb = i === 4;
    const length = [48, 57, 65, 61, 52][i] ?? 54;
    const width = thumb ? 12 : 9;

    for (let j = 0; j <= 9; j += 1) {
      const t = j / 9;
      const bend = thumb ? 22 + 17 * Math.sin(t * 2.5) : 4 + 3 * t + (29 - 6 * i) * t * t;
      const z = thumb ? 16 + 25 * Math.sin(t * 1.91) : (i - 1.5) * (19 + t * 4);
      const y = (thumb ? -29 : -61) - length * (t - 0.14 * t * t);
      const tip = j === 9 ? 0.04 : 0.62;
      const radius = width * (j >= 8 ? tip : 1 - 0.18 * t);
      ring(-sign * bend, y, z, radius, radius, j === 4 && i === 2 ? trim : dye, j > 0);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
};

export const fitPalm = (hero: number, bone: number, x: number, y: number, z: number) => {
  if ((bone !== 4 && bone !== 9) || y >= 0.969) {
    return [x, y, z];
  }

  const center = centers[hero] ?? centers[0];
  const cx = (bone === 9 ? center[2] : center[0]) * 0.001;
  const cz = (bone === 9 ? center[3] : center[1]) * 0.001;
  const t = T.MathUtils.smoothstep(y, 0.874, 0.969);

  return [cx + (x - cx) * t, Math.max(y, 0.891), cz + (z - cz) * t];
};

export const glove = (hero: number, wrist: T.Bone, right: boolean) => {
  const key = hero * 2 + Number(right);
  let geometry = cache.get(key);

  if (!geometry) {
    geometry = make(hero, right);
    cache.set(key, geometry);
  }

  const center = centers[hero] ?? centers[0];
  const hand = new T.Mesh(geometry, leather);
  const x = right ? center[2] - 271 : center[0] + 271;
  const z = right ? center[3] : center[1];
  hand.position.set(x * 0.001, -0.001, (z - 22) * 0.001);
  wrist.add(hand);
};
