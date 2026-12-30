import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { DENS, MID, PEN, TILE, at, inPen, inside, landOf, seasonOf } from "./map.ts";
import type { Field, Land, Point, Prop } from "./map.ts";

const LANE = 1.8;
const TRIES = 40;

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

const trailFrom = (den: Point, rng: () => number) => {
  const bend = (rng() < 0.5 ? -1 : 1) * (3 + rng() * 7);
  const side = den.x < MID === den.y < MID ? -1 : 1;
  const mid = { x: (den.x + MID) / 2 + bend, y: (den.y + MID) / 2 + bend * side };

  return Array.from({ length: 41 }, (_, n) => {
    const t = n / 40;
    const u = 1 - t;

    return {
      x: u * u * den.x + 2 * u * t * mid.x + t * t * MID,
      y: u * u * den.y + 2 * u * t * mid.y + t * t * MID,
    };
  });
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
  readonly trails: Point[][];
  readonly rng: () => number;
  private readonly fords: Point[] = [];

  constructor(rng: () => number) {
    this.rng = rng;
    this.trails = DENS.map((den) => trailFrom(den, rng));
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
      DENS.every((d) => Math.hypot(x - d.x, y - d.y) > den) &&
      this.lane(x, y) > lane
    );
  }

  ford(x: number, y: number) {
    this.fords.push({ x, y });
  }

  water(x: number, y: number, r: number) {
    if (
      this.open(x, y, 12.5 + r, 6.2 + r, LANE + r) &&
      this.fords.every((f) => Math.hypot(f.x - x, f.y - y) > LANE + r)
    ) {
      this.ponds.push({ r, x, y });

      return true;
    }

    return false;
  }

  flood() {
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        if (this.ponds.some((p) => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < p.r)) {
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
    if (!this.roomy(x, y, 1, gap) || !this.open(x + 0.5, y + 0.5, 11.5, 7, LANE)) {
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
    if (!this.roomy(x, y, 2, gap) || !this.open(x + 1, y + 1, 13, 8, LANE + 1.2)) {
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

      if (this.roomy(x - 2, y - 2, 5, 3) && this.open(x, y, 15, 10, 3)) {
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

  lake(x: number, y: number, blobs: number) {
    const turn = this.rng() * Math.PI;

    for (let i = 0; i < blobs; i += 1) {
      const along = (i - (blobs - 1) / 2) * 2.3;
      const off = (this.rng() - 0.5) * 2.6;

      this.water(
        x + Math.cos(turn) * along - Math.sin(turn) * off,
        y + Math.sin(turn) * along + Math.cos(turn) * off,
        2 + this.rng() * 1.6,
      );
    }
  }
}

const pick = (plot: Plot, far: number) => {
  const a = plot.rng() * Math.PI * 2;
  const r = far + plot.rng() * 6;

  return [MID + Math.cos(a) * r, MID + Math.sin(a) * r] as const;
};

const streamBeside = (plot: Plot) => {
  const { rng } = plot;
  const flip = rng() < 0.5 ? -1 : 1;
  const upright = rng() < 0.5;
  const [swing, phase] = [1.6 + rng() * 1.6, rng() * 6];
  const mid = 16.4 + swing;

  return Array.from({ length: 92 }, (_, i) => {
    const along = -4 + i * 0.8;
    const across = MID + flip * (mid + Math.sin(along * 0.16 + phase) * swing);

    return upright ? { x: across, y: along } : { x: along, y: across };
  });
};

const streamRound = (plot: Plot) => {
  const { rng } = plot;
  const from = Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.5;
  const arc = Math.PI * (0.85 + rng() * 0.35);
  const out = 17.4 + rng() * 1.4;
  const phase = rng() * 6;
  const bend = Math.round((arc * out) / 0.8);

  const ring = Array.from({ length: bend + 1 }, (_, i) => {
    const a = from + (i / bend) * arc;
    const r = out + Math.sin(a * 5 + phase) * 1.1;

    return { x: MID + Math.cos(a) * r, y: MID + Math.sin(a) * r };
  });

  const tail = (a: number, way: number) =>
    Array.from({ length: 34 }, (_, i) => {
      const r = out + i * 0.75;
      const b = a + (way * i * 0.75 * 0.7) / out;

      return { x: MID + Math.cos(b) * r, y: MID + Math.sin(b) * r };
    });

  return [...tail(from, -1).toReversed(), ...ring, ...tail(from + arc, 1)];
};

const LAYOUTS: Record<Land, (plot: Plot) => void> = {
  crags: (plot) => {
    const { rng } = plot;
    plot.lake(...pick(plot, 20), 2);
    plot.flood();

    for (let ridges = 0, tries = 0; ridges < 11 && tries < 500; tries += 1) {
      const { x, y } = plot.spot(5);

      if (plot.rock(x, y, 3)) {
        ridges += 1;
        const long = 2 + Math.floor(rng() * 4);
        const steep = rng() < 0.5;
        const lean = rng() < 0.5 ? 1 : -1;
        const spot = { x, y };

        for (let i = 0; i < long; i += 1) {
          const jog = rng() < 0.45 ? lean : 0;
          spot.x += steep ? jog : 2;
          spot.y += steep ? 2 : jog;

          if (!plot.rock(spot.x, spot.y, 0)) {
            break;
          }
        }
      }
    }

    plot.groves(7);
    plot.loose(34, 0);
  },
  hedgerows: (plot) => {
    const { rng } = plot;
    plot.lake(...pick(plot, 18), 2);
    plot.flood();
    const lines = [9, 20, 44, 55].map((v) => v + Math.round((rng() - 0.5) * 3));

    for (const line of lines) {
      for (const upright of [true, false]) {
        const gates = [6, 20, 34, 48, 60].map((v) => v + (rng() - 0.5) * 8);

        for (let along = 1 + (line % 2); along < GRID - 1; along += 2) {
          if (gates.every((g) => Math.abs(g - along) > 2.6) && rng() < 0.95) {
            plot.tree(upright ? line : along, upright ? along : line);
          }
        }
      }
    }

    plot.loose(8, 5);
  },
  lakes: (plot) => {
    const { rng } = plot;
    const many = 4 + Math.floor(rng() * 3);
    const from = rng() * 6;

    for (let i = 0; i < many; i += 1) {
      const a = from + (i / many) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const r = 20 + rng() * 5;
      plot.lake(MID + Math.cos(a) * r, MID + Math.sin(a) * r, 3 + Math.floor(rng() * 4));
    }

    plot.flood();
    plot.groves(10);
    plot.loose(34, 3);
  },
  meadow: (plot) => {
    for (let i = 0; i < 3; i += 1) {
      plot.lake(...pick(plot, 18), 1);
    }

    plot.flood();
    plot.groves(9);
    plot.loose(26, 8);
  },
  river: (plot) => {
    const { rng } = plot;
    const stream = rng() < 0.5 ? streamBeside(plot) : streamRound(plot);

    const ford = stream[Math.floor(stream.length * (0.42 + rng() * 0.16))];

    if (ford) {
      plot.ford(ford.x, ford.y);
    }

    for (const [i, { x, y }] of stream.entries()) {
      plot.water(x, y, 2 + Math.sin(i * 0.35) * 0.35);
    }

    plot.flood();
    plot.groves(10);
    plot.loose(34, 4);
  },
  wildwood: (plot) => {
    const { rng } = plot;
    const thick = noise(rng, 7);
    const from = rng() * 6;

    const glades = Array.from({ length: 7 }, (_, i) => {
      const a = from + (i / 7) * Math.PI * 2;
      const r = 19 + rng() * 6;

      return { r: 4.6 + rng() * 1.6, x: MID + Math.cos(a) * r, y: MID + Math.sin(a) * r };
    });

    plot.lake(...pick(plot, 20), 1);
    plot.flood();

    for (let y = 1; y < GRID - 1; y += 2) {
      for (let x = 1 + (Math.floor(y / 2) % 2); x < GRID - 1; x += 2) {
        if (
          thick(x, y) > 0.5 &&
          glades.every((g) => Math.hypot(g.x - x, g.y - y) > g.r) &&
          rng() < 0.93
        ) {
          plot.tree(x, y);
        }
      }
    }

    plot.loose(0, 5);
  },
};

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
    const plot = new Plot(rng);
    LAYOUTS[tries < TRIES ? land : "meadow"](plot);

    if (refuges(plot.tiles).length === 0) {
      const { ponds, props, tiles, trails } = plot;

      return { land, ponds, props, season: seasonOf(seed), tiles, trails } satisfies Field;
    }
  }
};
