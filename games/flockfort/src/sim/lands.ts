import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { MID, PEN, TILE, at, denOf, inPen, inside, landOf, seasonOf } from "./map.ts";
import type { Field, Land, Point, Prop } from "./map.ts";

const LANE = 1.8;
const TRIES = 60;
const NEAR = 10;
const SHORE = 0.3;

const fenced = () => {
  const tiles = new Uint8Array(GRID * GRID);

  for (let i = -5; i < 5; i += 1) {
    const gate = i >= -2 && i < 2;

    if (gate || i % 2 === 0) {
      continue;
    }

    tiles[at(MID + i, PEN.y0)] = TILE.fence;
    tiles[at(MID + i, PEN.y1 - 1)] = TILE.fence;
  }

  for (let i = -5; i < 5; i += 2) {
    tiles[at(PEN.x0, MID + i)] = TILE.fence;
    tiles[at(PEN.x1 - 1, MID + i)] = TILE.fence;
  }

  for (const x of [PEN.x0, PEN.x1 - 1]) {
    for (const y of [PEN.y0, PEN.y1 - 1]) {
      tiles[at(x, y)] = TILE.fence;
    }
  }

  return tiles;
};

const ROADS: Record<Land, { bend: number; least: number; most: number }> = {
  crags: { bend: 8, least: 0, most: 1 },
  hedgerows: { bend: 1.5, least: 1, most: 2 },
  lakes: { bend: 6, least: 1, most: 2 },
  meadow: { bend: 7, least: 1, most: 4 },
  river: { bend: 5, least: 0, most: 2 },
  wildwood: { bend: 9, least: 0, most: 2 },
};

const trailFrom = (end: Point, bend: number) => {
  const long = Math.hypot(end.x - MID, end.y - MID);

  const mid = {
    x: (end.x + MID) / 2 - ((end.y - MID) / long) * bend,
    y: (end.y + MID) / 2 + ((end.x - MID) / long) * bend,
  };

  return Array.from({ length: 41 }, (_, n) => {
    const t = n / 40;
    const u = 1 - t;

    return {
      x: u * u * end.x + 2 * u * t * mid.x + t * t * MID,
      y: u * u * end.y + 2 * u * t * mid.y + t * t * MID,
    };
  });
};

const roads = (den: Point, land: Land, rng: () => number) => {
  const { bend, least, most } = ROADS[land];
  const more = least + Math.floor(rng() * (most - least + 1));
  const from = Math.atan2(den.y - MID, den.x - MID);
  const wander = () => (rng() < 0.5 ? -1 : 1) * bend * (0.4 + rng() * 0.6);

  const others = Array.from({ length: more }, (_, i) => {
    const a = from + ((i + 1) / (more + 1)) * Math.PI * 2 + (rng() - 0.5) * 0.8;

    return trailFrom({ x: MID + Math.cos(a) * 44, y: MID + Math.sin(a) * 44 }, wander());
  });

  return [trailFrom(den, wander()), ...others];
};

const ease = (t: number) => t * t * (3 - 2 * t);

const noise = (rng: () => number, wide: number) => {
  const n = Math.ceil(GRID / wide) + 2;
  const cells = Array.from({ length: n * n }, rng);
  const cell = (x: number, y: number) => cells[y * n + x] ?? 0;

  return (x: number, y: number) => {
    const [ix, iy] = [Math.floor(x / wide), Math.floor(y / wide)];
    const [fx, fy] = [ease(x / wide - ix), ease(y / wide - iy)];
    const top = cell(ix, iy) * (1 - fx) + cell(ix + 1, iy) * fx;
    const low = cell(ix, iy + 1) * (1 - fx) + cell(ix + 1, iy + 1) * fx;

    return top * (1 - fy) + low * fy;
  };
};

class Plot {
  readonly tiles = fenced();
  readonly props: Prop[] = [];
  readonly ponds: Field["ponds"] = [];
  readonly shallows: Field["shallows"] = [];
  readonly trails: Point[][];
  readonly rng: () => number;
  private readonly den: Point;

