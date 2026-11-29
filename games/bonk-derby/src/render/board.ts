import type * as THREE from "three";

import { MeshBuilder, FLAG, TEXTURED } from "../pixel/mesh-builder";
import { BASE, RAMP, tone } from "../pixel/palette";
import type { BoardMap, PixelStage } from "../pixel/stage";
import { CL, DESK_Y, edgeDistance, holeDistance, narrowed } from "../sim/arena";
import type { Arena, Block, HazardDef } from "../sim/arena";
import { hazardGone } from "../sim/hazards";

const TEXELS = 16;
const MARGIN = 0.5;

/** The desk the board stands on: how far a car falls before it is gone. */
export const TABLE_Y = DESK_Y;
const BORDER = 0.95;

const LINE = 0.16;
const CELL = 0.2;
const COARSE = 8;
const BLOCK = 8;
const BLOCK_REACH = (BLOCK / TEXELS) * 0.75;

const CORE = 1;
const END = 2;

const hash = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43_758.5453;

  return v - Math.floor(v);
};

const wrap = (v: number, period: number) => ((v % period) + period) % period;

const laneMark = (hazard: HazardDef, x: number, z: number) => {
  if (hazard.kind !== "piston") {
    return 0;
  }

  const fx = Math.cos(hazard.a);
  const fz = Math.sin(hazard.a);
  const along = (x - hazard.x) * fx + (z - hazard.z) * fz;
  const across = Math.abs(-(x - hazard.x) * fz + (z - hazard.z) * fx);

  if (along < 2.4 || along > hazard.reach + 1.5 || across > 2) {
    return 0;
  }

  if (across > 1.78) {
    return 1;
  }

  return wrap(along - across * 0.75, 2.4) < 0.55 && across < 1.45 ? 2 : 0;
};

const markReach = (hazard: HazardDef) => {
  if (hazard.kind === "piston") {
    return hazard.reach + 4;
  }

  return hazard.kind === "sweeper" ? hazard.length + 1 : 0;
};

interface Near {
  hazards: readonly HazardDef[];
  pads: readonly (readonly [number, number])[];
}

const ringMark = (x: number, z: number, cx: number, cz: number, r: number, width: number) =>
  Math.abs(Math.hypot(x - cx, z - cz) - r) < width;

type Field = (arena: Arena, x: number, z: number) => number;

const cross = (x0: number, z0: number, f0: number, x1: number, z1: number, f1: number) => {
  const t = f0 / (f0 - f1);

  return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t] as const;
};

const stepsOf = (half: number) => {
  const out: number[] = [];

  for (let v = -half - CELL; v < half + CELL; v += CELL) {
    out.push(v);
  }

  return out;
};

const contour = (arena: Arena, over: Field) => {
  const { halfX, halfZ } = arena;
  const runs: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number }[] = [];

  const xs = stepsOf(halfX);
  const zs = stepsOf(halfZ);
  const reach = CELL * COARSE;

  const live = (i: number, j: number) => {
    const cx = (xs[i] ?? 0) + reach / 2;
    const cz = (zs[j] ?? 0) + reach / 2;

    return i % COARSE === 0 && Math.abs(over(arena, cx, cz)) < reach
      ? narrowed(arena, cx, cz, reach)
      : null;
  };

  const rows = zs.map((_z, j) => (j % COARSE === 0 ? xs.map((_x, i) => live(i, j)) : []));

  for (const [j, z] of zs.entries()) {
    const row = rows[j - (j % COARSE)] ?? [];

    for (const [i, x] of xs.entries()) {
      const local = row[i - (i % COARSE)];

      if (!local) {
        continue;
      }

      const field = (px: number, pz: number) => over(local, px, pz);

      const f = [field(x, z), field(x + CELL, z), field(x + CELL, z + CELL), field(x, z + CELL)];

      const corners = [
        [x, z],
        [x + CELL, z],
        [x + CELL, z + CELL],
        [x, z + CELL],
      ] as const;

      const cuts: (readonly [number, number])[] = [];

      for (let k = 0; k < 4; k += 1) {
        const n = (k + 1) % 4;
        const fi = f[k] ?? 0;
        const fj = f[n] ?? 0;
        const [xi, zi] = corners[k] ?? [0, 0];
        const [xj, zj] = corners[n] ?? [0, 0];

        if (fi > 0 !== fj > 0) {
          cuts.push(cross(xi, zi, fi, xj, zj, fj));
        }
      }

      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const [ax, az] = cuts[k] ?? [0, 0];
        const [bx, bz] = cuts[k + 1] ?? [0, 0];
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;
        const gx = field(mx + 0.3, mz) - field(mx - 0.3, mz);
        const gz = field(mx, mz + 0.3) - field(mx, mz - 0.3);
        const length = Math.hypot(gx, gz) || 1;
        runs.push({ ax, az, bx, bz, nx: -gx / length, nz: -gz / length });
      }
    }
  }

  return runs;
};

