export const arenaRadius = 22;
export const jumpTime = 0.64;

/** Seconds a jump takes from its highest point to the floor. The rise is longer, so it lands hard. */
export const fallTime = 0.24;

export const jumpHeight = (remaining: number, start = 0) => {
  const t = remaining / jumpTime;
  const left = remaining - fallTime;
  const u = left < 0 ? left / fallTime : left / (jumpTime - fallTime);

  return 1.68 * (1 - u * u) + start * t * t * (3 - 2 * t);
};

export interface Aloft {
  air: number;
  airStart: number;
  hop: number;
  hopTime: number;
  hopApex: number;
}

/** Height off the floor: a jump, or the arc of a leap or a heavy blow, whichever is higher. */
export const altitude = ({ air, airStart, hop, hopTime, hopApex }: Aloft) => {
  const u = hopTime > 0 ? hop / hopTime : 0;

  return Math.max(jumpHeight(air, airStart), 4 * hopApex * u * (1 - u));
};

const place = (distance: number, degrees: number, radius: number, crystal = false) => {
  const angle = (degrees * Math.PI) / 180;

  return { x: distance * Math.sin(angle), z: distance * Math.cos(angle), radius, crystal };
};

const quarters = [0, 90, 180, 270];

/**
 * The Heart, its four shards, then one court per quarter: two gateposts that face the Heart and an
 * outpost behind them. Every quarter turn is the same ground, so no seat starts better off.
 */
export const cover = [
  place(0, 0, 1.3, true),
  ...quarters.map((turn) => place(4.9, turn + 45, 0.95, true)),
  ...quarters.flatMap((turn) => [
    place(13.6, turn + 29.5, 1.25),
    place(13.6, turn + 60.5, 1.25),
    place(18.2, turn + 68, 1.1),
  ]),
];

interface Point {
  x: number;
  z: number;
}

export const obstruction = (a: Point, b: Point, health: readonly number[], margin = 0) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = dx * dx + dz * dz;
  let first = Infinity;
  let index = -1;

  for (const [i, c] of cover.entries()) {
    if (health[i] === 0) {
      continue;
    }

    const t = d ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / d)) : 0;

    if (t < first && Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < c.radius + margin) {
      first = t;
      index = i;
    }
  }

  return index;
};

export const resolveCover = (a: Point, health: readonly number[]) => {
  for (const [i, c] of cover.entries()) {
    if (health[i] === 0) {
      continue;
    }

    const x = a.x - c.x;
    const z = a.z - c.z;
    const distance = Math.hypot(x, z);
    const limit = c.radius + 0.45;

    if (distance < limit) {
      a.x = c.x + (distance ? x / distance : 1) * limit;
      a.z = c.z + (distance ? z / distance : 0) * limit;
    }
  }
};

export const moveWithCover = (a: Point, dx: number, dz: number, health: readonly number[]) => {
  let x = dx;
  let z = dz;

  for (let pass = 0; pass < 3; pass += 1) {
    const end = { x: a.x + x, z: a.z + z };
    const wall = cover[obstruction(a, end, health, 0.45 - 1e-7)];

    if (!wall) {
      a.x = end.x;
      a.z = end.z;
      break;
    }

    const sx = a.x - wall.x;
    const sz = a.z - wall.z;
    const r = wall.radius + 0.45;
    const speed2 = x * x + z * z;
    const dot = sx * x + sz * z;
    const disc = dot * dot - speed2 * (sx * sx + sz * sz - r * r);

    if (speed2 === 0) {
      break;
    }

    const t = Math.max(0, Math.min(1, (-dot - Math.sqrt(Math.max(0, disc))) / speed2));
    a.x += x * t;
    a.z += z * t;
    const nx = (a.x - wall.x) / r;
    const nz = (a.z - wall.z) / r;
    const inward = Math.min(0, x * nx + z * nz);
    x = (x - nx * inward) * (1 - t);
    z = (z - nz * inward) * (1 - t);
  }

  resolveCover(a, health);
};
