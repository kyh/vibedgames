import { writeFileSync } from "node:fs";
import * as T from "three";
import { air } from "./air.ts";
import { randomFrom } from "./random.ts";
import { ruins } from "./ruins.ts";

const { cos, sin, sqrt, PI, max, min, round } = Math;
const rays = 72;
const reach = 11;

const geometry = ruins();
const position = geometry.getAttribute("position").array;
const normal = geometry.getAttribute("normal").array;
const index = geometry.getIndex()?.array ?? [];
const triangles = index.length / 3;

const floorAt = 0;
const order = new Uint32Array(triangles).map((_, i) => i);
const centres = new Float32Array(triangles * 3);

const corner = (t: number, k: number, axis: number) =>
  position[(index[t * 3 + k] ?? 0) * 3 + axis] ?? 0;

for (let t = 0; t < triangles; t += 1) {
  for (let axis = 0; axis < 3; axis += 1) {
    centres[t * 3 + axis] = (corner(t, 0, axis) + corner(t, 1, axis) + corner(t, 2, axis)) / 3;
  }
}

const boxes: number[] = [];
const links: number[] = [];

const split = (from: number, to: number) => {
  const node = links.length / 2;
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];

  for (let i = from; i < to; i += 1) {
    for (let k = 0; k < 3; k += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const x = corner(order[i] ?? 0, k, axis);
        low[axis] = min(low[axis] ?? x, x);
        high[axis] = max(high[axis] ?? x, x);
      }
    }
  }

  boxes.push(...low, ...high);
  links.push(from, to);

  if (to - from <= 6) {
    links[node * 2] = -from - 1;

    return node;
  }

  const size = low.map((x, axis) => (high[axis] ?? x) - x);
  const axis = size.indexOf(max(...size));
  order
    .subarray(from, to)
    .sort((a, b) => (centres[a * 3 + axis] ?? 0) - (centres[b * 3 + axis] ?? 0));
  const middle = Math.floor((from + to) / 2);
  const left = split(from, middle);
  const right = split(middle, to);
  links[node * 2] = left;
  links[node * 2 + 1] = right;

  return node;
};

split(0, triangles);

const box = Float64Array.from(boxes);
const link = Int32Array.from(links);
const stack = new Int32Array(128);

type Ray = readonly [number, number, number, number, number, number];

const enters = (node: number, [ox, oy, oz, dx, dy, dz]: Ray, far: number) => {
  const b = node * 6;
  const x0 = ((box[b] ?? 0) - ox) / dx;
  const x1 = ((box[b + 3] ?? 0) - ox) / dx;
  const y0 = ((box[b + 1] ?? 0) - oy) / dy;
  const y1 = ((box[b + 4] ?? 0) - oy) / dy;
  const z0 = ((box[b + 2] ?? 0) - oz) / dz;
  const z1 = ((box[b + 5] ?? 0) - oz) / dz;

  return (
    max(min(x0, x1), min(y0, y1), min(z0, z1), 0) <= min(max(x0, x1), max(y0, y1), max(z0, z1), far)
  );
};

const struck = (t: number, [ox, oy, oz, dx, dy, dz]: Ray, far: number) => {
  const ax = corner(t, 0, 0);
  const ay = corner(t, 0, 1);
  const az = corner(t, 0, 2);
  const e1x = corner(t, 1, 0) - ax;
  const e1y = corner(t, 1, 1) - ay;
  const e1z = corner(t, 1, 2) - az;
  const e2x = corner(t, 2, 0) - ax;
  const e2y = corner(t, 2, 1) - ay;
  const e2z = corner(t, 2, 2) - az;
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;

  if (Math.abs(det) < 1e-12) {
    return far;
  }

  const sx = ox - ax;
  const sy = oy - ay;
  const sz = oz - az;
  const u = (sx * px + sy * py + sz * pz) / det;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) / det;
  const s = (e2x * qx + e2y * qy + e2z * qz) / det;

  return u >= 0 && v >= 0 && u + v <= 1 && s > 0 ? min(s, far) : far;
};

const cast = (o: readonly number[], d: readonly number[], far: number) => {
  const ray: Ray = [o[0] ?? 0, o[1] ?? 0, o[2] ?? 0, d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
  let best = ray[4] < 0 ? min(far, max(0, (floorAt - ray[1]) / ray[4])) : far;
  let top = 1;
  stack[0] = 0;

  while (top > 0) {
    top -= 1;
    const node = stack[top] ?? 0;

    if (!enters(node, ray, best)) {
      continue;
    }

    const a = link[node * 2] ?? 0;
    const b = link[node * 2 + 1] ?? 0;

    if (a >= 0) {
      stack[top] = a;
      stack[top + 1] = b;
      top += 2;
      continue;
    }

    for (let i = -a - 1; i < b; i += 1) {
      best = struck(order[i] ?? 0, ray, best);
    }
  }

  return best;
};

const count = position.length / 3;
const shade = new Uint8Array(count * 2);
const random = randomFrom(3);
const sun = air().toSun.value;

for (let i = 0; i < count; i += 1) {
  const n = [0, 1, 2].map((axis) => normal[i * 3 + axis] ?? 0);
  const [nx = 0, ny = 0, nz = 0] = n;
  const o = [0, 1, 2].map((axis) => (position[i * 3 + axis] ?? 0) + (n[axis] ?? 0) * 0.035);
  const t = Math.abs(nx) > 0.7 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0);
  const a = new T.Vector3(nx, ny, nz).cross(t).normalize();
  const b = new T.Vector3(nx, ny, nz).cross(a);
  let open = 0;
  const spin = random();

  for (let k = 0; k < rays; k += 1) {
    const r = sqrt((k + 0.5) / rays);
    const angle = (k * 0.618 + spin) * 2 * PI;
    const x = r * cos(angle);
    const y = r * sin(angle);
    const z = sqrt(1 - r * r);
    const d = [a.x * x + b.x * y + nx * z, a.y * x + b.y * y + ny * z, a.z * x + b.z * y + nz * z];
    const hit = cast(o, d, reach);
    open += min(1, hit / reach) ** 0.75;
  }

  let lit = 0;

  for (let k = 0; k < 4; k += 1) {
    const d = [sun.x, sun.y, sun.z].map((x) => x + (random() - 0.5) * 0.05);
    lit += cast(o, d, 120) >= 120 ? 0.25 : 0;
  }

  shade[i * 2] = round(255 * (open / rays));
  shade[i * 2 + 1] = round(255 * lit);
}

writeFileSync(new URL("../../public/shade.bin", import.meta.url), shade);

console.log(`${count} vertices, ${triangles} triangles, ${shade.length} bytes`);
