import type Phaser from "phaser";

import { BASE_H, BASE_W } from "../config.ts";
import type { PlayerBody } from "../entities/player-body.ts";
import { REDUCED_MOTION } from "../sys/screen.ts";
import { Spring } from "../sys/spring.ts";

const DEAD_X = 8;
const LOOK_MAX = Math.min(84, BASE_W * 0.18);
const HEADING = 0.7;
const HEADING_FADE = 0.35;
const HEADING_STOPPED = 1.6;
const HIGH = 0.4;
const HIGH_MOST = 24;
const HIGH_SHOT = 46;
const STRIDE = 60;
const FOLLOW_X = 11;
const FOCUS_Y = 0.6;
const LANDED_Y = 6.5;
const AIR_Y = 8;
const RIDING = 40;
const RISE = 0.24;
const HOP = 64;
const SOAR = 40;
const SOAR_Y = 12;
const FALL = 12;
const FALL_LEAD = 0.27;
const FALLING = 120;
const DROP_EASE = 7;
const DROP_SETTLE = 3;
const BIAS = 26;
const DUEL_BIAS = BASE_W * 0.3;
const BIAS_EASE = 1.3;
const TRAUMA_DECAY = 1.9;
const SHAKE_PX = 5;
const KICK_DECAY = 14;
const EDGE = 6;
const CELLAR_EASE = 2.4;

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

const span = (world: number, view: number, zoom: number) => {
  const spare = (view - view / zoom) / 2;
  const slack = world - view;

  if (slack + spare * 2 <= 0) {
    return { hi: slack / 2, lo: slack / 2 };
  }

  const edge = Math.min(EDGE, (slack + spare * 2) / 2);

  return { hi: slack + spare - edge, lo: edge - spare };
};

/** What the shot should lean toward besides the player: a crowd, a boss. */
export interface Interest {
  x: number;
  y: number;
  /** The other half of a duel: both belong in the shot, so it sits between them. */
  rival?: true;
}

/**
 * Follows one body like an operator, not a leash: it leads the run, waits for a
 * landing before it climbs, and leans toward the danger. Shake rides on top as
 * trauma, so small hits stay small and big ones pile up.
 */
export class CameraRig {
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private left = 0;
  private width = BASE_W;
  private height = BASE_H;
  private anchorX = 0;
  private heading = 0;
  private readonly x = new Spring();
  private readonly y = new Spring();
  private shownX = 0;
  private stood = 0;
  private floorY = 0;
  private drop = 0;
  private biasX = 0;
  private biasY = 0;
  private trauma = 0;
  private kickX = 0;
  private kickY = 0;
  private t = 0;
  private warps = -1;
  private cellars: readonly number[] = [];
  private cellar = 0;
  private sag = 0;
  /** A fixed point to frame instead of the player: the trailer's locked-off shots. */
  pin: Interest | null = null;
  /** How far the view has risen above the lowest it can sit, in px. */
  climb = 0;

  constructor(cam: Phaser.Cameras.Scene2D.Camera) {
    this.cam = cam;
  }

  /** `cellars` is how much further down each screen column of the map may be seen, where the ground opens. */
  setWorld({
    cellars = [],
    height,
    left,
    width,
  }: Readonly<{ left: number; width: number; height: number; cellars?: readonly number[] }>) {
    this.left = left;
    this.cellars = cellars;
    this.cellar = 0;
    this.width = width;
    this.height = height;
    this.warps = -1;
  }

  /** 0..1 of trauma; a direction adds one sharp push along the blow. */
  shake(power: number, dirX = 0, dirY = 0) {
    if (REDUCED_MOTION.matches) {
      return;
    }

    this.trauma = Math.min(1, this.trauma + power);
    this.kickX += dirX * power * 9;
    this.kickY += dirY * power * 9;
  }

  private cut(at: Interest) {
    this.anchorX = at.x;
    this.heading = 0;
    this.floorY = at.y;
    this.drop = 0;
    this.x.set(at.x);
    this.y.set(at.y);
    this.biasX = 0;
    this.biasY = 0;
  }

