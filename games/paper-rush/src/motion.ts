import { HALF_X, HALF_Z } from "./map.ts";
import type { Box } from "./map.ts";
import { heroes } from "./roster.ts";
import type { Actor, Input, Point } from "./roster.ts";

export const RADIUS = 0.38;

export type Spot = Pick<Point, "x" | "z">;

export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export const eye = (a: Point) => ({ x: a.x, y: a.y + 1.62, z: a.z });

export const chest = (a: Point) => ({ x: a.x, y: a.y + 1.19, z: a.z });

export const direction = (yaw: number, pitch: number) => {
  const c = Math.cos(pitch);

  return { x: -c * Math.sin(yaw), y: Math.sin(pitch), z: -c * Math.cos(yaw) };
};

const entry = (a: Spot, d: Spot, b: Box, margin: number, start: number, end: number) => {
  let near = start;
  let far = end;
  const x0 = b.minX - margin - a.x;
  const x1 = b.maxX + margin - a.x;
  const z0 = b.minZ - margin - a.z;
  const z1 = b.maxZ + margin - a.z;

  if (Math.abs(d.x) < 1e-8) {
    if (x0 > 0 || x1 < 0) {
      return Infinity;
    }
  } else {
    near = Math.max(near, (d.x > 0 ? x0 : x1) / d.x);
    far = Math.min(far, (d.x > 0 ? x1 : x0) / d.x);
  }

  if (near > far) {
    return Infinity;
  }

  if (Math.abs(d.z) < 1e-8) {
    if (z0 > 0 || z1 < 0) {
      return Infinity;
    }
  } else {
    near = Math.max(near, (d.z > 0 ? z0 : z1) / d.z);
    far = Math.min(far, (d.z > 0 ? z1 : z0) / d.z);
  }

  return near <= far ? near : Infinity;
};

export const clearPath = (a: Spot, b: Spot, boxes: Box[], margin = RADIUS) => {
  const delta = { x: b.x - a.x, z: b.z - a.z };

  return !boxes.some((box) => entry(a, delta, box, margin, 0, 1) <= 1);
};

export const blink = (a: Actor, range: number, boxes: Box[]) => {
  const ray = direction(a.yaw, 0);
  let travel = range;

  for (const box of boxes) {
    if (a.y < box.height) {
      const hit = entry(a, ray, box, RADIUS - 1e-6, 0, travel);
      travel = Math.min(travel, Math.max(0, hit - 0.001));
    }
  }

  a.x = Math.max(-HALF_X + RADIUS, Math.min(HALF_X - RADIUS, a.x + ray.x * travel));
  a.z = Math.max(-HALF_Z + RADIUS, Math.min(HALF_Z - RADIUS, a.z + ray.z * travel));
};

export const wallDistance = (origin: Point, ray: Point, limit: number, boxes: Box[]) => {
  let hit = limit;

  if (ray.y < 0) {
    hit = Math.min(hit, -origin.y / ray.y);
  }

  if (ray.x !== 0) {
    hit = Math.min(hit, (Math.sign(ray.x) * HALF_X - origin.x) / ray.x);
  }

  if (ray.z !== 0) {
    hit = Math.min(hit, (Math.sign(ray.z) * HALF_Z - origin.z) / ray.z);
  }

  for (const box of boxes) {
    let near = 0;
    let far = hit;

    if (ray.y < 0) {
      near = Math.max(0, (box.height - origin.y) / ray.y);
    } else if (ray.y > 0) {
      far = Math.min(hit, (box.height - origin.y) / ray.y);
    } else if (origin.y > box.height) {
      continue;
    }

    if (near <= far) {
      hit = Math.min(hit, entry(origin, ray, box, 0, near, far));
    }
  }

  return hit;
};

export const visible = (a: Point, b: Point, boxes: Box[]) => {
  const ray = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };

  return wallDistance(a, ray, 1, boxes) >= 1 - 1e-6;
};

const overlaps = (a: Spot, b: Box) =>
  a.x > b.minX - RADIUS && a.x < b.maxX + RADIUS && a.z > b.minZ - RADIUS && a.z < b.maxZ + RADIUS;

export const floor = (a: Spot, boxes: Box[]) => {
  let y = 0;

  for (const b of boxes) {
    if (overlaps(a, b)) {
      y = Math.max(y, b.height);
    }
  }

  return y;
};

const slide = (a: Actor, dx: number, dz: number, boxes: Box[]) => {
  a.x = Math.max(-HALF_X + RADIUS, Math.min(HALF_X - RADIUS, a.x + dx));

  for (const b of boxes) {
    if (a.y < b.height && overlaps(a, b)) {
      a.x = dx > 0 ? b.minX - RADIUS : b.maxX + RADIUS;
    }
  }

  a.z = Math.max(-HALF_Z + RADIUS, Math.min(HALF_Z - RADIUS, a.z + dz));

  for (const b of boxes) {
    if (a.y < b.height && overlaps(a, b)) {
      a.z = dz > 0 ? b.minZ - RADIUS : b.maxZ + RADIUS;
    }
  }
};

const giveSpace = (a: Actor, actors: Actor[], boxes: Box[]) => {
  for (let i = actors.length - 1; i >= 0; i -= 1) {
    const b = actors[i];

    if (!b || a === b || b.hp <= 0 || Math.abs(a.y - b.y) > 1.6) {
      continue;
    }

    const d = distance(a, b);
    const gap = (b.id === 0 ? 1.05 : 0.83) - d;

    if (gap <= 0) {
      continue;
    }

    if (d < 1e-6) {
      slide(a, gap, 0, boxes);
    } else {
      slide(a, ((a.x - b.x) * gap) / d, ((a.z - b.z) * gap) / d, boxes);
    }
  }
};

export const move = (a: Actor, input: Input, dt: number, actors: Actor[], boxes: Box[]) => {
  const c = Math.cos(a.yaw);
  const s = Math.sin(a.yaw);
  const norm = Math.max(1, Math.hypot(input.right, input.forward));
  const modifier = (a.haste > 0 ? 1.45 : 1) * (a.slow > 0 ? 0.5 : 1);
  const run = (heroes[a.hero].speed * (a.id === 0 ? 1 : 0.82) * modifier) / norm;
  const blend = 1 - Math.exp(-(a.grounded ? 24 : 10) * dt);

  if (a.dash <= 0) {
    a.vx += ((input.right * c - input.forward * s) * run - a.vx) * blend;
    a.vz += ((-input.right * s - input.forward * c) * run - a.vz) * blend;
  }

  slide(a, (a.vx + a.pushX) * dt, (a.vz + a.pushZ) * dt, boxes);

  if (a.id !== 0) {
    giveSpace(a, actors, boxes);
  }

  a.pushX *= Math.exp(-5 * dt);
  a.pushZ *= Math.exp(-5 * dt);

  if (a.dash > 0) {
    a.dash = Math.max(0, a.dash - dt);

    if (a.dash < 1e-6) {
      a.dash = 0;
      a.vx *= 0.2;
      a.vz *= 0.2;
    }
  }

  a.vy -= 22 * dt;
  const ground = floor(a, boxes);
  a.y = Math.max(ground, a.y + a.vy * dt);
  a.grounded = a.y <= ground;

  if (a.grounded) {
    a.vy = 0;
  }
};
