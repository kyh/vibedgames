import { surfaceHeight } from "../data/terrain.ts";
import { DISPLAY_FONT } from "./ui-theme.ts";
import type { ScreenBox } from "./hud-readability.ts";
import type { View } from "./view.ts";

const COMBO_WINDOW = 1500;
const COMBO_MAX = 14;
const POOL = 64;

export type NumberStyle = "crit" | "mine" | "incoming" | "heal" | "gold" | "banner";

interface Num {
  el: HTMLDivElement;
  live: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  spin: number;
  style: NumberStyle;
  key: string;
  total: number;
  mergeUntil: number;
  born: number;
  column: number;
  sat: number;
  slide: number;
  lift: number;
}

interface Tile {
  half: number;
  high: number;
  x: number;
  y: number;
}

const scaleCurve = (t: number) => {
  if (t < 0.1) {
    return 0.7 + 0.8 * Math.sin((t / 0.1) * (Math.PI / 2));
  }

  if (t < 0.3) {
    const k = (t - 0.1) / 0.2;

    return 1.5 - 0.5 * k * (2 - k);
  }

  return t > 0.75 ? 1 - ((t - 0.75) / 0.25) ** 2 : 1;
};

const LOOKS = {
  banner: { fill: "#14a883", rim: "#ffffff", size: 38 },
  crit: { fill: "#ffd21f", rim: "#b0102c", size: 50 },
  gold: { fill: "#ffc21f", rim: "#7a3f04", size: 30 },
  heal: { fill: "#41b82a", rim: "#ffffff", size: 28 },
  incoming: { fill: "#ffffff", rim: "#b0102c", size: 30 },
  mine: { fill: "#e3183c", rim: "#ffffff", size: 32 },
} satisfies Record<NumberStyle, { fill: string; rim: string; size: number }>;

const SIDE = {
  banner: 0,
  crit: 0.6,
  gold: -1.4,
  heal: -1.4,
  incoming: -1.4,
  mine: 0.6,
} satisfies Record<NumberStyle, number>;

const SIGN: Record<NumberStyle, string> = {
  banner: "",
  crit: "",
  gold: "+",
  heal: "+",
  incoming: "−",
  mine: "",
};

const MERGE_MS = 420;
const SIDE_PX = 62;
const GLYPH_WIDE = 0.62;
const LIFT_EASE = 8;
const LIFT_AWAY = 40;
const BREATHING = 8;
const DOWN_COSTS = 1.6;
const SIDE_COSTS = 1.15;
const STAY = 70;
const MOVE_AGAIN_S = 0.3;
const FASTEST = 2200;
const OFF_SCREEN = 5000;
const FULL_HEIGHT = 1080;
const SMALLEST = 0.62;
const TALL_PHONE = 1.4;

const clearOf = (taken: readonly Tile[], tile: Tile, way: 1 | -1) => {
  let { y } = tile;

  for (const o of taken.toSorted((p, q) => way * (q.y - p.y))) {
    const wide = Math.abs(o.x - tile.x) < o.half + tile.half;
    const high = (o.high + tile.high) / 2;

    if (wide && Math.abs(o.y - y) < high) {
      y = o.y - way * high;
    }
  }

  return tile.y - y;
};

const COLUMNS = [0, 1, -1, 2, -2] as const;

const outside = (tile: Tile, y: number) =>
  y - tile.high / 2 < 0 ||
  y + tile.high / 2 > window.innerHeight ||
  tile.x - tile.half < 0 ||
  tile.x + tile.half > window.innerWidth;

const seat = (taken: readonly Tile[], tile: Tile, column: number) => {
  const slide = column * (tile.half * 2 + BREATHING);
  const moved = { ...tile, x: tile.x + slide };
  const up = clearOf(taken, moved, 1);
  const down = clearOf(taken, moved, -1);

  const [least = { cost: Infinity, lift: 0 }] = [
    { cost: up + (outside(moved, moved.y - up) ? OFF_SCREEN : 0), lift: up },
    { cost: -down * DOWN_COSTS + (outside(moved, moved.y - down) ? OFF_SCREEN : 0), lift: down },
  ].toSorted((a, b) => a.cost - b.cost);

  return { column, cost: least.cost + Math.abs(slide) * SIDE_COSTS, lift: least.lift, slide };
};

