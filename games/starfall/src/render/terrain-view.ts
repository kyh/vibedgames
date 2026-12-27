import type Phaser from "phaser";
import { BlendModes, Geom } from "phaser";
import type { Vec } from "../shared/constants.ts";
import { WORLD_H, WORLD_W } from "../shared/constants.ts";
import { CELL, CHUNK, CHUNKS, CHUNK_PX, chunksIn } from "../shared/terrain.ts";
import type { Terrain } from "../shared/terrain.ts";
import { ORE_SPECS } from "../shared/ore.ts";
import { FLIGHT_MS } from "../sys/cargo.ts";
import type { Cargo } from "../sys/cargo.ts";
import type { HotCut, Rocks } from "../sys/rocks.ts";
import { hexCss, lerpTint } from "./tint.ts";

const DEPTH = 3;
const VIEW_PAD = 24;
const MARGIN = 340;
const MARGIN_PER_FRAME = 1;
const MAX_SLOTS = 96;

const SPAN = CHUNK + 3;

const RINGS: readonly (readonly [number, string, string])[] = [
  [0, "#0a1529", "#f4f8ff"],
  [0.36, "#0b142c", "#e6efff"],
  [0.62, "#0f1230", "#d9d6ff"],
  [1, "#150f31", "#e5c9ff"],
];

const DEPTH_LINES: readonly (readonly [number, number])[] = [
  [11, 0.2],
  [21, 0.12],
];

const HOT_MS = 420;
const HOT_A = 0xff_f1_d0;
const HOT_B = 0xff_6a_2a;

interface Slot {
  key: number;
  stamp: number;
  image: Phaser.GameObjects.Image;
  texture: Phaser.Textures.CanvasTexture;
  seenAt: number;
}

interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

const scatter = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43_758.5453;

  return v - Math.floor(v);
};

const walkCell = (
  v: readonly [number, number, number, number],
  level: number,
  corner: ((x: number, y: number, first: boolean) => void) | null,
  edge: ((ax: number, ay: number, bx: number, by: number) => void) | null,
) => {
  let first = true;
  let outX = 0;
  let outY = 0;
  let open = false;
  let startX = 0;
  let startY = 0;
  let closing = false;

  for (let k = 0; k < 4; k += 1) {
    const [x0, y0] = CORNERS[k] ?? [0, 0];
    const [x1, y1] = CORNERS[(k + 1) % 4] ?? [0, 0];
    const a = (v[k] ?? 0) - level;
    const b = (v[(k + 1) % 4] ?? 0) - level;

    if (a > 0) {
      corner?.(x0, y0, first);
      first = false;
    }

    if (a > 0 === b > 0) {
      continue;
    }

    const t = a / (a - b);
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    corner?.(x, y, first);
    first = false;

    if (a > 0) {
      outX = x;
      outY = y;
      open = true;
    } else if (open) {
      edge?.(outX, outY, x, y);
      open = false;
    } else {
      startX = x;
      startY = y;
      closing = true;
    }
  }

  if (open && closing) {
    edge?.(outX, outY, startX, startY);
  }
};

const CORNERS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/**
 * The rock on screen. Each chunk near the camera is drawn once to its own
 * canvas and again only when something in it is cut; freshly cut edges glow
 * and loose ore bobs in two layers redrawn every frame.
 */
export class TerrainView {
  private readonly scene: Phaser.Scene;

  private readonly rocks: Rocks;

  private readonly cargo: Cargo;

  private readonly terrain: Terrain;

  private readonly slots = new Map<number, Slot>();

  private readonly spare: Slot[] = [];

  private made = 0;

  private readonly hotGfx: Phaser.GameObjects.Graphics;

  private readonly oreGfx: Phaser.GameObjects.Graphics;

  private readonly hotSegs = new WeakMap<HotCut, Seg[]>();

  private readonly nodes = new Float32Array(SPAN * SPAN);

  private readonly near = new Geom.Rectangle();