  constructor(den: Point, land: Land, rng: () => number) {
    this.den = den;
    this.rng = rng;
    this.trails = roads(den, land, rng);
  }

  private lane(x: number, y: number) {
    let least = Infinity;

    for (const trail of this.trails) {
      for (const p of trail) {
        least = Math.min(least, Math.hypot(p.x - x, p.y - y));
      }
    }

    return least;
  }

  open(x: number, y: number, pen: number, den: number, lane: number) {
    return (
      Math.hypot(x - MID, y - MID) > pen &&
      Math.hypot(x - this.den.x, y - this.den.y) > den &&
      this.lane(x, y) > lane
    );
  }

  ford(p: Point, n: Point) {
    this.trails.push(trailFrom({ x: p.x + n.x * 7, y: p.y + n.y * 7 }, 1.5));
  }

  crossed({ x, y }: Point, near: number) {
    return this.lane(x, y) < near;
  }

  water(x: number, y: number, r: number) {
    const dry = this.open(x, y, NEAR + r, 6.2 + r, LANE + r);

    if (dry) {
      this.ponds.push({ r, x, y });
    }

    return dry;
  }

  stream(x: number, y: number, r: number) {
    if (!this.water(x, y, r) && this.open(x, y, NEAR + r, 6.2 + r, -1)) {
      this.shallows.push({ r, x, y });
    }
  }