const BANDS = [
  { from: 0, step: BASE + 2, to: 0.28 },
  { from: 0.28, step: BASE, to: 1.6 },
  { from: 1.6, step: BASE - 2, to: 1.74 },
  { from: 1.74, step: BASE - 1, to: 3.3 },
  { from: 3.3, step: BASE - 3, to: 3.44 },
  { from: 3.44, step: BASE - 2, to: -TABLE_Y },
] as const;

const wall = (b: MeshBuilder, arena: Arena, over: Field) => {
  b.part();

  for (const run of contour(arena, over)) {
    for (const band of BANDS) {
      b.quad(
        [run.ax, -band.from, run.az],
        [run.bx - run.ax, 0, run.bz - run.az],
        [0, band.from - band.to, 0],
        [run.nx, 0, run.nz],
        { tone: tone(RAMP.stone, band.step) },
      );
    }
  }
};

const PIPS = [
  [0, 0],
  [-0.3, -0.3],
  [0.3, 0.3],
  [-0.3, 0.3],
  [0.3, -0.3],
] as const;

const die = (b: MeshBuilder, x: number, z: number, yaw: number, pips: number) => {
  b.at(x, TABLE_Y, z, yaw).part();
  b.box(0, 0.6, 0, 1.2, 1.2, 1.2, {
    at: (px, py, pz) =>
      py > 1.15 && PIPS.slice(0, pips).some(([ox, oz]) => Math.hypot(px - ox, pz - oz) < 0.13)
        ? tone(RAMP.iron, BASE - 1)
        : -1,
    tone: tone(RAMP.cream, BASE + 1),
  });
};

const cone = (b: MeshBuilder, x: number, z: number) => {
  b.at(x, TABLE_Y, z).part();
  b.box(0, 0.08, 0, 1.5, 0.16, 1.5, { tone: tone(RAMP.orange, BASE - 1) });
  b.cone(0, 0.5, 0, 0.58, 0.4, 0.7, { tone: tone(RAMP.orange, BASE) });
  b.cone(0, 1.05, 0, 0.4, 0.28, 0.4, { tone: tone(RAMP.cream, BASE + 2) });
  b.cone(0, 1.55, 0, 0.28, 0.12, 0.6, { tone: tone(RAMP.orange, BASE) });
};

const pencil = (b: MeshBuilder, x: number, z: number, yaw: number, ramp: number) => {
  b.at(x, TABLE_Y, z, yaw).part();
  b.cylinder(0, 0.3, 0, 0.3, 7, { tone: tone(ramp, BASE) }, "x");
  b.part();
  b.cylinder(-3.9, 0.3, 0, 0.31, 0.8, { tone: tone(RAMP.steel, BASE + 1) }, "x");
  b.part();
  b.cylinder(-4.6, 0.3, 0, 0.3, 0.6, { tone: tone(RAMP.pink, BASE + 1) }, "x");
  b.part();
  b.cone(3.9, 0.3, 0, 0.3, 0.1, 0.8, { tone: tone(RAMP.cream, BASE) }, "x");
  b.cone(4.4, 0.3, 0, 0.1, 0.01, 0.2, { tone: tone(RAMP.iron, BASE - 2) }, "x");
};

const cards = (b: MeshBuilder, x: number, z: number, yaw: number) => {
  for (const [i, ramp] of [RAMP.blue, RAMP.red, RAMP.cream].entries()) {
    b.at(x + i * 0.35, TABLE_Y + i * 0.07, z - i * 0.25, yaw + i * 0.22).part();
    b.box(0, 0.035, 0, 2.2, 0.07, 3.2, {
      at: (px, _py, pz) =>
        Math.abs(px) > 0.92 || Math.abs(pz) > 1.42 ? tone(RAMP.white, BASE + 2) : -1,
      tone: tone(ramp, BASE),
    });
  }
};

const pot = (b: MeshBuilder, x: number, z: number, ramp: number) => {
  b.at(x, TABLE_Y, z).part();
  b.cylinder(0, 0.25, 0, 1.2, 0.5, { tone: tone(RAMP.steel, BASE + 1) });
  b.cylinder(0, 0.8, 0, 1.2, 0.6, { tone: tone(ramp, BASE) });
  b.cylinder(0, 1.35, 0, 1.2, 0.5, { tone: tone(RAMP.steel, BASE + 1) });
  b.part();
  b.cylinder(0, 1.64, 0, 1.28, 0.12, { tone: tone(RAMP.steel, BASE + 2) });
  b.cylinder(0, 1.72, 0, 1.02, 0.06, { tone: tone(ramp, BASE + 1) });
};

