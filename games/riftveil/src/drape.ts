import * as T from "three";

const falloff = new Map([
  ["plait", 0.76],
  ["streamer", 0.53],
  ["tail1", 0.59],
  ["tail-1", 0.59],
  ["head", 0.19],
]);

export const drape = (geometry: T.BufferGeometry, name: string, hero: number) => {
  const length = falloff.get(name);

  if (length === undefined || (name === "head" && hero === 1)) {
    return;
  }

  const points = geometry.getAttribute("position");
  const finish = geometry.getAttribute("finish");
  const shift = new T.BufferAttribute(new Float32Array(points.count * 3), 3);
  const lift = new T.BufferAttribute(new Float32Array(points.count * 3), 3);

  for (let i = 0; i < points.count; i += 1) {
    if (name === "head" && finish.getX(i) !== 2) {
      continue;
    }

    const x = points.getX(i);
    const y = points.getY(i);
    const z = points.getZ(i);
    const root = name === "head" ? 0.056 : 0;
    const v = T.MathUtils.smoothstep(root - y, 0, length);
    const arc = v * v * length;
    const side = Math.sin(8 * x + z * 9);
    shift.setXYZ(i, arc * 0.26, arc * 0.035 * side, arc * 0.08 * side);
    lift.setXYZ(i, arc * 0.045 * side, arc * 0.14, -arc * 0.18);
  }

  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [shift, lift];
};

export const sway = (section: T.Group, side: number, lift: number) => {
  const [mesh] = section.children;

  if (mesh instanceof T.Mesh && mesh.morphTargetInfluences) {
    mesh.morphTargetInfluences[0] = side;
    mesh.morphTargetInfluences[1] = lift;
  }
};