  private wades(x: number, y: number) {
    return this.shallows.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 1);
  }

  thicken(most: number) {
    for (let y = 5; y < GRID - 4; y += 2) {
      for (let x = 5; x < GRID - 4; x += 2) {
        if (this.open(x, y, NEAR + 4, 11, 3.5) && this.bare(x, y, most)) {
          this.grove(x, y, 1.6 + this.rng() * 1.4);
        }
      }
    }
  }

  private bare(x: number, y: number, most: number) {
    for (let dy = -most; dy <= most; dy += 1) {
      for (let dx = -most; dx <= most; dx += 1) {
        const there = inside(x + dx, y + dy) && this.tiles[at(x + dx, y + dy)] !== TILE.grass;

        if (there && Math.hypot(dx, dy) < most) {
          return false;
        }
      }
    }

    return true;
  }

  flood() {
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        if (this.ponds.some((p) => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < p.r + SHORE)) {
          this.tiles[at(x, y)] = TILE.water;
        }
      }
    }
  }

  private roomy(x: number, y: number, size: number, gap: number) {
    for (let dy = -gap; dy < size + gap; dy += 1) {
      for (let dx = -gap; dx < size + gap; dx += 1) {
        if (inside(x + dx, y + dy) && this.tiles[at(x + dx, y + dy)] !== TILE.grass) {
          return false;
        }
      }
    }

    return inside(x, y) && inside(x + size - 1, y + size - 1);
  }

  tree(x: number, y: number, gap = 1) {
    if (
      this.wades(x + 0.5, y + 0.5) ||
      !this.roomy(x, y, 1, gap) ||
      !this.open(x + 0.5, y + 0.5, NEAR + 0.5, 7, LANE)
    ) {
      return false;
    }

    this.tiles[at(x, y)] = TILE.tree;
    this.props.push({
      kind: "tree",
      size: 1,
      turn: this.rng() * Math.PI * 2,
      x: x + 0.5,
      y: y + 0.5,
    });

    return true;
  }

  rock(x: number, y: number, gap = 3) {
    if (
      this.wades(x + 1, y + 1) ||
      !this.roomy(x, y, 2, gap) ||
      !this.open(x + 1, y + 1, NEAR + 1.4, 8, LANE + 1.2)
    ) {
      return false;
    }

    for (let dy = 0; dy < 2; dy += 1) {
      this.tiles.fill(TILE.rock, at(x, y + dy), at(x + 2, y + dy));
    }

    this.props.push({ kind: "rock", size: 2, turn: this.rng() * Math.PI * 2, x: x + 1, y: y + 1 });

    return true;
  }

  spot(edge: number) {
    return {
      x: edge + Math.floor(this.rng() * (GRID - edge * 2)),
      y: edge + Math.floor(this.rng() * (GRID - edge * 2)),
    };
  }

  groves(many: number) {
    for (let done = 0, tries = 0; done < many && tries < 300; tries += 1) {
      const { x, y } = this.spot(6);

      if (this.roomy(x - 2, y - 2, 5, 3) && this.open(x, y, NEAR + 2.5, 10, 3)) {
        done += 1;
        this.grove(x, y, 1.6 + this.rng() * 1.2);
      }
    }
  }

  private grove(gx: number, gy: number, wide: number) {
    for (let j = -3; j <= 3; j += 1) {
      for (let i = -3; i <= 3; i += 1) {
        if (Math.hypot(i, j) < wide && this.rng() < 0.84) {
          this.tree(gx + i * 2, gy + j * 2);
        }
      }
    }
  }

  loose(trees: number, rocks: number) {
    for (let done = 0, tries = 0; done < trees && tries < 600; tries += 1) {
      const { x, y } = this.spot(2);
      done += this.tree(x, y, 3) ? 1 : 0;
    }

    for (let done = 0, tries = 0; done < rocks && tries < 400; tries += 1) {
      const { x, y } = this.spot(3);
      done += this.rock(x, y) ? 1 : 0;
    }
  }

  lake(a: number, far: number, long: number, wide: number) {
    const lean = Math.PI / 2 + (this.rng() - 0.5) * 0.9;

    for (let i = 0; i < long; i += 1) {
      const along = (i - (long - 1) / 2) * wide * 0.95;
      const off = far + (this.rng() - 0.5) * 2.4;

      this.water(
        MID + Math.cos(a) * off + Math.cos(a + lean) * along,
        MID + Math.sin(a) * off + Math.sin(a + lean) * along,
        wide * (0.75 + this.rng() * 0.45),
      );
    }
  }

  hedge(line: number, slope: number, upright: boolean, gates: number[]) {
    const across = (along: number) => Math.round(line + (along - MID) * slope * (upright ? -1 : 1));

    for (let along = 1; along < GRID - 1; along += 2) {
      if (gates.every((g) => Math.abs(g - along) > 2.6)) {
        const back = Math.max(across(along), across(along + 2)) + 2;
        this.tree(upright ? across(along) : along, upright ? along : across(along));
        this.tree(upright ? back : along + 1, upright ? along + 1 : back);
      }
    }
  }

  ridge(x: number, y: number, long: number) {
    if (!this.rock(x, y, 3)) {
      return false;
    }

    const steep = this.rng() < 0.5;
    const lean = this.rng() < 0.5 ? 1 : -1;
    const sway = 0.2 + this.rng() * 0.45;
    const spot = { x, y };

    for (let i = 1; i < long; i += 1) {
      const jog = this.rng() < sway ? lean : 0;
      spot.x += steep ? jog : 2;
      spot.y += steep ? 2 : jog;
      this.rock(spot.x, spot.y, 0);
    }

    return true;
  }
}

type Stream = { n: Point; p: Point }[];

const streamBeside = ({ rng }: Plot) => {
  const a = rng() * Math.PI * 2;

  const [n, t] = [
    { x: Math.cos(a), y: Math.sin(a) },
    { x: -Math.sin(a), y: Math.cos(a) },
  ];

  const [swing, phase, tight] = [1 + rng() * 2.4, rng() * 6, 0.1 + rng() * 0.08];

  return Array.from({ length: 126 }, (_, i) => {
    const along = -50 + i * 0.8;
    const out = 12.6 + swing * (1 + Math.sin(along * tight + phase));

    return { n, p: { x: MID + n.x * out + t.x * along, y: MID + n.y * out + t.y * along } };
  }) satisfies Stream;
};

const spot = (a: number, r: number) => ({
  n: { x: Math.cos(a), y: Math.sin(a) },
  p: { x: MID + Math.cos(a) * r, y: MID + Math.sin(a) * r },
});