const RAIL = tone(RAMP.iron, BASE);

const standBlock = (b: MeshBuilder, block: Block) => {
  const { h, hx, hz } = block;
  b.at(block.x, 0, block.z, block.a).part();

  if (block.kind === "wall") {
    b.box(0, h / 2, 0, hx * 2, h, hz * 2, {
      at: (x, y) => {
        if (y > h - 0.16) {
          return tone(RAMP.cream, BASE + 2);
        }

        return wrap(x + y, 1.5) < 0.75 ? tone(RAMP.hazard, BASE) : -1;
      },
      tone: RAIL,
    });
    b.part();

    for (const end of [-hx, hx]) {
      b.cylinder(end, (h + 0.2) / 2, 0, hz + 0.18, h + 0.2, { tone: tone(RAMP.red, BASE) });
    }

    return;
  }

  const slope = Math.hypot(h, hx * 2);
  b.patch(
    [-hx, 0.03, -hz],
    [-hx, 0.03, hz],
    [hx, h, hz],
    [hx, h, -hz],
    [-h / slope, (hx * 2) / slope, 0],
    {
      at: (x, _y, z) => {
        if (Math.abs(z) > hz - 0.3) {
          return tone(RAMP.cream, BASE + 2);
        }

        return wrap(x - Math.abs(z) * 0.7, 1.7) < 0.6 ? tone(RAMP.hazard, BASE + 1) : -1;
      },
      flags: FLAG.flat,
      tone: tone(RAMP.iron, BASE + 1),
    },
  );
  b.part();
  b.quad([hx, 0, -hz], [0, 0, hz * 2], [0, h, 0], [1, 0, 0], {
    at: (_x, y, z) => (wrap(z + y, 1.2) < 0.6 ? tone(RAMP.hazard, BASE - 1) : -1),
    tone: tone(RAMP.iron, BASE - 1),
  });

  for (const side of [-hz, hz]) {
    b.patch([-hx, 0, side], [hx, 0, side], [hx, h, side], [hx, h, side], [0, 0, Math.sign(side)], {
      tone: tone(RAMP.iron, BASE - (side > 0 ? 0 : 2)),
    });
  }
};

const dress = (b: MeshBuilder, arena: Arena) => {
  const x = arena.halfX;
  const z = arena.halfZ;
  cone(b, -x - 2.6, -z - 1.4);
  cone(b, x + 2.8, -z + 2.2);
  cone(b, -x - 3, z - 3);
  cone(b, x + 2.4, z + 0.6);
  die(b, -x + 4, z + 4.2, 0.5, 5);
  die(b, -x + 6.2, z + 5.2, 1.1, 3);
  die(b, x + 3.4, -4, 0.2, 4);
  pencil(b, 6, -z - 4.6, 0.12, RAMP.yellow);
  pencil(b, -x - 5.4, 2, 1.45, RAMP.cyan);
  cards(b, x - 6, z + 5.4, 0.3);
  cards(b, -11, -z - 5.6, -0.4);
  pot(b, x + 4.2, 6, RAMP.red);
  pot(b, -x - 4.6, -8.5, RAMP.blue);
  pot(b, 14, -z - 4.8, RAMP.green);
  b.at(0, 0, 0);
};

const tileOf = (id: string) => {
  if (id === "ring-road") {
    return RAMP.frost;
  }

  return id === "twin-decks" ? RAMP.sage : RAMP.tile;
};

export class Board {
  /** Everything that stays put. */
  readonly solids: THREE.BufferGeometry[];
  readonly map: BoardMap;
  private readonly endsTop: THREE.BufferGeometry;
  private readonly endsSides: THREE.BufferGeometry;
  private readonly arena: Arena;
  private readonly pads: readonly (readonly [number, number])[];
  private readonly tile: number;

  constructor(arena: Arena) {
    this.arena = arena;
    this.pads = arena.def.pads;
    this.tile = tileOf(arena.def.id);
    this.map = this.paint();
    const core = new MeshBuilder();
    this.top(core, CORE);
    wall(core, arena, (local, x, z) => edgeDistance(local, x, z, true));
    this.floorPits(core, false);
    this.housePistons(core, false);
    this.standBlocks(core, false);
    const ends = new MeshBuilder();
    this.top(ends, END);
    this.endsTop = ends.build();
    const sides = new MeshBuilder();
    wall(sides, arena, (local, x, z) =>
      Math.min(edgeDistance(local, x, z), -edgeDistance(local, x, z, true)),
    );
    this.floorPits(sides, true);
    this.housePistons(sides, true);
    this.standBlocks(sides, true);
    this.endsSides = sides.build();
    this.solids = [core.build(), this.room()];
  }

