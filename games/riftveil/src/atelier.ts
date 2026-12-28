import { glove, fitPalm } from "./gloves.ts";
import { portrait, sculpt, fringeOffset } from "./portrait.ts";
import * as T from "three";
import { asset } from "./asset.ts";

const loader = new T.TextureLoader();

const atlas = async (name: string) => {
  const map = await loader.loadAsync(asset(name));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;

  return map;
};

const read = async () => {
  const response = await fetch(asset("vanguard.bin"));

  if (!response.ok) {
    throw new Error("Missing fighter meshes");
  }

  return await response.arrayBuffer();
};

const [file, maps] = await Promise.all([
  read(),
  Promise.all(["figure.png", "reverse.png", "expressions.png"].map(atlas)),
]);

const cache = new Map<string, T.BufferGeometry>();

export const mount = (
  parent: T.Object3D,
  name: string,
  make: () => T.BufferGeometry,
  material: T.Material,
) => {
  let geometry = cache.get(name);

  if (!geometry) {
    geometry = make();
    cache.set(name, geometry);
  }

  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  parent.add(mesh);

  return mesh;
};

const materials = Array.from({ length: 6 }, (_, hero) => maps.map((map) => portrait(hero, map)));
const meshes: T.BufferGeometry[] = [];
let offset = 0;

while (offset < file.byteLength) {
  const meta = new DataView(file, offset);
  const count = meta.getUint32(0, true);
  const g = new T.BufferGeometry();
  let indices = 0;

  for (let i = 0; i < 3; i += 1) {
    const size = meta.getUint32(4 + i * 4, true);
    g.addGroup(indices, size, i);
    indices += size;
  }

  offset += 16;
  const data = new DataView(file, offset, count * 20);
  const positions = [];
  const uv = [];
  const colors = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const covered = [];

  for (let i = 0; i < count; i += 1) {
    const j = i * 20;
    const x = data.getInt16(j, true) / 10_000;
    const y = data.getInt16(j + 2, true) / 10_000;
    const z = data.getInt16(j + 4, true) / 10_000;
    positions.push(
      ...fitPalm(
        meshes.length,
        data.getUint8(j + 10),
        x + fringeOffset(meshes.length, x, y, z),
        y,
        sculpt(meshes.length, x, y, z),
      ),
    );
    const shrink = 0.53 * T.MathUtils.smoothstep(y, 1.59, 1.73);
    covered.push(-shrink * x, shrink * (1.74 - y), -shrink * z);
    uv.push(data.getUint16(j + 6, true) / 65_535, data.getUint16(j + 8, true) / 65_535);

    for (let k = 0; k < 4; k += 1) {
      joints.push(data.getUint8(j + 10 + k));
      weights.push(data.getUint8(j + 14 + k) / 255);
    }

    const hand = 1 - T.MathUtils.smoothstep(y, 0.9, 1.01);

    if (hand > 0) {
      const start = i * 4;

      for (let k = start; k < start + 4; k += 1) {
        const bone = joints[k];

        if (bone !== 4 && bone !== 9) {
          continue;
        }

        const index = bone === 4 ? 13 : 14;
        const slot = weights.indexOf(0, start);

        if (slot >= start && slot < start + 4) {
          const weight = weights[k] ?? 0;
          joints[slot] = index;
          weights[slot] = weight * hand;
          weights[k] = weight * (1 - hand);
        } else if (hand > 0.5) {
          joints[k] = index;
        }
      }
    }

    const tone = data.getUint16(j + 18, true) / 65_535;
    colors.push(tone, tone, tone);
  }

  offset += count * 20;
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("skinIndex", new T.Uint8BufferAttribute(joints, 4));
  g.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  g.setIndex(new T.BufferAttribute(new Uint16Array(file, offset, indices), 1));
  g.computeVertexNormals();

  if (meshes.length === 1) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new T.Float32BufferAttribute(covered, 3)];
  }

  meshes.push(g);
  offset += indices * 2;
}

export const skin = (hero: number, bones: T.Bone[]) => {
  const geo = meshes[hero];

  const paints = materials[hero];

  if (!geo || !paints) {
    throw new Error("Unknown fighter");
  }

  for (const index of [13, 14]) {
    const wrist = bones[index];

    if (wrist) {
      glove(hero, wrist, index === 14);
    }
  }

  const mesh = new T.SkinnedMesh(geo, paints);
  mesh.normalizeSkinWeights();
  bones[0]?.updateWorldMatrix(true, true);
  mesh.bind(new T.Skeleton(bones));
  mesh.frustumCulled = false;

  return mesh;
};
