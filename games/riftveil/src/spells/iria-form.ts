import * as T from "three";

interface Face {
  points: T.Vector3[];
  seams: boolean[];
  inside: boolean;
}

interface Plane {
  way: T.Vector3;
  far: number;
}

const sides = 7;
const foot = -0.14;

const dice = (seed: number) => {
  let state = seed;

  return () => {
    state = (state * 16_807) % 2_147_483_647;

    return state / 2_147_483_647;
  };
};

const capOf = (points: readonly T.Vector3[], way: T.Vector3, broken: boolean) => {
  const middle = new T.Vector3();

  for (const point of points) {
    middle.addScaledVector(point, 1 / points.length);
  }

  const x = new T.Vector3(way.y, way.z, way.x).cross(way).normalize();
  const y = new T.Vector3().crossVectors(way, x);

  const turn = (point: T.Vector3) => {
    const out = point.clone().sub(middle);

    return Math.atan2(out.dot(y), out.dot(x));
  };

  const ordered = points.toSorted((a, b) => turn(a) - turn(b));
  const own = ordered.filter((point, i) => point.distanceTo(ordered[i - 1] ?? middle) > 1e-4);

  return { inside: broken, points: own, seams: own.map(() => broken) } satisfies Face;
};

const clip = (faces: readonly Face[], { far, way }: Plane, broken: boolean) => {
  const opened: T.Vector3[] = [];

  const left = faces.flatMap((face) => {
    const points: T.Vector3[] = [];
    const seams: boolean[] = [];

    for (const [i, a] of face.points.entries()) {
      const b = face.points[(i + 1) % face.points.length] ?? a;
      const seam = face.seams[i] ?? false;
      const [da, db] = [a.dot(way) - far, b.dot(way) - far];

      if (da <= 0) {
        points.push(a);
        seams.push(seam);
      }

      if (da <= 0 !== db <= 0) {
        const cross = a.clone().lerp(b, da / (da - db));
        opened.push(cross);
        points.push(cross);
        seams.push(da <= 0 ? broken : seam);
      }
    }

    return points.length > 2 ? [{ inside: face.inside, points, seams }] : [];
  });

  if (opened.length > 2) {
    left.push(capOf(opened, way, broken));
  }

  return left;
};

const box = () => {
  const walls: Plane[] = [];
  const size = 2;

  for (const axis of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      walls.push({ far: size, way: new T.Vector3().setComponent(axis, side) });
    }
  }

  return walls.map(({ way }) => {
    const points: T.Vector3[] = [];

    for (const x of [-size, size]) {
      for (const y of [-size, size]) {
        for (const z of [-size, size]) {
          const corner = new T.Vector3(x, y, z);

          if (corner.dot(way) > 0) {
            points.push(corner);
          }
        }
      }
    }

    return capOf(points, way, false);
  });
};

const around = (turn: number, rise: number) =>
  new T.Vector3(Math.cos(turn), rise, Math.sin(turn)).normalize();

const hull = (random: () => number) => {
  let faces = box();

  faces = clip(faces, { far: -foot, way: new T.Vector3(0, -1, 0) }, false);
  faces = clip(faces, { far: 0.985, way: new T.Vector3(0.12, 1, -0.08).normalize() }, false);

  for (let i = 0; i < sides; i += 1) {
    const turn = ((i + (random() - 0.5) * 0.55) / sides) * Math.PI * 2;
    faces = clip(faces, { far: 0.78 + random() * 0.2, way: around(turn, random() * 0.2) }, false);
  }

  for (let i = 0; i < 3; i += 1) {
    const way = around(i * 2.2 + random(), 0.8 + random() * 0.9);
    const shoulder = new T.Vector3(way.x, 0, way.z).normalize().multiplyScalar(0.66);
    shoulder.y = 0.8 + random() * 0.14;
    faces = clip(faces, { far: shoulder.dot(way), way }, false);
  }

  return faces;
};

/**
 * A block of ice one unit tall and about two across, already broken into the pieces it will fall
 * into. `cell` is the middle of the piece. `edge` holds the distance to the nearest edge, 1 where
 * that edge is a crack, and 1 on a face that is hidden until the block breaks.
 */
