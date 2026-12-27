import type { Vec } from "./constants.ts";
import { WORLD_H, WORLD_W } from "./constants.ts";
import { ORE_CORE, ORE_IRON, ORE_LUMEN } from "./ore.ts";

/**
 * The rock. A lattice of nodes CELL px apart, each holding how solid it is:
 * above zero is rock, at or below zero is open space, and the wall is where
 * the value between two nodes crosses zero. A cut wears nodes down, so a wall
 * recedes a little with every hit instead of losing whole blocks.
 *
 * Every client builds the same rock from one seed (integer hashes and plain
 * arithmetic only, which every engine rounds alike), and wear only ever
 * grows. Cuts add up in any order and saved wear merges by the larger, so
 * every copy ends the same as long as each cut is played once.
 */

export const CELL = 20;

/** Nodes per side. */
export const GRID = WORLD_W / CELL;

/** Nodes per chunk side: the unit of drawing and of the shared snapshot. */
export const CHUNK = 16;

export const CHUNK_PX = CHUNK * CELL;

export const CHUNKS = GRID / CHUNK;

/** Ring edges, px from the middle of the map. */
export const HUB_R = 1400;
export const RING_2_R = 4000;
export const RING_3_R = 6700;

/** Inside this far from a shop's middle a ship is docked. */
export const SHOP_R = 190;

const SHOP_CLEAR = 380;
const SHOP_RING_R = 5200;

/** Hull-to-ore distance that scoops a loose piece. */
export const ORE_SCOOP_R = 78;

const FIELD_FLOOR = -14;
const WEAR_PAST_OPEN = 12;
const WEAR_MAX = 62;
const WEAR_TAKEN = 63;
const DEPTH_PER_PX = 0.7;
const TRACE_STEP = 7;
const BARREN_BELOW = 0.5;
const RIM_OPEN = 70;
const LUMP_SEED = 77;
const SLIVER_NODES = 22;
const OPEN_RUN = "~";

const STREWN = [
  { clear: 3400, gap: 900, hollow: 0.5, isle: true, max: 860, min: 640, tries: 90 },
  { clear: 1700, gap: 820, hollow: 0.25, isle: true, max: 520, min: 320, tries: 420 },
  { clear: 1150, gap: 620, hollow: 0, isle: true, max: 270, min: 170, tries: 420 },
  { clear: 330, gap: 300, hollow: 0, isle: false, max: 154, min: 62, tries: 620 },
] as const;

const DRAW_PAST = CHUNK + 1;

/** Strongest and widest cut anyone may ask for. */
export const CUT_POWER_MAX = WEAR_MAX;
export const CUT_RADIUS_MAX = 460;

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
const ZERO_RUN = "!";

const CODES = new Map(ALPHABET.split("").map((c, i) => [c, i] as const));

const SEAM_STRIDE = 3;

/** A piece of ore floating free, where its rock was cut away. */
export interface LooseOre {
  readonly idx: number;
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly bornAt: number;
}