  constructor(scene: Phaser.Scene, rocks: Rocks, cargo: Cargo) {
    this.scene = scene;
    this.rocks = rocks;
    this.cargo = cargo;
    this.terrain = rocks.terrain;
    this.hotGfx = scene.add
      .graphics()
      .setDepth(DEPTH + 0.2)
      .setBlendMode(BlendModes.ADD);
    this.oreGfx = scene.add
      .graphics()
      .setDepth(DEPTH + 0.4)
      .setBlendMode(BlendModes.ADD);
  }

  update(now: number, hull: Vec) {
    const { terrain } = this;

    if (!terrain.ready || terrain.seed === 0) {
      return;
    }

    const cam = this.scene.cameras.main;
    const w = cam.width / cam.zoom + VIEW_PAD * 2;
    const h = cam.height / cam.zoom + VIEW_PAD * 2;
    this.near.setTo(
      cam.scrollX + cam.width / 2 - w / 2,
      cam.scrollY + cam.height / 2 - h / 2,
      w,
      h,
    );
    const { x, y, right, bottom } = this.near;

    for (const key of chunksIn(x - CELL / 2, y - CELL / 2, right, bottom)) {
      this.show(key, now);
    }

    let spareDraws = MARGIN_PER_FRAME;

    for (const key of chunksIn(x - MARGIN, y - MARGIN, right + MARGIN, bottom + MARGIN)) {
      const slot = this.slots.get(key);

      if (spareDraws > 0 && slot?.stamp !== terrain.stamps[key]) {
        this.show(key, now);
        spareDraws -= 1;
      } else if (slot) {
        slot.seenAt = now;
      }
    }

    this.recycle(now);
    this.drawHot(now);
    this.drawOre(now, hull);
  }

  private show(key: number, now: number) {
    let slot = this.slots.get(key);
    const stamp = this.terrain.stamps[key] ?? 0;

    if (!slot) {
      slot = this.spare.pop() ?? this.makeSlot();
      slot.key = key;
      slot.stamp = -1;
      slot.image.setPosition(
        (key % CHUNKS) * CHUNK_PX + CELL / 2,
        Math.floor(key / CHUNKS) * CHUNK_PX + CELL / 2,
      );
      this.slots.set(key, slot);
    }

    slot.seenAt = now;

    if (slot.stamp !== stamp) {
      slot.stamp = stamp;
      this.draw(slot);
    }
  }

  private makeSlot() {
    this.made += 1;
    const name = `rock-${this.made}`;
    const texture = this.scene.textures.createCanvas(name, CHUNK_PX, CHUNK_PX);

    if (!texture) {
      throw new Error("no canvas for the rock");
    }

    const image = this.scene.add.image(0, 0, name).setOrigin(0).setDepth(DEPTH).setVisible(false);

    return { image, key: -1, seenAt: 0, stamp: -1, texture } satisfies Slot;
  }

  private recycle(now: number) {
    if (this.slots.size <= MAX_SLOTS) {
      return;
    }

    const oldest = [...this.slots.values()]
      .filter((slot) => slot.seenAt !== now)
      .toSorted((a, b) => a.seenAt - b.seenAt);

    for (const slot of oldest.slice(0, this.slots.size - MAX_SLOTS + 12)) {
      slot.image.setVisible(false);
      this.slots.delete(slot.key);
      this.spare.push(slot);
    }
  }

  private cell(i: number, j: number) {
    const at = (j + 1) * SPAN + i + 1;
    const { nodes } = this;

    return [
      nodes[at] ?? 0,
      nodes[at + 1] ?? 0,
      nodes[at + SPAN + 1] ?? 0,
      nodes[at + SPAN] ?? 0,
    ] satisfies [number, number, number, number];
  }

  private readNodes(i0: number, j0: number) {
    let solid = false;

    for (let j = 0; j < SPAN; j += 1) {
      for (let i = 0; i < SPAN; i += 1) {
        const v = this.terrain.node(i0 + i - 1, j0 + j - 1);
        this.nodes[j * SPAN + i] = v;
        solid ||= v > 0;
      }
    }

    return solid;
  }