export const brokenBlock = (cells: number) => {
  const random = dice(4211);
  const whole = hull(random);

  const seeds = Array.from({ length: cells }, (_, i) => {
    const turn = i * 2.4 + random();
    const out = 0.25 + 0.4 * random();

    return new T.Vector3(
      Math.cos(turn) * out,
      (i + 0.3 + 0.4 * random()) / cells,
      Math.sin(turn) * out,
    );
  });

  const position: number[] = [];
  const cell: number[] = [];
  const edge: number[] = [];
  const along = new T.Vector3();
  const out = new T.Vector3();

  for (const seed of seeds) {
    let faces = whole;

    for (const other of seeds) {
      if (other !== seed) {
        const way = other.clone().sub(seed).normalize();
        const far = other.clone().add(seed).multiplyScalar(0.5).dot(way);
        faces = clip(faces, { far, way }, true);
      }
    }

    for (const { inside, points, seams } of faces) {
      const middle = new T.Vector3();

      for (const point of points) {
        middle.addScaledVector(point, 1 / points.length);
      }

      for (const [i, a] of points.entries()) {
        const b = points[(i + 1) % points.length] ?? a;
        along.copy(b).sub(a).normalize();
        out.copy(middle).sub(a);
        out.addScaledVector(along, -out.dot(along));
        const seam = Number(seams[i] ?? false);

        for (const [corner, far] of [
          [middle, out.length()],
          [a, 0],
          [b, 0],
        ] as const) {
          position.push(corner.x, corner.y, corner.z);
          cell.push(seed.x, seed.y, seed.z);
          edge.push(far, seam, Number(inside));
        }
      }
    }
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(position, 3))
    .setAttribute("cell", new T.Float32BufferAttribute(cell, 3))
    .setAttribute("edge", new T.Float32BufferAttribute(edge, 3));
};

/** A spear along z from -1 to 1, its head sharper than its tail, with four barbs swept back around it. */
export const needleForm = () => {
  const random = dice(97);

  const rings = [
    { at: -1, wide: 0 },
    { at: -0.55, wide: 0.62 },
    { at: 0.05, wide: 1 },
    { at: 1, wide: 0 },
  ];

  const many = 5;

  const rows = rings.map(({ at, wide }) =>
    Array.from({ length: many }, (_, i) => {
      const turn = ((i + random() * 0.4) / many) * Math.PI * 2;
      const out = wide * (0.8 + random() * 0.4);

      return new T.Vector3(
        Math.cos(turn) * out,
        Math.sin(turn) * out,
        at + (wide > 0 ? (random() - 0.5) * 0.25 : 0),
      );
    }),
  );

  const position: number[] = [];
  const edge: number[] = [];

  for (const [k, row] of rows.entries()) {
    const next = rows[k + 1] ?? [];

    for (const [i, a] of row.entries()) {
      const j = (i + 1) % many;
      const [b, c, d] = [row[j], next[i], next[j]];

      if (b && c && d) {
        const middle = new T.Vector3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);

        for (const [from, to] of [
          [a, b],
          [b, d],
          [d, c],
          [c, a],
        ] as const) {
          position.push(...middle.toArray(), ...from.toArray(), ...to.toArray());
          edge.push(0.3, 0, 0, 0, 0, 0, 0, 0, 0);
        }
      }
    }
  }

  const shaft = position.length;
  const point = new T.Vector3();

  for (const [i, grand] of [1, 0.72, 0.9, 0.62].entries()) {
    const turn = (i / 4) * Math.PI * 2 + 0.3;

    for (let k = 0; k < shaft; k += 3) {
      point.fromArray(position, k);
      const back = (0.9 - point.z) * 0.95 * grand;
      position.push(
        Math.cos(turn) * back + point.x * 0.36,
        Math.sin(turn) * back + point.y * 0.36,
        point.z * 0.5 * grand - 0.3,
      );
      edge.push(...edge.slice(k, k + 3));
    }
  }

  return new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(position, 3))
    .setAttribute("edge", new T.Float32BufferAttribute(edge, 3));
};