export interface CutResult {
  /** Rock worn away, in node units (drives the debris and the sound). */
  removed: number;
  /** Something wore, even past open: that thins the wall beside it, so every
   *  copy of the map needs it. */
  worn: boolean;
  /** Nodes that opened, by index. */
  broke: number[];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const smooth = (t: number) => t * t * (3 - 2 * t);

const ramp = (v: number, lo: number, hi: number) => smooth(clamp((v - lo) / (hi - lo), 0, 1));

/* oxlint-disable no-bitwise -- integer lattice hash */
const hash2 = (x: number, y: number, seed: number) => {
  let h =
    Math.imul(x, 0x27_d4_eb_2d) ^ Math.imul(y, 0x16_56_67_b1) ^ Math.imul(seed, 0x9e_37_79_b1);

  h = Math.imul(h ^ (h >>> 15), 0x85_eb_ca_77);
  h = Math.imul(h ^ (h >>> 13), 0xc2_b2_ae_3d);

  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
};
/* oxlint-enable no-bitwise */

const noise = (x: number, y: number, size: number, seed: number) => {
  const gx = x / size;
  const gy = y / size;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = smooth(gx - ix);
  const fy = smooth(gy - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);

  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
};

/** The seed of one round's map: a new one every round, and none stays none. */
export const roundSeed = (seed: number, round: number) => (seed === 0 ? 0 : seed + round * 7919);

const shopSpots = (seed: number) => {
  if (seed === 0) {
    return [];
  }

  const ux = hash2(5, 9, seed + 80) * 2 - 1;
  const uy = Math.sqrt(1 - ux * ux);
  const spots: Vec[] = [{ x: WORLD_W / 2, y: WORLD_H / 2 }];

  for (const [dx, dy] of [
    [ux, uy],
    [-uy, ux],
    [-ux, -uy],
    [uy, -ux],
  ] as const) {
    spots.push({
      x: Math.round(WORLD_W / 2 + dx * SHOP_RING_R),
      y: Math.round(WORLD_H / 2 + dy * SHOP_RING_R),
    });
  }

  return spots;
};

const wornOut = (base: number) => Math.min(WEAR_MAX, base + WEAR_PAST_OPEN);

const nodeX = (idx: number) => ((idx % GRID) + 0.5) * CELL;
const nodeY = (idx: number) => (Math.floor(idx / GRID) + 0.5) * CELL;

/** Where a node is, px. */
export const nodeSpot = (idx: number) => ({ x: nodeX(idx), y: nodeY(idx) }) satisfies Vec;

const chunkOf = (idx: number) =>
  Math.floor(Math.floor(idx / GRID) / CHUNK) * CHUNKS + Math.floor((idx % GRID) / CHUNK);

/** Keys of every chunk that overlaps a box. */
export const chunksIn = (x0: number, y0: number, x1: number, y1: number) => {
  const keys: number[] = [];
  const last = CHUNKS - 1;

  for (
    let cj = clamp(Math.floor(y0 / CHUNK_PX), 0, last);
    cj <= clamp(Math.floor(y1 / CHUNK_PX), 0, last);
    cj += 1
  ) {
    for (
      let ci = clamp(Math.floor(x0 / CHUNK_PX), 0, last);
      ci <= clamp(Math.floor(x1 / CHUNK_PX), 0, last);
      ci += 1
    ) {
      keys.push(cj * CHUNKS + ci);
    }
  }

  return keys;
};

interface Body {
  x: number;
  y: number;
  r: number;
  ax: number;
  ay: number;
  long: number;
  hollow: number;
  isle: boolean;
}

const fromMiddle = (x: number, y: number) => Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2);

const strew = (seed: number, shops: readonly Vec[]) => {
  const out: Body[] = [];

  for (const [k, kind] of STREWN.entries()) {
    for (let n = 0; n < kind.tries; n += 1) {
      const roll = (salt: number) => hash2(n, k * 16 + salt, seed + 60);
      const x = roll(0) * WORLD_W;
      const y = roll(1) * WORLD_H;
      const r = kind.min + roll(2) * (kind.max - kind.min);
      const long = kind.isle ? 1 + roll(3) * 0.5 : 1;
      const span = r * long;
      const edge = Math.min(x, y, WORLD_W - x, WORLD_H - y);

      const crowded = out.some((b) => {
        const room = b.r * b.long + span + kind.gap;

        return (b.x - x) ** 2 + (b.y - y) ** 2 < room * room;
      });

      const docks = shops.some((s) => Math.hypot(s.x - x, s.y - y) < span + SHOP_CLEAR);
      const fromMid = fromMiddle(x, y);

      const barren =
        !kind.isle && fromMid > RING_2_R / 2 && noise(x, y, 1900, seed + 71) < BARREN_BELOW;

      if (crowded || docks || barren || edge < span + 160 || fromMid < kind.clear + span) {
        continue;
      }

      const ax = roll(4) * 2 - 1;

      out.push({
        ax,
        ay: Math.sqrt(1 - ax * ax),
        hollow: roll(5) < kind.hollow ? r * (0.26 + roll(6) * 0.16) : 0,
        isle: kind.isle,
        long,
        r,
        x,
        y,
      });
    }
  }

  return out;
};

