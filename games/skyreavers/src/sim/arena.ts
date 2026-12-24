import * as THREE from "three";

import { TAU, UP } from "../core/math.ts";

export const GUN_BASES = [
  [-311, 54, 32],
  [304, 111, -99],
  [4, 49, -438],
] as const;

export const ARENA_RADIUS = 681;
export const ARENA_SOFT = 626;
export const CEILING = 253;
export const FLOOR = -110;

export interface Column {
  x: number;
  z: number;
  bottom: number;
  top: number;
  r: number;
}

const DERRICK = { x: 26.4, z: -14.4 } as const;

const DERRICK_BANDS = [
  [-15, 12, 16],
  [12, 38, 10],
  [38, 45, 8],
] as const;

export const COLUMNS: readonly Column[] = GUN_BASES.flatMap(([x, y, z], j) => {
  const a = (TAU * j) / 3;
  const dx = x + DERRICK.x * Math.cos(a) + DERRICK.z * Math.sin(a);
  const dz = z - DERRICK.x * Math.sin(a) + DERRICK.z * Math.cos(a);

  return [
    { bottom: y - 55, r: 54, top: y - 15, x, z },
    { bottom: y - 102, r: 60, top: y - 55, x, z },
    { bottom: y - 126, r: 46, top: y - 102, x, z },
    { bottom: y - 148, r: 30, top: y - 126, x, z },
    ...DERRICK_BANDS.map(([lo, hi, r]) => ({ bottom: y + lo, r, top: y + hi, x: dx, z: dz })),
  ];
});

export const CLIFFS = GUN_BASES.map(([x, y, z]) => ({ x, y: y - 13, z }));

export const MINE_SPOTS = GUN_BASES.flatMap(([x, y, z], j) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = ((i + j * 0.173) * TAU) / 6;
    const r = 86 + 15 * (i % 2);

    return new THREE.Vector3(x + Math.cos(a) * r, y - 15 + 19 * (i % 3), z + Math.sin(a) * r);
  }),
);

export const closestCover = (a: THREE.Vector3, b: THREE.Vector3, pad = 0) => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const vz = b.z - a.z;
  const q = vx * vx + vz * vz;
  let best = 1.001;
  let found: Column | null = null;

  for (const c of COLUMNS) {
    if (Math.max(a.y, b.y) < c.bottom - pad || Math.min(a.y, b.y) > c.top + pad) {
      continue;
    }

    const x = a.x - c.x;
    const z = a.z - c.z;
    const r = c.r + pad;

    if (Math.abs(x) > r + Math.abs(vx) || Math.abs(z) > r + Math.abs(vz)) {
      continue;
    }

    const m = x * vx + z * vz;
    const d = x * x + z * z - r * r;
    let enter = 0;
    let leave = 1;

    if (q < 1e-7) {
      if (d > 0) {
        continue;
      }
    } else {
      const det = m * m - q * d;

      if (det < 0) {
        continue;
      }

      const dr = Math.sqrt(det);
      enter = Math.max(enter, (-m - dr) / q);
      leave = Math.min(leave, (-m + dr) / q);
    }

    if (Math.abs(vy) > 1e-7) {
      const t0 = (c.bottom - pad - a.y) / vy;
      const t1 = (c.top + pad - a.y) / vy;
      enter = Math.max(enter, Math.min(t0, t1));
      leave = Math.min(leave, Math.max(t0, t1));
    }

    if (enter <= leave && enter < best) {
      found = c;
      best = enter;
    }
  }

  return found ? { c: found, t: best } : null;
};

export interface Hull {
  visible: boolean;
  pos: THREE.Vector3;
  yaw: number;
}

export const hullSpace = (hull: Hull, point: THREE.Vector3) => {
  const d = point.clone().sub(hull.pos).applyAxisAngle(UP, -hull.yaw);

  return d.set(d.x / 88, (d.y + 1) / 32, d.z / 30.4);
};

const KEEL = { bottom: -34.7, top: -21.8, x: 52.2, z: 12.2 } as const;

const keelContact = (local: THREE.Vector3, r: number) => {
  const sx = KEEL.x + r - Math.abs(local.x);
  const sz = KEEL.z + r - Math.abs(local.z);
  const sy = local.y - (KEEL.bottom - r);

  if (sx <= 0 || sz <= 0 || sy <= 0 || local.y > KEEL.top) {
    return null;
  }

  const depth = Math.min(sx, sz, sy);

  if (depth === sy) {
    return { depth, n: new THREE.Vector3(0, -1, 0) };
  }

  return depth === sz
    ? { depth, n: new THREE.Vector3(0, 0, Math.sign(local.z) || 1) }
    : { depth, n: new THREE.Vector3(Math.sign(local.x) || 1, 0, 0) };
};

export const surfaceContact = (p: THREE.Vector3, r: number, hull: Hull | null) => {
  let depth = 0;
  let normal: THREE.Vector3 | null = null;

  for (const c of COLUMNS) {
    if (p.y + r < c.bottom || p.y - r > c.top) {
      continue;
    }

    const dx = p.x - c.x;
    const dz = p.z - c.z;

    if (dx * dx + dz * dz > (c.r + r) ** 2) {
      continue;
    }

    const d = Math.hypot(dx, dz);
    const side = c.r + r - d;
    const above = c.top + r - p.y;
    const below = p.y - c.bottom + r;
    const h = Math.min(side, above, below);

    if (h <= depth) {
      continue;
    }

    depth = h;
    normal = new THREE.Vector3(1, 0, 0);

    if (h === above) {
      normal.set(0, 1, 0);
    } else if (h === below) {
      normal.set(0, -1, 0);
    } else if (d > 0.001) {
      normal.set(dx / d, 0, dz / d);
    }
  }

  if (hull?.visible === true) {
    const local = p.clone().sub(hull.pos).applyAxisAngle(UP, -hull.yaw);
    const rx = 88 + r;
    const ry = 32 + r;
    const rz = 30.4 + r;
    local.y += 1;
    const len = Math.hypot(local.x / rx, local.y / ry, local.z / rz);

    if (len < 1) {
      normal = local
        .clone()
        .divide(new THREE.Vector3(rx * rx, ry * ry, rz * rz))
        .normalize();

      if (!normal.lengthSq()) {
        normal.set(0, 1, 0);
      }

      depth = Math.max(1, (1 - len) * ry);
      normal.applyAxisAngle(UP, hull.yaw);
    }

    const keel = keelContact(local.setY(local.y - 1), r);

    if (keel && keel.depth > depth) {
      ({ depth } = keel);
      normal = keel.n.applyAxisAngle(UP, hull.yaw);
    }
  }

  return depth && normal ? { depth, n: normal } : null;
};