const streamRound = ({ rng }: Plot) => {
  const from = rng() * Math.PI * 2;
  const arc = Math.PI * (0.8 + rng() * 0.5);
  const out = 13.6 + rng() * 2;
  const phase = rng() * 6;
  const bend = Math.round((arc * out) / 0.8);

  const tail = (a: number, way: number) =>
    Array.from({ length: 44 }, (_, i) => spot(a + (way * i * 0.5) / out, out + i * 0.75));

  const ring = Array.from({ length: bend + 1 }, (_, i) => {
    const a = from + (i / bend) * arc;

    return spot(a, out + Math.sin(a * 5 + phase) * 1.1);
  });

  return [...tail(from, -1).toReversed(), ...ring, ...tail(from + arc, 1)] satisfies Stream;
};

const LAYOUTS: Record<Land, (plot: Plot) => void> = {
  crags: (plot) => {
    const { rng } = plot;

    if (rng() < 0.5) {
      plot.lake(rng() * 7, 19 + rng() * 4, 2, 2.6);
      plot.flood();
    }

    const many = 10 + Math.floor(rng() * 4);

    for (let ridges = 0, tries = 0; ridges < many && tries < 500; tries += 1) {
      const { x, y } = plot.spot(3);
      ridges += plot.ridge(x, y, 5 + Math.floor(rng() * 6)) ? 1 : 0;
    }

    plot.groves(6);
    plot.loose(26, 0);
  },
  hedgerows: (plot) => {
    const { rng } = plot;

    if (rng() < 0.6) {
      plot.lake(rng() * 7, 19 + rng() * 4, 2, 2.4);
      plot.flood();
    }

    const slope = (rng() - 0.5) * 0.7;
    const striped = rng() < 0.4;
    const first = rng() < 0.5;

    for (const upright of [first, !first]) {
      const many = striped && upright !== first ? 1 : 2 + Math.floor(rng() * 3);
      const gap = 56 / many;

      for (let i = 0; i < many; i += 1) {
        const line = 4 + (i + 0.2 + rng() * 0.6) * gap;
        const start = rng() * 14;
        const step = 14 + rng() * 6;
        const gates = Array.from({ length: 5 }, (_, g) => start + g * step + (rng() - 0.5) * 5);
        plot.hedge(line, slope, upright, gates);
      }
    }

    plot.thicken(8);
    plot.loose(8, 5);
  },
  lakes: (plot) => {
    const { rng } = plot;

    if (rng() < 0.35) {
      const a = rng() * 7;
      plot.lake(a, 16.5, 8, 3.2);
      plot.lake(a, 21, 8, 3.4);
      plot.lake(a, 25.5, 6, 3.2);
      plot.lake(a + Math.PI * (0.8 + rng() * 0.4), 19 + rng() * 4, 3, 2.9);
      plot.flood();
      plot.groves(13);
      plot.loose(40, 3);

      return;
    }

    const many = 3 + Math.floor(rng() * 3);
    const from = rng() * 6;

    for (let i = 0; i < many; i += 1) {
      const a = from + ((i + (rng() - 0.5) * 0.4) / many) * Math.PI * 2;
      const long = Math.round((many === 3 ? 6 : 4) + rng() * 2);
      plot.lake(a, 15.5 + rng() * 6, long, 2.9 + rng() * 0.9);
    }

    plot.flood();
    plot.groves(13);
    plot.loose(40, 3);
  },
  meadow: (plot) => {
    const { rng } = plot;
    const ponds = Math.floor(rng() * 3);

    for (let i = 0; i < ponds; i += 1) {
      plot.lake(rng() * 7, 16 + rng() * 6, 1, 2.6);
    }

    plot.flood();
    plot.groves(9);
    plot.loose(26, 8);
  },
  river: (plot) => {
    const { rng } = plot;
    const stream = rng() < 0.6 ? streamBeside(plot) : streamRound(plot);
    const wet = stream.filter(({ p }) => p.x > 3 && p.y > 3 && p.x < GRID - 3 && p.y < GRID - 3);
    const shift = (rng() - 0.5) * 0.16;

    for (const k of [0.28, 0.72]) {
      const place = wet[Math.floor(wet.length * (k + shift))];

      if (place && !plot.crossed(place.p, 7)) {
        plot.ford(place.p, place.n);
      }
    }

    for (const [i, { p }] of stream.entries()) {
      plot.stream(p.x, p.y, 2.1 + Math.sin(i * 0.35) * 0.35);
    }

    plot.flood();
    plot.groves(13);
    plot.loose(40, 4);
  },
  wildwood: (plot) => {
    const { rng } = plot;
    const thick = noise(rng, 7);
    const from = rng() * 6;

    const glades = Array.from({ length: 10 }, (_, i) => {
      const a = from + (i / 10) * Math.PI * 2;
      const r = 19 + rng() * 6;

      return { r: 5 + rng() * 1.6, x: MID + Math.cos(a) * r, y: MID + Math.sin(a) * r };
    });

    plot.lake(rng() * 7, 18 + rng() * 5, 1, 2.6);
    plot.flood();

    for (let y = 1; y < GRID - 1; y += 2) {
      for (let x = 1 + (Math.floor(y / 2) % 2); x < GRID - 1; x += 2) {
        if (
          thick(x, y) > 0.53 &&
          glades.every((g) => Math.hypot(g.x - x, g.y - y) > g.r) &&
          rng() < 0.66
        ) {
          plot.tree(x, y);
        }
      }
    }

    plot.thicken(8);
    plot.loose(0, 5);
  },
};