  private draw(slot: Slot) {
    const i0 = (slot.key % CHUNKS) * CHUNK;
    const j0 = Math.floor(slot.key / CHUNKS) * CHUNK;

    if (!this.readNodes(i0, j0)) {
      slot.image.setVisible(false);

      return;
    }

    const ctx = slot.texture.getContext();
    const mx = WORLD_W / 2 - slot.image.x;
    const my = WORLD_H / 2 - slot.image.y;
    const fill = ctx.createRadialGradient(mx, my, 0, mx, my, WORLD_W / 2);
    const edge = ctx.createRadialGradient(mx, my, 0, mx, my, WORLD_W / 2);

    for (const [at, body, line] of RINGS) {
      fill.addColorStop(at, body);
      edge.addColorStop(at, line);
    }

    ctx.clearRect(0, 0, CHUNK_PX, CHUNK_PX);
    ctx.beginPath();
    this.tracePolygons(ctx);
    ctx.fillStyle = fill;
    ctx.globalAlpha = 0.95;
    ctx.fill();
    ctx.lineCap = "round";
    ctx.strokeStyle = edge;

    for (const [level, alpha] of DEPTH_LINES) {
      this.traceOutline(ctx, level);
      ctx.lineWidth = 1;
      ctx.globalAlpha = alpha;
      ctx.stroke();
    }

    this.drawVeins(ctx, i0, j0);
    this.traceOutline(ctx, 0);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.09;
    ctx.stroke();
    ctx.lineWidth = 1.7;
    ctx.globalAlpha = 0.86;
    ctx.stroke();
    ctx.globalAlpha = 1;
    slot.texture.refresh();
    slot.image.setVisible(true);
  }

  private tracePolygons(ctx: CanvasRenderingContext2D) {
    for (let j = 0; j < CHUNK; j += 1) {
      for (let i = 0; i < CHUNK; i += 1) {
        const v = this.cell(i, j);

        if (v.every((n) => n <= 0)) {
          continue;
        }

        walkCell(
          v,
          0,
          (x, y, first) => {
            if (first) {
              ctx.moveTo((i + x) * CELL, (j + y) * CELL);
            } else {
              ctx.lineTo((i + x) * CELL, (j + y) * CELL);
            }
          },
          null,
        );
        ctx.closePath();
      }
    }
  }

  private traceOutline(ctx: CanvasRenderingContext2D, level: number) {
    ctx.beginPath();

    for (let j = -1; j <= CHUNK; j += 1) {
      for (let i = -1; i <= CHUNK; i += 1) {
        walkCell(this.cell(i, j), level, null, (ax, ay, bx, by) => {
          ctx.moveTo((i + ax) * CELL, (j + ay) * CELL);
          ctx.lineTo((i + bx) * CELL, (j + by) * CELL);
        });
      }
    }
  }

  private drawVeins(ctx: CanvasRenderingContext2D, i0: number, j0: number) {
    for (let j = -1; j <= CHUNK + 1; j += 1) {
      for (let i = -1; i <= CHUNK + 1; i += 1) {
        const spec = ORE_SPECS.get(this.terrain.oreIn(i0 + i, j0 + j));

        if (!spec) {
          continue;
        }

        ctx.fillStyle = hexCss(spec.tint);
        ctx.strokeStyle = ctx.fillStyle;

        for (let k = 0; k < 3; k += 1) {
          const r1 = scatter(i0 + i + k * 17, j0 + j);
          const r2 = scatter(j0 + j + k * 29, i0 + i + 5);
          const size = k === 0 ? 6 : 2.5 + r1 * 2;
          const x = i * CELL + (r1 - 0.5) * 27;
          const y = j * CELL + (r2 - 0.5) * 27;
          ctx.globalAlpha = 0.45 + r2 * 0.5;
          ctx.beginPath();
          ctx.moveTo(x, y - size * 0.8);
          ctx.lineTo(x + size * 0.62, y);
          ctx.lineTo(x, y + size * 0.8);
          ctx.lineTo(x - size * 0.62, y);
          ctx.closePath();

          if (k === 0) {
            ctx.lineWidth = 1;
            ctx.stroke();
          } else {
            ctx.fill();
          }
        }
      }
    }
  }