export class Terrain {
  /** 0 = no rock anywhere (the trailer's stage). */
  seed = 0;

  /** The room's rock is known: built, or deliberately empty. */
  ready = false;

  /** Where this map's shops are: the middle of the map, then four round it a
   *  quarter turn apart. */
  shops: readonly Vec[] = [];

  /** Bumped per chunk whenever its rock or ore changes. */
  readonly stamps = new Uint32Array(CHUNKS * CHUNKS);

  /** Free ore by chunk, then by node. */
  readonly loose = new Map<number, Map<number, LooseOre>>();

  /** Chunks cut since they were last written to the room (the host's job). */
  readonly unsaved = new Map<number, { cutAt: number; since: number }>();

  private readonly base = new Int8Array(GRID * GRID).fill(FIELD_FLOOR);

  private readonly wear = new Uint8Array(GRID * GRID);

  private readonly ore = new Uint8Array(GRID * GRID);

  /** Leave the map empty: every query answers open space. */
  empty() {
    this.reset(0);
  }

  /** Strew the rock, largest first. Each kind keeps its `gap` of open space to
   *  everything laid before it, and boulders lie in drifts with nothing at all
   *  between them. */
  build(seed: number) {
    this.reset(seed);

    for (const body of strew(seed, this.shops)) {
      const reach = body.isle ? body.r * body.long * 1.5 + 180 : body.r + 60;
      const i0 = Math.max(0, Math.floor((body.x - reach) / CELL));
      const i1 = Math.min(GRID - 1, Math.floor((body.x + reach) / CELL));
      const j0 = Math.max(0, Math.floor((body.y - reach) / CELL));
      const j1 = Math.min(GRID - 1, Math.floor((body.y + reach) / CELL));

      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          this.buildNode(j * GRID + i, body);
        }
      }
    }
  }

  private reset(seed: number) {
    this.seed = seed;
    this.ready = true;
    this.shops = shopSpots(seed);
    this.base.fill(FIELD_FLOOR);
    this.wear.fill(0);
    this.ore.fill(0);
    this.loose.clear();
    this.unsaved.clear();

    for (let k = 0; k < this.stamps.length; k += 1) {
      this.stamps[k] = (this.stamps[k] ?? 0) + 1;
    }
  }

  private buildNode(idx: number, body: Body) {
    const { seed } = this;
    const x = nodeX(idx);
    const y = nodeY(idx);
    const dx = x - body.x;
    const dy = y - body.y;
    const along = (dx * body.ax + dy * body.ay) / body.long;
    const across = dy * body.ax - dx * body.ay;
    const dist = Math.hypot(along, across);

    if (body.r * 1.5 + 120 < dist) {
      return;
    }

    const wobble =
      (noise(x, y, 70, seed + 11) - 0.5) * 46 + (noise(x, y, 31, seed + 12) - 0.5) * 24;

    let depth = body.r - dist + wobble;

    if (body.isle) {
      const bays = noise(x, y, 360, seed + 1) * 0.7 + noise(x, y, 150, seed + 2) * 0.3 - 0.5;
      const wx = x + (noise(x, y, 420, seed + 31) - 0.5) * 420;
      const wy = y + (noise(x, y, 420, seed + 32) - 0.5) * 420;

      const lane =
        Math.abs(noise(wx * 0.8 + wy * 0.6, wy * 0.8 - wx * 0.6, 760, seed + 4) - 0.5) * 2;

      depth += bays * (body.r * 0.6 + 170) - Math.max(0, 0.12 - lane) * 2600;

      if (body.hollow > 0) {
        const pocket = Math.hypot(dx - body.r * 0.2, dy + body.r * 0.12);
        depth = Math.min(depth, pocket - body.hollow + wobble + bays * body.hollow * 1.8);
      }
    }

    const rim = Math.min(x, y, WORLD_W - x, WORLD_H - y);
    depth = Math.min(depth, (rim - RIM_OPEN) * 0.9 + wobble * 0.5);

    for (const s of this.shops) {
      depth = Math.min(depth, (Math.hypot(s.x - x, s.y - y) - SHOP_CLEAR) * 0.9 + wobble * 0.5);
    }

    const fromMid = fromMiddle(x, y);
    const deep = ramp(fromMid, HUB_R, RING_2_R);
    const deeper = ramp(fromMid, RING_2_R, RING_3_R);
    const grain = noise(x, y, 260, seed + 5) > 0.62 ? 8 : 0;
    const hard = Math.round(24 + deep * 14 + deeper * 14 + grain);
    const solid = Math.max(FIELD_FLOOR, Math.min(hard, Math.round(depth * DEPTH_PER_PX)));

    if (solid > (this.base[idx] ?? FIELD_FLOOR)) {
      this.base[idx] = solid;
      this.ore[idx] = depth > 14 ? this.oreAt(x, y, fromMid, body.isle ? 9 : dist / body.r) : 0;
    }
  }

  private oreAt(x: number, y: number, fromMid: number, heart: number) {
    const { seed } = this;
    const u = x * 0.77 + y * 0.64 + (noise(x, y, 90, seed + 24) - 0.5) * 80;
    const v = y * 0.77 - x * 0.64 + (noise(x, y, 90, seed + 25) - 0.5) * 80;
    const vein = noise(u, v, 120, seed + 21) * 0.72 + noise(v, u, 46, seed + 22) * 0.28;
    const rich = heart < 0.42 ? 0.2 : 0;

    if (vein + rich < 0.67) {
      return 0;
    }

    const pick = noise(u, v, 420, seed + 23);

    if (fromMid > RING_3_R - 300 && pick > 0.66) {
      return ORE_CORE;
    }

    return fromMid > RING_2_R - 500 && pick < 0.46 ? ORE_LUMEN : ORE_IRON;
  }

  /** The shop a body of radius `r` at a point is in, or null. */
  shopAt(x: number, y: number, r = 0) {
    return this.shops.find((s) => Math.hypot(s.x - x, s.y - y) < SHOP_R + r) ?? null;
  }

  /** How solid node (i, j) still is; off the map is open. */
  node(i: number, j: number) {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) {
      return FIELD_FLOOR;
    }

    const idx = j * GRID + i;

    return Math.max(FIELD_FLOOR, (this.base[idx] ?? FIELD_FLOOR) - (this.wear[idx] ?? 0));
  }

  /** How solid the rock is at a point, between its four nodes. */
  sample(x: number, y: number) {
    const gx = x / CELL - 0.5;
    const gy = y / CELL - 0.5;
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const fx = gx - i;
    const fy = gy - j;
    const top = this.node(i, j) * (1 - fx) + this.node(i + 1, j) * fx;
    const low = this.node(i, j + 1) * (1 - fx) + this.node(i + 1, j + 1) * fx;

    return top * (1 - fy) + low * fy;
  }

  solidAt(x: number, y: number) {
    return this.sample(x, y) > 0;
  }

  /** Ore still locked in node (i, j)'s rock, or 0. */
  oreIn(i: number, j: number) {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID || this.node(i, j) <= 0) {
      return 0;
    }

    return this.ore[j * GRID + i] ?? 0;
  }

  /** The nearest seam of one ore still in the rock, or null. Looks at every
   *  third node of the whole map: ask now and then, not every frame. */
  nearestSeam(x: number, y: number, kind: number) {
    let best: Vec | null = null;
    let bestDist = Infinity;

    for (let j = 0; j < GRID; j += SEAM_STRIDE) {
      for (let i = 0; i < GRID; i += SEAM_STRIDE) {
        const idx = j * GRID + i;

        if (this.ore[idx] !== kind || this.node(i, j) <= 0) {
          continue;
        }

        const dist = Math.hypot(nodeX(idx) - x, nodeY(idx) - y);

        if (dist < bestDist) {
          bestDist = dist;
          best = nodeSpot(idx);
        }
      }
    }

    return best;
  }

  /** First rock on the way from one point to another, or null. */
  trace(x0: number, y0: number, x1: number, y1: number) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / TRACE_STEP));

    for (let s = 0; s <= steps; s += 1) {
      const x = x0 + (dx * s) / steps;
      const y = y0 + (dy * s) / steps;

      if (this.solidAt(x, y)) {
        return { x, y } satisfies Vec;
      }
    }

    return null;
  }

  /** Nothing but open space between two points. */
  clear(a: Vec, b: Vec) {
    return this.trace(a.x, a.y, b.x, b.y) === null;
  }

  /** No rock within `r` of a point. */
  openAround(x: number, y: number, r: number) {
    for (let oy = -r; oy <= r; oy += CELL) {
      for (let ox = -r; ox <= r; ox += CELL) {
        if (ox * ox + oy * oy <= r * r && this.solidAt(x + ox, y + oy)) {
          return false;
        }
      }
    }

    return true;
  }

  /** Unit vector out of the rock at a point. */
  normal(x: number, y: number) {
    const gx = this.sample(x + 9, y) - this.sample(x - 9, y);
    const gy = this.sample(x, y + 9) - this.sample(x, y - 9);
    const len = Math.hypot(gx, gy);

    return len < 1e-6 ? null : { x: -gx / len, y: -gy / len };
  }

  /** Push a round body out of the rock. Returns the surface normal it rests
   *  against, or null when it touches nothing. */
  pushOut(body: Vec, r: number) {
    let touched: Vec | null = null;

    for (let pass = 0; pass < 5; pass += 1) {
      const hit = this.deepest(body, r);

      if (!hit) {
        break;
      }

      const n = this.normal(hit.x, hit.y) ?? { x: (body.x - hit.x) / r, y: (body.y - hit.y) / r };
      const step = clamp(hit.depth * 0.5, 0.5, r);
      body.x += n.x * step;
      body.y += n.y * step;
      touched = n;
    }

    return touched;
  }

  private deepest(body: Vec, r: number) {
    let best: { x: number; y: number; depth: number } | null = null;

    for (const [ux, uy] of RIM) {
      const x = body.x + ux * r;
      const y = body.y + uy * r;
      const depth = this.sample(x, y);

      if (depth > 0 && (!best || depth > best.depth)) {
        best = { depth, x, y };
      }
    }

    return best;
  }

  /** The nearest rock within `reach` of a point, or null. */
  nearestRock(x: number, y: number, reach: number) {
    for (let r = CELL / 2; r <= reach; r += CELL / 2) {
      const spokes = Math.max(8, Math.ceil((Math.PI * 2 * r) / CELL));

      for (let s = 0; s < spokes; s += 1) {
        const a = (Math.PI * 2 * s) / spokes;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;

        if (this.solidAt(px, py)) {
          return { x: px, y: py } satisfies Vec;
        }
      }
    }

    return null;
  }

  /** Wear the rock down around a point: `power` at the middle, fading to
   *  nothing at `radius`. Rock is uneven in lumps two nodes wide, so a wall
   *  breaks off in pieces rather than melting back; a cut narrower than a node
   *  takes that node whole. All whole numbers, so every copy agrees. */
  cut(cx: number, cy: number, radius: number, power: number, now: number) {
    const out: CutResult = { broke: [], removed: 0, worn: false };
    const r = clamp(radius, 1, CUT_RADIUS_MAX);
    const p = clamp(power, 1, CUT_POWER_MAX);
    const i0 = Math.max(0, Math.floor((cx - r) / CELL));
    const j0 = Math.max(0, Math.floor((cy - r) / CELL));
    const i1 = Math.min(GRID - 1, Math.ceil((cx + r) / CELL));
    const j1 = Math.min(GRID - 1, Math.ceil((cy + r) / CELL));

    for (let j = j0; j <= j1; j += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const dx = (i + 0.5) * CELL - cx;
        const dy = (j + 0.5) * CELL - cy;
        const far = (dx * dx + dy * dy) / (r * r);

        if (far < 1) {
          const lump = hash2(Math.floor(i / 2), Math.floor(j / 2), LUMP_SEED);
          const give = r < CELL ? 1 : 0.5 + lump;
          this.wearNode(
            j * GRID + i,
            Math.round(p * Math.min(1, (1 - far) * 1.35) * give),
            now,
            out,
          );
        }
      }
    }

    return out;
  }

  /** Rock near a cut that no longer hangs on to anything bigger than a few
   *  nodes, by index. */
  slivers(cx: number, cy: number, radius: number) {
    const out: number[] = [];
    const seen = new Set<number>();
    const i0 = Math.max(0, Math.floor((cx - radius) / CELL) - 1);
    const j0 = Math.max(0, Math.floor((cy - radius) / CELL) - 1);
    const i1 = Math.min(GRID - 1, Math.ceil((cx + radius) / CELL) + 1);
    const j1 = Math.min(GRID - 1, Math.ceil((cy + radius) / CELL) + 1);

    for (let j = j0; j <= j1; j += 1) {
      for (let i = i0; i <= i1; i += 1) {
        if (!seen.has(j * GRID + i) && this.node(i, j) > 0) {
          out.push(...this.sliverAt(j * GRID + i, seen));
        }
      }
    }

    return out;
  }

  private sliverAt(from: number, seen: Set<number>) {
    const piece = [from];
    seen.add(from);
    let anchored = false;

    for (const idx of piece) {
      for (const step of [1, -1, GRID, -GRID]) {
        const next = idx + step;

        if (this.node(next % GRID, Math.floor(next / GRID)) <= 0 || piece.includes(next)) {
          continue;
        }

        if (seen.has(next) || piece.length >= SLIVER_NODES) {
          anchored = true;
          break;
        }

        seen.add(next);
        piece.push(next);
      }

      if (anchored) {
        break;
      }
    }

    return anchored ? [] : piece;
  }

  private wearNode(idx: number, amount: number, now: number, out: CutResult) {
    const base = this.base[idx] ?? 0;
    const was = this.wear[idx] ?? 0;

    if (base <= 0 || was === WEAR_TAKEN || amount <= 0) {
      return;
    }

    const next = Math.min(wornOut(base), was + amount);

    if (next === was) {
      return;
    }

    out.worn = true;
    out.removed += Math.max(0, Math.min(base, next) - Math.min(base, was));

    if (was < base && next >= base) {
      out.broke.push(idx);
    }

    this.setWear(idx, next, now);
  }

  private setWear(idx: number, next: number, now: number) {
    const base = this.base[idx] ?? 0;
    const was = this.wear[idx] ?? 0;
    this.wear[idx] = next;
    const kind = this.ore[idx] ?? 0;

    if (kind !== 0 && base > 0) {
      if (next === WEAR_TAKEN) {
        this.loose.get(chunkOf(idx))?.delete(idx);
      } else if (was < base && next >= base) {
        this.free({ bornAt: now, idx, kind, x: nodeX(idx), y: nodeY(idx) });
      }
    }

    this.touch(idx, now);
  }

  private free(piece: LooseOre) {
    const key = chunkOf(piece.idx);
    const held = this.loose.get(key);

    if (held) {
      held.set(piece.idx, piece);
    } else {
      this.loose.set(key, new Map([[piece.idx, piece]]));
    }
  }

  /** Loose ore within `r` of a point (square reach, by chunk). */
  looseNear(x: number, y: number, r: number) {
    const out: LooseOre[] = [];

    for (const key of chunksIn(x - r, y - r, x + r, y + r)) {
      for (const piece of this.loose.get(key)?.values() ?? []) {
        out.push(piece);
      }
    }

    return out;
  }

  private touch(idx: number, now: number) {
    const i = idx % GRID;
    const j = Math.floor(idx / GRID);

    for (let cj = Math.ceil((j - DRAW_PAST) / CHUNK); cj <= Math.floor((j + 1) / CHUNK); cj += 1) {
      for (
        let ci = Math.ceil((i - DRAW_PAST) / CHUNK);
        ci <= Math.floor((i + 1) / CHUNK);
        ci += 1
      ) {
        if (ci >= 0 && cj >= 0 && ci < CHUNKS && cj < CHUNKS) {
          const k = cj * CHUNKS + ci;
          this.stamps[k] = (this.stamps[k] ?? 0) + 1;
        }
      }
    }

    const key = chunkOf(idx);
    const held = this.unsaved.get(key);

    if (held) {
      held.cutAt = now;
    } else {
      this.unsaved.set(key, { cutAt: now, since: now });
    }
  }

  /** Someone scooped the ore from this node: gone from every copy. */
  take(idx: number, now: number) {
    if ((this.ore[idx] ?? 0) !== 0 && this.wear[idx] !== WEAR_TAKEN) {
      this.setWear(idx, WEAR_TAKEN, now);
    }
  }

  /** A chunk's wear as text: one character a node, with runs of untouched
   *  rock and runs of fully opened rock folded. Empty when nothing there was
   *  ever cut. */
  encodeChunk(key: number) {
    let out = "";
    let mark = ZERO_RUN;
    let run = 0;
    let any = false;

    const flush = () => {
      if (run > 0) {
        out += mark + ALPHABET.charAt(run - 1);
        run = 0;
      }
    };

    for (const idx of chunkNodes(key)) {
      const wear = this.wear[idx] ?? 0;
      any ||= wear > 0;
      const folded = this.foldOf(idx, wear, run > 0 ? mark : ZERO_RUN);

      if (folded === null) {
        flush();
        out += ALPHABET.charAt(wear);
        continue;
      }

      if (folded !== mark || run === 64) {
        flush();
        mark = folded;
      }

      run += 1;
    }

    flush();

    return any ? out : "";
  }

  private foldOf(idx: number, wear: number, open: string) {
    const base = this.base[idx] ?? 0;

    if (base <= 0) {
      return open;
    }

    if (wear === 0) {
      return ZERO_RUN;
    }

    return wear === wornOut(base) ? OPEN_RUN : null;
  }

  /** Take in a saved chunk: each node keeps the larger wear. */
  mergeChunk(key: number, text: string, now: number) {
    if (key < 0 || key >= CHUNKS * CHUNKS) {
      return;
    }

    const nodes = chunkNodes(key);
    let n = 0;

    for (let i = 0; i < text.length && n < nodes.length; i += 1) {
      const c = text.charAt(i);
      const folded = c === ZERO_RUN || c === OPEN_RUN;
      let count = 1;

      if (folded) {
        i += 1;
        count = (CODES.get(text.charAt(i)) ?? 0) + 1;
      }

      for (; count > 0 && n < nodes.length; count -= 1, n += 1) {
        const idx = nodes[n] ?? 0;
        const base = this.base[idx] ?? 0;
        const worn = c === OPEN_RUN ? wornOut(base) : 0;
        const theirs = folded ? worn : (CODES.get(c) ?? 0);

        if (base > 0 && theirs > (this.wear[idx] ?? 0)) {
          this.setWear(idx, theirs, now);
        }
      }
    }
  }

  /** Every chunk that holds a cut (a new host re-checks them all). */
  cutChunks() {
    const keys: number[] = [];

    for (let key = 0; key < CHUNKS * CHUNKS; key += 1) {
      if (chunkNodes(key).some((idx) => (this.wear[idx] ?? 0) > 0)) {
        keys.push(key);
      }
    }

    return keys;
  }
}

const RIM: readonly (readonly [number, number])[] = Array.from({ length: 12 }, (_, i) => {
  const a = (Math.PI * 2 * i) / 12;

  return [Math.cos(a), Math.sin(a)] as const;
});

const chunkNodes = (key: number) => {
  const i0 = (key % CHUNKS) * CHUNK;
  const j0 = Math.floor(key / CHUNKS) * CHUNK;
  const out: number[] = [];

  for (let j = j0; j < j0 + CHUNK; j += 1) {
    for (let i = i0; i < i0 + CHUNK; i += 1) {
      out.push(j * GRID + i);
    }
  }

  return out;
};
