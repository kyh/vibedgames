import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { sprout } from "./brush.ts";
import { Hills, beyond, hillSpot } from "./hills.ts";
import { MID, PEN, TILE, at, denOf, inside, seasonOf } from "./map.ts";
import type { Field, Land, Point, Prop } from "./map.ts";
import { nameOf } from "./names.ts";
import { Relief } from "./relief.ts";
import { Roads, wolfFits } from "./roads.ts";
import { faults, mend } from "./rules.ts";

const LANE = 1.8;
const TRIES = 40;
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

interface Pool extends Point {
  r: number;
  runs: boolean;
}

class Plot {
  readonly tiles = fenced();
  readonly relief = new Relief();
  readonly hills: Hills;
  readonly roads: Roads;
  readonly props: Prop[] = [];
  readonly ponds: Field["ponds"] = [];
  readonly shallows: Field["shallows"] = [];
  readonly rng: () => number;
  readonly den: Point;
  private readonly pools: Pool[] = [];

  constructor(den: Point, rng: () => number) {
    this.den = den;
    this.rng = rng;
    this.hills = new Hills(this.relief, rng, (p, room) => this.dry(p, room));
    this.roads = new Roads(this.relief, noise(rng, 6), (x, y) => !this.away({ x, y }, 1.4));
  }

  private away(p: Point, room: number) {
    return this.pools.every((w) => Math.hypot(w.x - p.x, w.y - p.y) > w.r + room);
  }

  private dry(p: Point, room: number) {
    return (
      Math.hypot(p.x - MID, p.y - MID) > NEAR + 1.5 &&
      Math.hypot(p.x - this.den.x, p.y - this.den.y) > 10 &&
      this.away(p, room + 1)
    );
  }

  open(x: number, y: number, pen: number, den: number, lane: number) {
    return (
      Math.hypot(x - MID, y - MID) > pen &&
      Math.hypot(x - this.den.x, y - this.den.y) > den &&
      this.roads.near(x, y) > lane
    );
  }

  pool(x: number, y: number, r: number, runs = false) {
    if (
      Math.hypot(x - MID, y - MID) > NEAR + r &&
      Math.hypot(x - this.den.x, y - this.den.y) > 6.2 + r
    ) {
      this.pools.push({ r, runs, x, y });
    }
  }

  lake(a: number, far: number, long: number, wide: number) {
    const lean = Math.PI / 2 + (this.rng() - 0.5) * 0.9;

    for (let i = 0; i < long; i += 1) {
      const along = (i - (long - 1) / 2) * wide * 0.95;
      const off = far + (this.rng() - 0.5) * 2.4;

      this.pool(
        MID + Math.cos(a) * off + Math.cos(a + lean) * along,
        MID + Math.sin(a) * off + Math.sin(a + lean) * along,
        wide * (0.75 + this.rng() * 0.45),
      );
    }
  }

