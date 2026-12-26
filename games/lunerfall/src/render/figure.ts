import type Phaser from "phaser";

import { LAST_FRAME } from "../data/figure-clips.ts";
import type { FigureClip } from "../data/figure-clips.ts";
import { canvasTexture, css } from "./terrain.ts";

const SHEET_COLS = 14;

const grain = (x: number, y: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43_758.5453;

  return v - Math.floor(v);
};

/** How a painted body holds itself on one frame. */
export interface Pose {
  /** Where the legs are in a stride, -1..1. */
  stride: number;
  /** How far the weapon points straight up, 0..1. */
  raise: number;
  /** How far off the ground this frame hangs, in px. */
  lift: number;
  /** The weapon: -1 drawn all the way back, 0 at rest, 1 all the way through. */
  swing: number;
  /** Px the head leans ahead of the feet. */
  lean: number;
  /** 1 is its own height; less is crouched. */
  tall: number;
  /** 0..1 of heat, light or menace. */
  glow: number;
  /** Eyes shut: hurt, or gone. */
  shut: boolean;
  /** A slow clock for cloth and flame, in turns. */
  sway: number;
}

const REST: Pose = {
  glow: 0,
  lean: 0,
  lift: 0,
  raise: 0,
  shut: false,
  stride: 0,
  swing: 0,
  sway: 0,
  tall: 1,
};

/** Paints one frame in rows of whole pixels. x runs ahead of the body, y is negative upward from its feet. */
export class Brush {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly ox: number;
  private readonly oy: number;
  private readonly pose: Pose;
  private readonly height: number;
  private readonly gone: number;

  constructor(
    ctx: CanvasRenderingContext2D,
    at: { x: number; y: number },
    pose: Pose,
    height: number,
    gone: number,
  ) {
    this.ctx = ctx;
    this.ox = at.x;
    this.oy = at.y;
    this.pose = pose;
    this.height = height;
    this.gone = gone;
  }

  row(y: number, x0: number, x1: number, color: number) {
    const { lean, lift, tall } = this.pose;
    const up = -y / this.height;
    const sx = Math.round(lean * up);
    const top = Math.round(y * tall) - Math.round(lift);
    const from = Math.round(x0);
    const wide = Math.round(x1) - from;

    if (wide <= 0) {
      return;
    }

    this.ctx.fillStyle = css(color);

    if (this.gone <= 0) {
      this.ctx.fillRect(this.ox + from + sx, this.oy + top, wide, tall > 1 ? 2 : 1);

      return;
    }

    for (let x = from; x < from + wide; x += 1) {
      const keep = grain(Math.floor(x / 2), Math.floor(y / 2)) * 0.6 + (1 - up) * 0.4;

      if (keep > this.gone) {
        this.ctx.fillRect(this.ox + x + sx, this.oy + top, 1, 1);
      }
    }
  }

  box(x: number, y: number, w: number, h: number, color: number) {
    for (let i = 0; i < h; i += 1) {
      this.row(y + i, x, x + w, color);
    }
  }

  disc(cx: number, cy: number, rx: number, ry: number, color: number) {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y += 1) {
      const k = 1 - ((y - cy) / ry) ** 2;
      const half = rx * Math.sqrt(Math.max(0, k));
      this.row(y, cx - half, cx + half, color);
    }
  }

  /** A body narrowing or widening from its top to its hem, darker behind. */
  robe(
    span: { top: number; bottom: number; cx: number; upper: number; hem: number },
    face: number,
    back: number,
  ) {
    const rows = span.bottom - span.top;

    for (let i = 0; i <= rows; i += 1) {
      const half = span.upper + (span.hem - span.upper) * (i / rows) ** 1.3;
      this.row(span.top + i, span.cx - half, span.cx + half, back);
      this.row(span.top + i, span.cx - half * 0.15, span.cx + half, face);
    }
  }

  /** A straight stroke, `w` px across. */
  line(from: readonly [number, number], to: readonly [number, number], w: number, color: number) {
    const [x0, y0] = from;
    const [x1, y1] = to;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));

    for (let i = 0; i <= n; i += 1) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      this.box(Math.round(x - w / 2), Math.round(y - w / 2), w, w, color);
    }
  }

  /** A filled shape through its corners. */
  poly(points: readonly (readonly [number, number])[], color: number) {
    const ys = points.map((p) => p[1]);

    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y += 1) {
      const cuts: number[] = [];

      for (const [i, [ax, ay]] of points.entries()) {
        const next = points[(i + 1) % points.length];

        if (next && ay !== next[1] && y >= Math.min(ay, next[1]) && y < Math.max(ay, next[1])) {
          cuts.push(ax + ((next[0] - ax) * (y - ay)) / (next[1] - ay));
        }
      }

      cuts.sort((a, b) => a - b);

      for (let i = 0; i + 1 < cuts.length; i += 2) {
        this.row(y, cuts[i] ?? 0, cuts[i + 1] ?? 0, color);
      }
    }
  }
}

export type Paint = (b: Brush, pose: Pose) => void;

export interface Figure {
  /** Frame size; the feet stand at its middle, `foot` px above its bottom edge. */
  w: number;
  h: number;
  foot: number;
  /** The body's own height in px, for lean and crumble. */
  height: number;
  paint: Paint;
  /** Feet leave the ground as it runs. */
  bounce?: number;
  /** It hangs in the air instead of walking. */
  floats?: true;
  /** How far it throws itself into a blow, in px of lean. */
  drive?: number;
}