  /** Put the ends on stage: `drop` is how far they have fallen, `flash` shows them lit up. */
  drawEnds(stage: PixelStage, drop: number, flash: boolean) {
    if (drop > 60) {
      return;
    }

    const place = { x: 0, y: -drop, yaw: 0, z: 0 };
    stage.draw(this.endsTop, { ...place, mono: flash, ramp: RAMP.hazard });
    stage.draw(this.endsSides, place);
  }

  private standBlocks(b: MeshBuilder, rim: boolean) {
    for (const block of this.arena.def.blocks) {
      if (edgeDistance(this.arena, block.x, block.z, true) <= 0 === rim) {
        standBlock(b, block);
      }
    }

    b.at(0, 0, 0);
  }

  private top(b: MeshBuilder, piece: number) {
    const { map } = this;
    b.part();
    b.quad(
      [map.x, 0, map.z],
      [0, 0, map.height / map.scale],
      [map.width / map.scale, 0, 0],
      [0, 1, 0],
      { tone: tone(TEXTURED, piece) },
    );
  }

  private tileAt(x: number, z: number, late: number, near: Near) {
    const dropping = late <= 0;
    const ramp = dropping ? RAMP.stone : this.tile;

    for (const hazard of near.hazards) {
      const lane = laneMark(hazard, x, z);

      if (lane > 0) {
        return tone(lane === 1 ? RAMP.iron : RAMP.hazard, lane === 1 ? BASE + 1 : BASE);
      }

      const swept =
        hazard.kind === "sweeper" && ringMark(x, z, hazard.x, hazard.z, hazard.length + 0.8, 0.16);

      if (swept) {
        return tone(RAMP.red, BASE);
      }
    }

    for (const [px, pz] of near.pads) {
      const ax = Math.abs(x - px);
      const az = Math.abs(z - pz);
      const corner = Math.max(ax, az) < 2 && Math.max(ax, az) > 1.78 && Math.min(ax, az) > 1;

      if (corner || (ax < LINE / 2 && az < 0.5) || (az < LINE / 2 && ax < 0.5)) {
        return tone(RAMP.iron, BASE + 2);
      }
    }

    if (wrap(x, CL) < LINE || wrap(z, CL) < LINE) {
      return tone(ramp, BASE - 1);
    }

    const fleck = hash(Math.floor(x * 5), Math.floor(z * 5));

    return tone(ramp, BASE + (dropping ? 0 : 1) - (fleck > 0.996 ? 1 : 0));
  }

  private texelAt(local: Arena, x: number, z: number, d: number, late: number, near: Near) {
    if (d < LINE) {
      return tone(RAMP.cream, BASE + 2);
    }

    if (d < BORDER) {
      if (holeDistance(local, x, z) > d + 0.01) {
        return tone(RAMP.iron, d < BORDER - 0.2 ? BASE + 1 : BASE - 1);
      }

      return wrap(x + z, 1.5) < 0.75 ? tone(RAMP.hazard, BASE) : tone(RAMP.iron, BASE);
    }

    if (d < BORDER + LINE) {
      return tone(RAMP.iron, BASE - 1);
    }

    if (late > 0 && late < 0.36) {
      return wrap(x + z, 1.6) < 0.8 ? tone(RAMP.red, BASE) : tone(RAMP.cream, BASE + 1);
    }

    return this.tileAt(x, z, late, near);
  }

  private nearTo(x: number, z: number) {
    const { arena } = this;

    return {
      hazards: arena.def.hazards.filter(
        (hazard) => Math.hypot(hazard.x - x, hazard.z - z) < markReach(hazard) + BLOCK_REACH,
      ),
      pads: this.pads.filter(([px, pz]) => Math.hypot(px - x, pz - z) < 2.9 + BLOCK_REACH),
    } satisfies Near;
  }