const seatFor = (taken: readonly Tile[], tile: Tile, column: number | null, fixed: boolean) => {
  const held = column === null ? null : seat(taken, tile, column);

  if (held !== null && (fixed || held.cost < STAY)) {
    return held;
  }

  const seats = COLUMNS.map((c) => seat(taken, tile, c)).toSorted((a, b) => a.cost - b.cost);
  const [best = seat(taken, tile, 0)] = seats;

  return held !== null && held.cost < best.cost + STAY ? held : best;
};

const toward = (from: number, to: number, ease: number, dt: number) => {
  const most = FASTEST * dt;

  return from + Math.min(most, Math.max(-most, (to - from) * Math.min(1, dt * ease)));
};

const sizeOnScreen = () =>
  Math.min(
    1,
    Math.max(SMALLEST, Math.min(window.innerHeight, window.innerWidth * TALL_PHONE) / FULL_HEIGHT),
  );

const tileOf = (box: ScreenBox) => ({
  half: (box.right - box.left) / 2,
  high: box.bottom - box.top,
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

const lifeFor = (style: NumberStyle) => {
  if (style === "crit") {
    return 1.15;
  }

  if (style === "banner") {
    return 1.1;
  }

  return 0.95;
};

const spinFor = (style: NumberStyle) => {
  if (style === "banner") {
    return 0;
  }

  return (Math.random() - 0.5) * (style === "crit" ? 14 : 6);
};

export class DamageNumbers {
  private readonly layer: HTMLDivElement;
  private readonly pool: Num[] = [];
  private combo = 0;
  private comboLastAt = 0;
  private births = 0;

  private readonly view: View;

  /** What the interface already draws over the fight, in pixels. */
  avoid: readonly ScreenBox[] = [];

  constructor(view: View) {
    this.view = view;
    this.layer = document.createElement("div");
    this.layer.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:6;overflow:hidden;contain:strict;";
    document.body.append(this.layer);

    for (let i = 0; i < POOL; i += 1) {
      const el = document.createElement("div");
      el.style.cssText =
        "position:absolute;left:0;top:0;will-change:transform,opacity;" +
        `font-family:${DISPLAY_FONT};line-height:1;white-space:nowrap;` +
        "transform-origin:50% 50%;visibility:hidden;";
      this.layer.append(el);
      this.pool.push({
        born: 0,
        el,
        key: "",
        column: 0,
        sat: 0,
        lift: Number.NaN,
        life: 0,
        live: false,
        maxLife: 1,
        mergeUntil: 0,
        size: 20,
        slide: 0,
        spin: 0,
        style: "mine",
        total: 0,
        vy: 0,
        x: 0,
        y: 0,
        z: 0,
      });
    }
  }

  /** A hit YOU landed — advances the combo (and returns the beat it landed on,
   *  so the HUD can show a counter if it wants one). */
  bumpCombo(now: number) {
    this.combo = now - this.comboLastAt > COMBO_WINDOW ? 1 : this.combo + 1;
    this.comboLastAt = now;

    return this.combo;
  }

  /** The combo beat currently running — 0 once the window lapses. */
  beat(now: number) {
    return now - this.comboLastAt > COMBO_WINDOW ? 0 : this.combo;
  }

  /** Show an amount on `target`. A flurry adds up in one number that pops again
   *  with each hit, so numbers never pile up on a hero's head. */
  add(amount: number, x: number, y: number, style: NumberStyle, now: number, target: string) {
    const sign = SIGN[style];
    const key = `${SIDE[style]}:${sign}:${target}`;
    const open = this.pool.find((n) => n.live && n.key === key && now < n.mergeUntil);

    if (open) {
      open.total += amount;
      open.life = Math.min(open.life, open.maxLife * 0.04);
      open.mergeUntil = Math.max(open.mergeUntil, now + MERGE_MS / 2);

      if (style === "crit") {
        this.dress(open, style, now);
      }

      open.el.textContent = `${sign}${Math.round(open.total)}`;

      return;
    }

    const n = this.spawn(`${sign}${Math.round(amount)}`, x, y, style, now, key);

    if (n) {
      n.total = amount;
      n.mergeUntil = now + MERGE_MS;
    }
  }

  /** Raise a word or an amount beside whoever stands at sim (x, y): blows you
   *  land on the right, wounds and gains on the left, words above. */
  spawn(text: string, x: number, y: number, style: NumberStyle, now: number, key = "") {
    const n = this.pool.find((p) => !p.live);

    if (!n) {
      return null;
    }

    const side = SIDE[style];
    this.births += 1;
    n.born = this.births;
    n.lift = Number.NaN;
    n.x = x;
    n.z = y;
    n.y = surfaceHeight(x, y) + (side === 0 ? 3.2 : 1.9);
    n.vy = 1.5;
    n.life = 0;
    n.maxLife = lifeFor(style);
    n.spin = spinFor(style);
    n.key = key;
    n.live = true;
    n.el.textContent = text;
    this.dress(n, style, now);
    n.el.style.visibility = "visible";

    return n;
  }

  private dress(n: Num, style: NumberStyle, now: number) {
    const beat = style === "mine" || style === "crit" ? this.beat(now) : 0;
    const { fill, rim, size: base } = LOOKS[style];
    const size = base * (1 + Math.min(beat, COMBO_MAX) * 0.02) * sizeOnScreen();
    n.style = style;
    n.size = size;
    n.el.style.color = fill;
    n.el.style.fontSize = `${Math.round(size)}px`;
    n.el.style.webkitTextStroke = `${(size * 0.2).toFixed(1)}px ${rim}`;
    n.el.style.paintOrder = "stroke fill";
    n.el.style.filter = "drop-shadow(0 2px 0 rgba(60,20,16,.55))";
  }

  /** Advance the arcs and reproject. `dt` holds still during hit-stop; `real` does
   *  not, so a number still gets out from under a name while the blow is frozen. */
  update(dt: number, real = dt) {
    const taken = this.avoid.map(tileOf);
    const live = this.pool.filter((n) => n.live).toSorted((a, b) => a.born - b.born);

    for (const n of live) {
      n.life += dt;

      if (n.life >= n.maxLife) {
        n.live = false;
        n.el.style.visibility = "hidden";
        continue;
      }

      n.y += n.vy * dt;
      n.vy *= Math.max(0, 1 - 2.4 * dt);

      const s = this.view.worldToScreen(n.x, n.z, n.y);

      if (!s.visible) {
        n.el.style.visibility = "hidden";
        continue;
      }

      const t = n.life / n.maxLife;
      const scale = scaleCurve(t);
      const rot = n.spin * t;

      const tile = {
        half: ((n.el.textContent.length + 0.4) * n.size * GLYPH_WIDE * Math.max(1, scale)) / 2,
        high: n.size * 1.05 * Math.max(1, scale) + BREATHING,
        x: s.x + SIDE[n.style] * SIDE_PX * sizeOnScreen(),
        y: s.y,
      };

      const fresh = Number.isNaN(n.lift);

      const { column, lift, slide } = seatFor(
        taken,
        tile,
        fresh ? null : n.column,
        n.sat < MOVE_AGAIN_S,
      );

      if (fresh) {
        n.lift = lift;
        n.slide = slide;
      } else {
        const settling = column === n.column && Math.abs(lift) < Math.abs(n.lift);
        n.lift = toward(n.lift, lift, settling ? LIFT_EASE : LIFT_AWAY, real);
        n.slide = toward(n.slide, slide, LIFT_AWAY, real);

        if (settling) {
          const at = { ...tile, x: tile.x + n.slide, y: s.y - n.lift };
          const short = clearOf(taken, at, n.lift < 0 ? -1 : 1);
          n.lift = toward(n.lift, n.lift + short, LIFT_AWAY, real);
        }
      }

      n.sat = column === n.column && !fresh ? n.sat + real : 0;
      n.column = column;
      taken.push({ ...tile, x: tile.x + n.slide, y: s.y - n.lift });
      n.el.style.visibility = "visible";
      n.el.style.transform =
        `translate3d(${(tile.x + n.slide).toFixed(1)}px,${(s.y - n.lift).toFixed(1)}px,0)` +
        ` translate(-50%,-50%) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    }
  }

  /** Retire every live number at once. Numbers arc on their own real-time
   *  clock, so anything that hard-cuts the view (the trailer's scene cuts)
   *  must clear them or the previous shot's damage keeps floating over the
   *  next one's first frames. */
  clear() {
    for (const n of this.pool) {
      n.live = false;
      n.el.style.visibility = "hidden";
    }

    this.combo = 0;
    this.comboLastAt = 0;
  }

  dispose() {
    this.layer.remove();
  }
}
