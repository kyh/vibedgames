export const arenaRadius = 14;
export const jumpTime = 0.64;
export const jumpHeight = (remaining: number) => 1.68 * Math.sin((Math.PI * remaining) / jumpTime);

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