interface Clip {
  frames: number;
  ms: number;
  loop?: true;
  pose: (k: number, i: number, f: Figure) => Partial<Pose> & { gone?: number };
}

const wave = (turns: number) => Math.sin(turns * Math.PI * 2);
const easeOut = (k: number) => 1 - (1 - k) ** 2;

const CLIPS = {
  death: {
    frames: LAST_FRAME.death + 1,
    ms: 760,
    pose: (k) => ({
      gone: Math.max(0, (k - 0.25) / 0.75) * 1.05,
      lean: -7 * easeOut(k),
      shut: true,
      sway: k,
      swing: -0.4,
      tall: 1 - 0.3 * easeOut(k),
    }),
  },
  hit: {
    frames: LAST_FRAME.hit + 1,
    ms: 200,
    pose: (k) => ({ lean: -5 * (1 - k), shut: true, swing: -0.3, tall: 0.92 + 0.08 * k }),
  },
  idle: {
    frames: LAST_FRAME.idle + 1,
    loop: true,
    ms: 1000,
    pose: (k, _i, f) => ({
      lift: f.floats ? 3 + wave(k) * 1.6 : 0,
      sway: k,
      tall: 1 + Math.min(0, wave(k)) * 0.05,
    }),
  },
  raise: {
    frames: LAST_FRAME.raise + 1,
    ms: 140,
    pose: (k) => ({ glow: k, raise: 0.4 + 0.6 * k, tall: 0.92 + 0.08 * k }),
  },
  recover: {
    frames: LAST_FRAME.recover + 1,
    ms: 420,
    pose: (k, _i, f) => ({
      lean: (f.drive ?? 4) * 0.6 * (1 - k),
      sway: k * 0.5,
      swing: 1 - easeOut(k),
      tall: 0.9 + 0.1 * k,
    }),
  },
  run: {
    frames: LAST_FRAME.run + 1,
    loop: true,
    ms: 520,
    pose: (k, _i, f) => ({
      lean: 3,
      lift: f.floats ? 3 + wave(k) : Math.abs(wave(k)) * (f.bounce ?? 2),
      stride: wave(k),
      sway: k,
    }),
  },
  spawn: {
    frames: LAST_FRAME.spawn + 1,
    ms: 420,
    pose: (k) => ({ glow: 1 - k, gone: 1 - k * 1.1, sway: k, tall: 0.6 + 0.4 * easeOut(k) }),
  },
  strike: {
    frames: LAST_FRAME.strike + 1,
    ms: 200,
    pose: (k, i, f) => ({
      glow: 1 - k * 0.6,
      lean: f.drive ?? 4,
      stride: 1,
      sway: k,
      swing: i === 0 ? 0.55 : 1,
      tall: 0.94,
    }),
  },
  windup: {
    frames: LAST_FRAME.windup + 1,
    ms: 460,
    pose: (k, i) => ({
      glow: k,
      lean: -4 * easeOut(k) + (k > 0.6 ? (i % 2) * 1.2 : 0),
      stride: -0.5 * k,
      sway: k,
      swing: -easeOut(k),
      tall: 1 - 0.1 * easeOut(k),
    }),
  },
} satisfies Record<FigureClip, Clip>;

type AnimFrame = Readonly<{ duration: number; frame: string; key: string }>;

const COUNT = Object.values<Clip>(CLIPS).reduce((sum, c) => sum + c.frames, 0);

/** Paints one body's whole sheet, a frame at a time, and registers its clips as `key:clip` once it is whole. */
export const figureWork = function* figureWork(scene: Phaser.Scene, key: string, figure: Figure) {
  if (scene.anims.exists(`${key}:idle`)) {
    return;
  }

  const { w, h, foot, height, paint } = figure;
  const rows = Math.ceil(COUNT / SHEET_COLS);
  const texture = canvasTexture(scene, key, w * SHEET_COLS, h * rows);
  const clips: { clip: Clip; frames: AnimFrame[]; name: string }[] = [];
  let painted = 0;

  for (const [name, clip] of Object.entries<Clip>(CLIPS)) {
    const first = painted;
    painted += clip.frames;

    const frames: AnimFrame[] = [];

    for (let i = 0; i < clip.frames; i += 1) {
      const n = first + i;
      const k = clip.loop ? i / clip.frames : i / (clip.frames - 1);
      const { gone = 0, ...rest } = clip.pose(k, i, figure);
      const pose = { ...REST, ...rest };
      const x = (n % SHEET_COLS) * w;
      const y = Math.floor(n / SHEET_COLS) * h;
      texture.context.save();
      texture.context.beginPath();
      texture.context.rect(x, y, w, h);
      texture.context.clip();
      paint(
        new Brush(texture.context, { x: x + w / 2, y: y + h - foot }, pose, height, gone),
        pose,
      );
      texture.context.restore();
      const frame = `${name}-${i}`;

      if (!texture.has(frame)) {
        texture.add(frame, 0, x, y, w, h);
      }

      frames.push({ duration: clip.ms / clip.frames, frame, key });
      yield;
    }

    clips.push({ clip, frames, name });
  }

  texture.refresh();

  if (scene.anims.exists(`${key}:idle`)) {
    return;
  }

  for (const { clip, frames, name } of clips) {
    scene.anims.create({
      duration: clip.ms,
      frames,
      key: `${key}:${name}`,
      repeat: clip.loop ? -1 : 0,
    });
  }
};