const WET: Partial<Record<Land, number>> = { lakes: 170, river: 130 };

const wolfReach = (tiles: Uint8Array) => {
  const stands = (x: number, y: number) =>
    [at(x - 1, y - 1), at(x, y - 1), at(x - 1, y), at(x, y)].every(
      (i) => tiles[i] === TILE.grass || tiles[i] === TILE.tree,
    );

  const reached = new Uint8Array(GRID * GRID);
  const queue = [{ x: MID, y: MID + 9 }];
  reached[at(MID, MID + 9)] = 1;

  for (let next = queue.pop(); next; next = queue.pop()) {
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [x, y] = [next.x + dx, next.y + dy];

      if (x > 0 && y > 0 && inside(x, y) && reached[at(x, y)] === 0 && stands(x, y)) {
        reached[at(x, y)] = 1;
        queue.push({ x, y });
      }
    }
  }

  return reached;
};

/** Grass where a sheep could stand and no wolf could ever get near enough to bite. */
export const refuges = (tiles: Uint8Array) => {
  const reached = wolfReach(tiles);
  const safe: Point[] = [];

  const near = (x: number, y: number) =>
    [-1, 0, 1, 2].some((dy) =>
      [-1, 0, 1, 2].some((dx) => inside(x + dx, y + dy) && reached[at(x + dx, y + dy)] === 1),
    );

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (tiles[at(x, y)] === TILE.grass && !inPen(x, y) && !near(x, y)) {
        safe.push({ x, y });
      }
    }
  }

  return safe;
};

/** The field for a seed: one of the lands, laid out afresh, and the same on every client. */
export const makeField = (seed: number) => {
  const rng = seeded(seed * 7919 + 13);
  const land = landOf(seed);

  for (let tries = 0; ; tries += 1) {
    const plan = tries < TRIES ? land : "meadow";
    const plot = new Plot(denOf(seed), plan, rng);
    LAYOUTS[plan](plot);
    const wet = plot.tiles.filter((t) => t === TILE.water).length;

    if (wet >= (WET[plan] ?? 0) && refuges(plot.tiles).length === 0) {
      const { ponds, props, shallows, tiles, trails } = plot;

      return {
        land,
        ponds,
        props,
        season: seasonOf(seed),
        shallows,
        tiles,
        trails,
      } satisfies Field;
    }
  }
};