  private segsFor(cut: HotCut) {
    let segs = this.hotSegs.get(cut);

    if (segs) {
      return segs;
    }

    segs = [];
    const found = segs;
    const { terrain } = this;
    const r2 = cut.r * cut.r;

    for (
      let j = Math.floor((cut.y - cut.r) / CELL - 0.5);
      j <= Math.floor((cut.y + cut.r) / CELL);
      j += 1
    ) {
      for (
        let i = Math.floor((cut.x - cut.r) / CELL - 0.5);
        i <= Math.floor((cut.x + cut.r) / CELL);
        i += 1
      ) {
        const x = (i + 0.5) * CELL;
        const y = (j + 0.5) * CELL;

        if ((x + 10 - cut.x) ** 2 + (y + 10 - cut.y) ** 2 > r2) {
          continue;
        }

        walkCell(
          [
            terrain.node(i, j),
            terrain.node(i + 1, j),
            terrain.node(i + 1, j + 1),
            terrain.node(i, j + 1),
          ],
          0,
          null,
          (ax, ay, bx, by) => {
            found.push({
              ax: x + ax * CELL,
              ay: y + ay * CELL,
              bx: x + bx * CELL,
              by: y + by * CELL,
            });
          },
        );
      }
    }

    this.hotSegs.set(cut, segs);

    return segs;
  }

  private drawHot(now: number) {
    const g = this.hotGfx;
    g.clear();

    for (const cut of this.rocks.hot) {
      const k = (now - cut.at) / HOT_MS;

      if (k >= 1 || !this.near.contains(cut.x, cut.y)) {
        continue;
      }

      g.lineStyle(3.2 - k * 2, lerpTint(HOT_A, HOT_B, Math.min(1, k * 1.6)), (1 - k) ** 1.5);

      for (const s of this.segsFor(cut)) {
        g.lineBetween(s.ax, s.ay, s.bx, s.by);
      }
    }
  }

  private drawOre(now: number, hull: Vec) {
    const g = this.oreGfx;
    g.clear();
    const { near } = this;
    const reach = Math.max(near.width, near.height) / 2;

    for (const piece of this.terrain.looseNear(near.centerX, near.centerY, reach)) {
      if (!near.contains(piece.x, piece.y) || this.rocks.grabbed(piece.idx)) {
        continue;
      }

      const r1 = scatter(piece.idx, 3);
      const r2 = scatter(piece.idx, 9);
      const pop = 1 - (1 - Math.min(1, (now - piece.bornAt) / 260)) ** 3;
      const bob = Math.sin(now / 420 + r1 * 6.28) * 1.5;
      const x = piece.x + (r1 - 0.5) * 22 * pop;
      const y = piece.y + (r2 - 0.5) * 22 * pop + bob;
      const glint = Math.max(0, Math.sin(now / 260 + r2 * 40) - 0.6) * 2;
      const tint = lerpTint(ORE_SPECS.get(piece.kind)?.tint ?? 0xff_ff_ff, 0xff_ff_ff, glint * 0.6);
      drawNugget(g, x, y, tint, 0.6 + pop * 0.6);
    }

    for (const f of this.cargo.flights) {
      const k = Math.min(1, (now - f.at) / FLIGHT_MS) ** 2;
      const x = f.x + (hull.x - f.x) * k;
      const y = f.y + (hull.y - f.y) * k;
      const tint = ORE_SPECS.get(f.kind)?.tint ?? 0xff_ff_ff;
      g.lineStyle(2, tint, 0.35);
      g.lineBetween(x, y, x + (f.x - hull.x) * 0.12, y + (f.y - hull.y) * 0.12);
      drawNugget(g, x, y, tint, 1 - k * 0.5);
    }
  }
}

const drawNugget = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  tint: number,
  scale: number,
) => {
  const s = 5.5 * scale;
  g.fillStyle(tint, 0.14).fillCircle(x, y, 10 * scale);
  g.fillStyle(tint, 0.5);
  g.lineStyle(1.3, lerpTint(tint, 0xff_ff_ff, 0.45), 1);
  g.beginPath();
  g.moveTo(x, y - s);
  g.lineTo(x + s * 0.75, y);
  g.lineTo(x, y + s);
  g.lineTo(x - s * 0.75, y);
  g.closePath();
  g.fillPath();
  g.strokePath();
};