  private paint() {
    const { arena } = this;
    const x0 = -arena.halfX - MARGIN;
    const z0 = -arena.halfZ - MARGIN;
    const width = Math.ceil((arena.halfX + MARGIN) * 2 * TEXELS);
    const height = Math.ceil((arena.halfZ + MARGIN) * 2 * TEXELS);
    const bytes = new Uint8Array(width * height * 4);

    const put = (i: number, j: number, picked: number, late: number) => {
      const o = (j * width + i) * 4;
      const ramp = Math.floor(picked / 8);
      const plain = ramp === this.tile || ramp === RAMP.stone;
      bytes[o] = ramp;
      bytes[o + 1] = picked % 8;
      bytes[o + 2] = plain ? FLAG.floor : FLAG.floor + FLAG.flat;
      bytes[o + 3] = late > 0 ? CORE : END;
    };

    const texel = (local: Arena, i: number, j: number, near: Near) => {
      const x = x0 + (i + 0.5) / TEXELS;
      const z = z0 + (j + 0.5) / TEXELS;
      const d = edgeDistance(local, x, z);

      if (d > 0) {
        const late = edgeDistance(local, x, z, true);
        put(i, j, this.texelAt(local, x, z, d, late, near), late);
      }
    };

    const plain = (i: number, j: number, late: number, near: Near) => {
      put(i, j, this.tileAt(x0 + (i + 0.5) / TEXELS, z0 + (j + 0.5) / TEXELS, late, near), late);
    };

    for (let j0 = 0; j0 < height; j0 += BLOCK) {
      for (let i0 = 0; i0 < width; i0 += BLOCK) {
        const cx = x0 + (i0 + BLOCK / 2) / TEXELS;
        const cz = z0 + (j0 + BLOCK / 2) / TEXELS;
        const d = edgeDistance(arena, cx, cz);

        if (d > -BLOCK_REACH) {
          const late = edgeDistance(arena, cx, cz, true);
          const clear = d > BORDER + LINE + BLOCK_REACH;
          const inner = clear && (late > 0.36 + BLOCK_REACH || late < -BLOCK_REACH);
          const near = this.nearTo(cx, cz);
          const local = inner ? arena : narrowed(arena, cx, cz, BLOCK_REACH);

          for (let j = j0; j < Math.min(height, j0 + BLOCK); j += 1) {
            for (let i = i0; i < Math.min(width, i0 + BLOCK); i += 1) {
              if (inner) {
                plain(i, j, late, near);
              } else {
                texel(local, i, j, near);
              }
            }
          }
        }
      }
    }

    return { bytes, height, scale: TEXELS, width, x: x0, z: z0 } satisfies BoardMap;
  }

  private floorPits(b: MeshBuilder, rim: boolean) {
    const { arena } = this;
    const whole = { ...arena, def: { ...arena.def, holes: [] } };
    b.part();

    for (const hole of arena.def.holes.filter(
      (each) => edgeDistance(whole, each.x, each.z, true) <= 0 === rim,
    )) {
      const hx = hole.kind === "box" ? hole.hx : hole.r;
      const hz = hole.kind === "box" ? hole.hz : hole.r;
      b.quad(
        [hole.x - hx, TABLE_Y + 0.04, hole.z - hz],
        [0, 0, hz * 2],
        [hx * 2, 0, 0],
        [0, 1, 0],
        { flags: FLAG.unlit + FLAG.noOutline, tone: tone(RAMP.iron, 0) },
      );
    }
  }

  private housePistons(b: MeshBuilder, rim: boolean) {
    for (const hazard of this.arena.def.hazards) {
      if (hazard.kind === "piston" && hazardGone(this.arena, hazard, true) === rim) {
        b.at(hazard.x, 0, hazard.z, hazard.a).part();
        b.box(-0.6, 0.2, 0, 4.4, 3.2, 4.4, {
          at: (_x, y, z) => {
            if (Math.abs(Math.abs(z) - 1.9) < 0.12 || y > 1.5) {
              return tone(RAMP.iron, BASE + 1);
            }

            return wrap(y, 0.5) < 0.16 ? tone(RAMP.iron, BASE - 2) : -1;
          },
          tone: tone(RAMP.iron, BASE - 1),
        });
        b.part();
        b.box(-0.6, 1.95, 0, 4.7, 0.3, 4.7, {
          at: (x, _y, z) => (wrap(x + z, 1.2) < 0.6 ? tone(RAMP.iron, BASE - 1) : -1),
          tone: tone(RAMP.hazard, BASE),
        });
        b.part();
        b.box(1.5, 0.9, 0, 0.5, 1.5, 2.6, { tone: tone(RAMP.black, BASE - 1) });
      }
    }

    b.at(0, 0, 0);
  }

  private room() {
    const b = new MeshBuilder();
    b.part();
    b.quad([-260, TABLE_Y, -240], [0, 0, 480], [520, 0, 0], [0, 1, 0], {
      flags: FLAG.soft + FLAG.noShadow,
      tone: tone(RAMP.sand, BASE),
    });
    dress(b, this.arena);

    return b.build();
  }
}