  update(dt: number, body: PlayerBody, at: Interest, interest: Interest | null) {
    this.t += dt;

    if (this.pin) {
      this.cut(this.pin);
      this.place(dt, null);

      return;
    }

    if (body.warps !== this.warps) {
      this.warps = body.warps;
      this.cut(at);
    }

    this.anchorX = clamp(this.anchorX, at.x - DEAD_X, at.x + DEAD_X);
    this.x.chase(this.anchorX + this.steer(dt, body) * LOOK_MAX, FOLLOW_X, dt);

    const landed = body.grounded || body.wallDir !== 0;

    if (landed) {
      this.floorY = at.y;
    }

    const drop = !landed && body.vy > FALLING ? body.vy * FALL_LEAD : 0;
    this.drop += (drop - this.drop) * ease(landed ? DROP_SETTLE : DROP_EASE, dt);
    const rise = Math.max(HOP, BASE_H * RISE - this.sag - this.biasY);
    const soaring = !landed && this.floorY > at.y + rise;
    const level = soaring ? at.y + SOAR : Math.max(this.floorY, at.y - FALL);
    const wantY = level + this.drop;
    const aloft = soaring ? SOAR_Y : AIR_Y;
    this.y.chase(wantY, landed ? LANDED_Y : aloft, dt);

    const [pull, most] = interest?.rival ? [0.5, DUEL_BIAS] : [0.22, BIAS];
    const wantBiasX = interest ? clamp((interest.x - at.x) * pull, -most, most) : 0;
    const wantBiasY = interest ? clamp((interest.y - at.y) * 0.18, -BIAS * 0.7, BIAS * 0.5) : 0;
    this.biasX += (wantBiasX - this.biasX) * ease(BIAS_EASE, dt);
    this.biasY += (wantBiasY - this.biasY) * ease(BIAS_EASE, dt);
    this.place(dt, at.x);
  }

  private steer(dt: number, { againstWall, vx }: PlayerBody) {
    if (Math.abs(vx) > STRIDE) {
      this.heading = clamp(this.heading + Math.sign(vx) * HEADING * dt, -1, 1);
    } else {
      this.heading *= Math.exp(-(againstWall ? HEADING_STOPPED : HEADING_FADE) * dt);
    }

    const k = Math.abs(this.heading);

    return Math.sign(this.heading) * k * k * (3 - 2 * k);
  }

  private column(x: number, dt: number, hero: number | null) {
    const moved = Math.abs(x - this.shownX);
    this.shownX = x;

    const kept = hero === null ? x : Math.round(hero) - this.stood;
    const riding = moved > RIDING * dt && Math.abs(kept - x) < 1;
    const left = riding ? kept : Math.round(x);
    this.stood = hero === null ? 0 : Math.round(hero) - left;

    return left;
  }

  private place(dt: number, hero: number | null) {
    this.trauma = Math.max(0, this.trauma - TRAUMA_DECAY * dt);
    const settle = Math.exp(-KICK_DECAY * dt);
    this.kickX *= settle;
    this.kickY *= settle;
    const amp = this.trauma * this.trauma * SHAKE_PX;
    const sx = Math.sin(this.t * 97) * 0.6 + Math.sin(this.t * 61 + 1.3) * 0.4;
    const sy = Math.sin(this.t * 83 + 2.1) * 0.6 + Math.sin(this.t * 53) * 0.4;
    const { zoom } = this.cam;
    const under = this.cellars[Math.floor((this.x.at / this.width) * this.cellars.length)] ?? 0;
    this.cellar += (under - this.cellar) * ease(CELLAR_EASE, dt);
    const low = span(this.height, BASE_H, zoom);
    const wide = span(this.width, BASE_W, zoom);

    const baseX = clamp(
      this.x.at + this.biasX - BASE_W / 2,
      this.left + wide.lo,
      this.left + wide.hi,
    );

    const levelY = this.y.at + this.biasY - BASE_H / 2 - (BASE_H * (FOCUS_Y - 0.5)) / zoom;
    this.sag = clamp((low.hi - levelY) * HIGH, 0, this.pin ? HIGH_SHOT : HIGH_MOST);
    const baseY = clamp(levelY + this.sag, low.lo, low.hi + this.cellar);

    this.climb = Math.max(0, low.hi - baseY);
    this.cam.setScroll(
      this.column(baseX, dt, hero) + Math.round(sx * amp + this.kickX),
      Math.round(baseY + sy * amp + this.kickY),
    );
  }
}