  flood() {
    for (const { r, runs, x, y } of this.pools) {
      if (this.roads.near(x, y) > LANE + r) {
        this.ponds.push({ r, x, y });
      } else if (runs) {
        this.shallows.push({ r, x, y });
      }
    }

    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        if (this.ponds.some((p) => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < p.r + SHORE)) {
          this.tiles[at(x, y)] = TILE.water;
        }
      }
    }
  }

  private wades(x: number, y: number) {
    return this.shallows.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 1);
  }

  private flat(x: number, y: number, size: number) {
    if (this.relief.broken(x - 1, y - 1, x + size, y + size)) {
      return false;
    }

    for (let j = y - 1; j <= y + size; j += 1) {
      for (let i = x - 1; i <= x + size; i += 1) {
        if (this.relief.isRamp(i, j)) {
          return false;
        }
      }
    }

    return true;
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
      !this.flat(x, y, 1) ||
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
      !this.flat(x, y, 2) ||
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

  woods(share: number) {
    const thick = noise(this.rng, 8);
    const ragged = noise(this.rng, 3);
    const spots: (Point & { deep: number })[] = [];

    for (let y = 1; y < GRID - 1; y += 2) {
      for (let x = 1 + (Math.floor(y / 2) % 2); x < GRID - 1; x += 2) {
        spots.push({ deep: thick(x, y) + ragged(x, y) * 0.22, x, y });
      }
    }

    const ranked = spots.map((s) => s.deep).toSorted((p, q) => q - p);
    const least = ranked[Math.floor(ranked.length * share)] ?? 0;

    for (const { deep, x, y } of spots) {
      if (deep > least && this.rng() < 0.88) {
        this.tree(x, y);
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

const FORDS = [0.28, 0.72];

const river = (plot: Plot) => {
  const { rng } = plot;
  const stream = rng() < 0.6 ? streamBeside(plot) : streamRound(plot);
  const wet = stream.filter(({ p }) => p.x > 3 && p.y > 3 && p.x < GRID - 3 && p.y < GRID - 3);
  const shift = (rng() - 0.5) * 0.16;

  for (const [i, { p }] of stream.entries()) {
    plot.pool(p.x, p.y, 2.1 + Math.sin(i * 0.35) * 0.35, true);
  }

  return FORDS.flatMap((k) => wet[Math.floor(wet.length * (k + shift))] ?? []);
};

const lakes = (plot: Plot, many: number) => {
  const { rng } = plot;
  const from = rng() * 6;

  for (let i = 0; i < many; i += 1) {
    const a = from + ((i + (rng() - 0.5) * 0.5) / many) * Math.PI * 2;
    plot.lake(a, 15.5 + rng() * 9, 1 + Math.floor(rng() * 6), 2.4 + rng() * 1.4);
  }
};

const raise = (plot: Plot, want: number) => {
  const { hills, rng } = plot;

  for (let done = 0, tries = 0; done < want && tries < 60; tries += 1) {
    const { x, y } = hillSpot(rng);
    done += hills.add(x, y, 5.5 + rng() * 5.5) ? 1 : 0;
  }
};

const edge = (v: number) => Math.min(GRID - 1, Math.max(1, MID + v * 44));

const wear = (plot: Plot, fords: Stream) => {
  const { den, hills, relief, rng, roads, tiles } = plot;
  const pen = { x: MID, y: den.y < MID ? MID - 7 : MID + 7 };
  const gate = { x: MID, y: MID * 2 - pen.y };
  roads.lay(Array.from({ length: 41 }, (_, i) => ({ x: MID, y: MID - 7 + (i / 40) * 14 })));
  let whole = roads.link(den, pen);

  for (const { n, p } of fords) {
    const [a, b] = [-5, 5].map((far) => ({ x: p.x + n.x * far, y: p.y + n.y * far }));

    if (a && b && [a, b].every((e) => wolfFits(tiles, relief, Math.round(e.x), Math.round(e.y)))) {
      roads.link(a, b);
      roads.link(a, gate);
    }
  }

  const more = 1 + Math.floor(rng() * 2);
  const from = Math.atan2(den.y - MID, den.x - MID);

  for (let i = 0; i < more; i += 1) {
    const a = from + ((i + 1) / (more + 1)) * Math.PI * 2 + (rng() - 0.5) * 0.8;
    roads.link({ x: edge(Math.cos(a)), y: edge(Math.sin(a)) }, gate);
  }

  const rising = hills.made.toSorted((a, b) => a.level - b.level);

  for (const { ramps } of rising) {
    for (const ramp of ramps) {
      whole = roads.link(beyond(ramp, "foot", 2), gate, ramp) && whole;
    }
  }

  for (const { ramps } of rising) {
    const [first] = ramps;

    for (const ramp of ramps) {
      const [foot, top] = [beyond(ramp, "foot", 2), beyond(ramp, "top", 1)];
      whole = roads.link(top, foot) && whole;

      if (first && ramp !== first) {
        whole = roads.link(top, beyond(first, "top", 1)) && whole;
      }
    }
  }

  return whole;
};

const plant = (plot: Plot, wild: { woods: number; rocks: number; hedges: number }) => {
  const { rng } = plot;
  const slope = (rng() - 0.5) * 0.7;
  const first = rng() < 0.5;

  for (let i = 0; i < wild.hedges; i += 1) {
    const line = 4 + ((i + 0.2 + rng() * 0.6) * 56) / wild.hedges;
    const [start, step] = [rng() * 14, 13 + rng() * 6];
    const gates = Array.from({ length: 5 }, (_, g) => start + g * step + (rng() - 0.5) * 5);
    plot.hedge(line, slope, (i % 2 === 0) === first, gates);
  }

  const ridges = Math.round(wild.rocks * 7);

  for (let done = 0, tries = 0; done < ridges && tries < 200; tries += 1) {
    const { x, y } = plot.spot(3);
    done += plot.ridge(x, y, 3 + Math.floor(rng() * 6)) ? 1 : 0;
  }

  plot.woods(0.1 + wild.woods * 0.3);
  plot.loose(16 + Math.round(wild.woods * 14), 2 + Math.round(wild.rocks * 5));
  plot.thicken(7);
};

const draw = (seed: number, rng: () => number, tame: boolean) => {
  const plot = new Plot(denOf(seed), rng);
  const running = !tame && rng() < 0.38;
  const water = rng();
  const fords = running ? river(plot) : [];
  lakes(plot, Math.round(water * (running ? 1.6 : 4.4)));
  raise(plot, 2 + Math.floor(rng() * 4));
  plot.relief.settle();
  const whole = wear(plot, fords);
  plot.flood();
  const hedges = rng() < 0.3 ? 2 + Math.floor(rng() * 4) : 0;
  plant(plot, { hedges, rocks: rng(), woods: rng() });
  const { hills, ponds, props, relief, roads, shallows, tiles } = plot;

  const field = {
    hills: hills.made,
    name: "",
    ponds,
    props,
    relief,
    season: seasonOf(seed),
    shallows,
    tiles,
    trails: roads.trails,
  } satisfies Land;

  mend(field, denOf(seed));

  return { field: { ...field, name: nameOf(field, { hedges, running }, rng) }, whole };
};

/**
 * The field for a seed: laid out from scratch by the same rules every time, and the same on every
 * client. A layout that breaks a rule is thrown away and drawn again.
 */
export const makeField = (seed: number) => {
  const rng = seeded(seed * 7919 + 13);

  for (let tries = 1; ; tries += 1) {
    const { field, whole } = draw(seed, rng, tries > TRIES / 2);

    if ((whole && faults(field, denOf(seed)).length === 0) || tries >= TRIES) {
      return {
        ...field,
        brush: sprout(field, denOf(seed), seeded(seed * 104_729 + 5)),
      } satisfies Field;
    }
  }
};
