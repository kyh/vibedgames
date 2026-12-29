export const arenaRadius = 14;
export const jumpTime = 0.64;

export const jumpHeight = (remaining: number, start = 0) => {
  const t = remaining / jumpTime;

  return 1.68 * Math.sin(Math.PI * t) + start * t * t * (3 - 2 * t);
};

export const cover = Array.from({ length: 8 }, (_, i) => {
  const angle = ((i + 0.5) * Math.PI) / 4;
  const crystal = i % 2 === 1;
  const distance = crystal ? 5.4 : 8.1;

  return {
    x: distance * Math.sin(angle),
    z: distance * Math.cos(angle),
    radius: crystal ? 0.93 : 1.1,
    crystal,
  };
});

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
