import { SPECIALS } from "../sim/planes.ts";
import { clamp } from "../core/math.ts";

export interface Blip {
  x: number;
  z: number;
  h: number;
  kind: "foe" | "objective" | "ally" | "mine";
}

export interface Tag {
  x: number;
  y: number;
  name: string;
  hp: number;
}

export interface Caption {
  text: string;
  color: string;
  side: number;
  age: number;
}

export interface Bracket {
  x: number;
  y: number;
  size: number;
  label: string;
  dist: number;
  hp: number;
  color: string;
  aim: boolean;
  marker: boolean;
  locked: boolean;
}

export interface Results {
  won: boolean;
  time: number;
  kills: number;
  score: number;
  best: number;
}

export interface HudState {
  phase: string;
  connecting: boolean;
  countdown: number;
  name: string;
  plane: string;
  level: string;
  hp: number;
  max: number;
  lives: number;
  foes: number;
  stage: number;
  title: string;
  goal: string;
  progress: string;
  wave: string;
  score: number;
  chain: number;
  chainLeft: number;
  speed: number;
  boost: number;
  boosting: boolean;
  empty: boolean;
  heat: number;
  jam: boolean;
  special: number;
  cooldowns: number[];
  pursuit: string;
  aim: { x: number; y: number } | null;
  brackets: Bracket[];
  arrow: { angle: number; label: string } | null;
  blips: Blip[];
  warnings: string[];
  callout: string;
  calloutAge: number;
  captions: Caption[];
  tags: Tag[];
  red: number;
  side: number;
  out: boolean;
  wrecked: boolean;
  spectating: string;
  crew: number;
  host: boolean;
  room: string;
  results: Results | null;
  resultsAge: number;
}

const NAVY = "rgba(26, 22, 46, 0.9)";
const NAVY_SOLID = "#1a162e";
const GOLD = "#ffc632";
const CREAM = "#fff3d1";
const RED = "#ff4a2a";
const CYAN = "#7ef6ff";
const TEAL = "#46e6c6";

const healthColor = (health: number) => {
  if (health > 0.6) {
    return TEAL;
  }

  return health > 0.3 ? GOLD : RED;
};

const FONT = "'Russo One', system-ui, sans-serif";

const BLIP_COLOR = {
  ally: CYAN,
  foe: "#ff7d5a",
  mine: "rgba(255,120,90,0.5)",
  objective: GOLD,
} satisfies Record<Blip["kind"], string>;

const BLIP_SIZE = { ally: 3.2, foe: 3.2, mine: 1.8, objective: 4.5 } satisfies Record<
  Blip["kind"],
  number
>;

const bracketColor = (b: Bracket) => {
  if (b.locked || (b.marker && !b.aim)) {
    return GOLD;
  }

  return b.aim ? "#ff6a3a" : "rgba(255,243,209,0.55)";
};

const plate = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = NAVY,
  skew = 0.22,
) => {
  const k = h * skew;
  g.beginPath();
  g.moveTo(x + k, y);
  g.lineTo(x + w, y);
  g.lineTo(x + w - k, y + h);
  g.lineTo(x, y + h);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
};

const text = (
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = "left",
  stroke = 0,
) => {
  g.font = `${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "middle";

  if (stroke) {
    g.lineJoin = "round";
    g.lineWidth = stroke;
    g.strokeStyle = NAVY_SOLID;
    g.strokeText(s, x, y);
  }

  g.fillStyle = color;
  g.fillText(s, x, y);
};

const segments = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  n: number,
  fill: number,
  on: string,
  off = "rgba(255,255,255,0.13)",
) => {
  const gap = 3;
  const sw = (w - gap * (n - 1)) / n;

  for (let i = 0; i < n; i += 1) {
    g.fillStyle = i < Math.round(fill * n) ? on : off;
    g.fillRect(x + i * (sw + gap), y, sw, h);
  }
};

const planeIcon = (g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) => {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, -9);
  g.lineTo(2, -3);
  g.lineTo(10, 0);
  g.lineTo(10, 2.5);
  g.lineTo(2, 1.5);
  g.lineTo(1.5, 6);
  g.lineTo(4.5, 8);
  g.lineTo(4.5, 9.5);
  g.lineTo(0, 8.5);
  g.lineTo(-4.5, 9.5);
  g.lineTo(-4.5, 8);
  g.lineTo(-1.5, 6);
  g.lineTo(-2, 1.5);
  g.lineTo(-10, 2.5);
  g.lineTo(-10, 0);
  g.lineTo(-2, -3);
  g.closePath();
  g.fill();
  g.restore();
};

export const CINEMATIC = new Set(["clear", "finale", "won"]);

const BANNERS = new Map([
  ["clear", "SECTOR CLEAR"],
  ["finale", "FLAGSHIP DOWN"],
]);

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The flight HUD, painted on one canvas over the game. */
export class Hud {
  readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private ratio = 1;
  touch = false;

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "hud-canvas";
    parent.append(this.canvas);
    const g = this.canvas.getContext("2d");

    if (!g) {
      throw new Error("2d canvas unavailable");
    }

    this.g = g;
  }

  resize(w: number, h: number, ratio: number) {
    this.w = w;
    this.h = h;
    this.ratio = ratio;
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  clear() {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(s: HudState) {
    const { g } = this;
    this.clear();
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    const scale = Math.min(1.15, Math.max(0.62, Math.min(this.w / 1280, this.h / 720) * 1.06));
    const W = this.w / scale;
    const H = this.h / scale;

    if (s.red > 0) {
      const grad = g.createRadialGradient(
        this.w / 2,
        this.h / 2,
        Math.min(this.w, this.h) * 0.3,
        this.w / 2,
        this.h / 2,
        Math.max(this.w, this.h) * 0.7,
      );

      grad.addColorStop(0, "rgba(255,40,20,0)");
      grad.addColorStop(1, `rgba(255,40,20,${Math.min(0.55, s.red * 1.3)})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, this.w, this.h);
    }

    if (s.connecting) {
      g.save();
      g.scale(scale, scale);
      plate(g, W / 2 - 160, H / 2 - 28, 320, 56);
      text(g, "JOINING THE RAID…", W / 2, H / 2, 22, CREAM, "center");
      g.restore();

      return;
    }

    const cinematic = CINEMATIC.has(s.phase);

    if (!s.results && !s.wrecked && !s.out && !cinematic) {
      this.world(s, scale);
    }

    g.save();
    g.scale(scale, scale);

    if (!s.results) {
      this.score(s, W, cinematic);
      this.center(s, W, H);
    }

    if (!s.results && !cinematic) {
      this.topLeft(s);
      this.mission(s, W);
      this.bottomLeft(s, H);
      this.radar(s, W, H);
    }

    if (s.results) {
      this.results(s, W, H);
    }

    g.restore();
  }

  private world(s: HudState, scale: number) {
    const { g } = this;

    for (const t of s.tags) {
      text(g, t.name.toUpperCase(), t.x, t.y - 12, 12, CYAN, "center", 4);
      g.fillStyle = "rgba(10,8,24,0.75)";
      g.fillRect(t.x - 18, t.y - 2, 36, 4);
      g.fillStyle = t.hp > 0.4 ? CYAN : RED;
      g.fillRect(t.x - 18, t.y - 2, 36 * Math.max(0, t.hp), 4);
    }

    const placed: { x: number; y: number; w: number }[] = [
      { w: this.w * 0.4, x: this.w * 0.3, y: this.h * 0.66 },
      { w: this.w * 0.4, x: this.w * 0.3, y: this.h * 0.74 },
      { w: this.w * 0.4, x: this.w * 0.3, y: this.h * 0.82 },
    ];

    if (s.warnings.length > 0) {
      placed.push({ w: 320 * scale, x: this.w / 2 - 160 * scale, y: 118 * scale });
    }

    const order = s.brackets.toSorted((a, b) => (b.aim ? 1 : 0) - (a.aim ? 1 : 0));

    for (const b of order) {
      const r = b.size / 2;
      const c = bracketColor(b);
      const arm = Math.max(7, r * 0.32);
      g.strokeStyle = c;
      g.lineWidth = b.aim || b.locked ? 2.6 : 1.8;

      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const x = b.x + sx * r;
        const y = b.y + sy * r;
        g.beginPath();
        g.moveTo(x - sx * arm, y);
        g.lineTo(x, y);
        g.lineTo(x, y - sy * arm);
        g.stroke();
      }

      if (b.aim || b.marker || b.locked) {
        const label = `${b.label}  ${b.dist} m`;
        g.font = `12px ${FONT}`;
        const w = g.measureText(label).width + 22;
        const lx = clamp(b.x - r, 8, this.w - w - 8);

        const hits = (y: number) =>
          placed.some((o) => lx < o.x + o.w + 6 && o.x < lx + w + 6 && Math.abs(y - o.y) < 24);

        const spots = [b.y - r - 26, b.y + r + 14, this.h * 0.66 - 30];
        const onScreen = spots.filter((y) => y > 8 && y < this.h - 30);
        const ly = onScreen.find((y) => !hits(y)) ?? onScreen[0] ?? this.h * 0.66 - 30;
        const clash = hits(ly);

        if (!clash) {
          placed.push({ w, x: lx, y: ly });
          plate(g, lx, ly, w, 18);
          g.fillStyle = b.color;
          g.fillRect(lx + 6, ly + 5, 3, 8);
          text(g, label, lx + 13, ly + 9, 12, CREAM);
        }

        g.fillStyle = "rgba(10,8,24,0.75)";
        g.fillRect(b.x - r, b.y + r + 5, b.size, 4);
        g.fillStyle = b.hp > 0.35 ? GOLD : RED;
        g.fillRect(b.x - r, b.y + r + 5, b.size * Math.max(0, b.hp), 4);
      }
    }

    if (s.aim) {
      const { x, y } = s.aim;
      g.strokeStyle = CREAM;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 11, 0, Math.PI * 2);
      g.stroke();

      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        g.beginPath();
        g.moveTo(x + dx * 15, y + dy * 15);
        g.lineTo(x + dx * 24, y + dy * 24);
        g.stroke();
      }

      g.fillStyle = s.jam ? RED : CYAN;
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }

    if (s.arrow) {
      const cx = this.w / 2;
      const cy = this.h / 2;
      const rx = this.w / 2 - 70;
      const ry = this.h / 2 - 70;
      const x = cx + Math.cos(s.arrow.angle) * rx;
      const y = cy + Math.sin(s.arrow.angle) * ry;
      g.save();
      g.translate(x, y);
      g.rotate(s.arrow.angle);
      g.fillStyle = GOLD;
      g.strokeStyle = NAVY_SOLID;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(16, 0);
      g.lineTo(-8, -12);
      g.lineTo(-3, 0);
      g.lineTo(-8, 12);
      g.closePath();
      g.stroke();
      g.fill();
      g.restore();
      text(
        g,
        s.arrow.label,
        x - Math.cos(s.arrow.angle) * 30,
        y - Math.sin(s.arrow.angle) * 26,
        12,
        CREAM,
        "center",
        4,
      );
    }
  }

  private topLeft(s: HudState) {
    const { g } = this;
    plate(g, 22, 20, 252, 46);
    g.fillStyle = s.hp / s.max > 0.35 ? GOLD : RED;
    g.beginPath();
    g.moveTo(32, 20);
    g.lineTo(70, 20);
    g.lineTo(60, 66);
    g.lineTo(22, 66);
    g.closePath();
    g.fill();
    planeIcon(g, 46, 43, 1.15, NAVY_SOLID);
    const health = s.hp / Math.max(1, s.max);
    segments(g, 82, 37, 128, 12, 12, health, healthColor(health));
    text(g, String(Math.ceil(s.hp)), 258, 43, 19, CREAM, "right");
    plate(g, 26, 70, 140, 26);
    text(g, "SPARES", 38, 83, 11, CREAM);

    for (let i = 0; i < Math.min(5, s.lives); i += 1) {
      planeIcon(g, 110 + i * 18, 83, 0.62, GOLD);
    }

    plate(g, 172, 70, 102, 26);
    text(g, "BANDITS", 182, 83, 11, "#ff7d5a");
    text(g, String(s.foes).padStart(2, "0"), 262, 83, 14, CREAM, "right");

    if (s.crew > 1) {
      plate(g, 26, 100, 236, 22, "rgba(26,22,46,0.7)");
      text(g, `CO-OP  ×${s.crew}${s.host ? "  ·  HOST" : ""}`, 40, 111, 11, CYAN);
    }
  }

  private mission(s: HudState, W: number) {
    const { g } = this;
    const w = 380;
    const x = W / 2 - w / 2;
    plate(g, x, 20, w, 46);
    plate(g, x + 4, 24, 54, 38, GOLD);
    text(g, String(s.stage + 1).padStart(2, "0"), x + 33, 43, 19, NAVY_SOLID, "center");
    text(g, s.title, x + 72, 43, 18, CREAM);
    text(g, s.progress, x + w - 24, 43, 16, GOLD, "right");
    segments(
      g,
      x + 26,
      68,
      w - 50,
      4,
      4,
      (s.stage + (s.phase === "clear" ? 1 : 0)) / 4,
      GOLD,
      "rgba(26,22,46,0.7)",
    );

    if (s.wave) {
      plate(g, W / 2 - 66, 76, 132, 22);
      text(g, s.wave, W / 2, 87, 11, GOLD, "center");
    }
  }

  private score(s: HudState, W: number, cinematic: boolean) {
    const { g } = this;
    plate(g, W - 206, 20, 184, 46);
    text(g, "SCORE", W - 188, 43, 11, GOLD);
    text(g, String(s.score).padStart(6, "0"), W - 36, 43, 24, CREAM, "right");

    if (s.chain > 1 && !cinematic) {
      plate(g, W - 150, 70, 128, 24, GOLD);
      text(g, `CHAIN ×${s.chain}`, W - 88, 82, 13, NAVY_SOLID, "center");
      g.fillStyle = "rgba(14, 10, 30, 0.72)";
      g.fillRect(W - 150, 98, 128, 5);
      g.fillStyle = s.chainLeft > 0.3 ? GOLD : RED;
      g.fillRect(W - 150, 98, 128 * Math.max(0, s.chainLeft), 5);
    }
  }

  private bottomLeft(s: HudState, H: number) {
    const { g } = this;
    const y = H - 190;
    text(g, String(s.speed), 22, y, 44, CREAM, "left", 7);
    g.font = `44px ${FONT}`;
    const w = g.measureText(String(s.speed)).width;
    text(g, "KNOTS", 30 + w, y + 10, 13, CREAM, "left", 4);

    if (s.boosting) {
      text(g, "»»»", 30 + w, y - 12, 18, GOLD, "left", 4);
    }

    plate(g, 22, y + 34, 222, 30);
    text(g, "BOOST", 36, y + 49, 12, CREAM);
    segments(g, 96, y + 42, 128, 14, 10, s.boost / 100, s.empty ? RED : CYAN);
    plate(g, 22, y + 70, 262, 30);
    text(g, s.jam ? "COOL" : "BARRELS", 36, y + 85, 12, s.jam ? RED : CREAM);
    segments(g, 96, y + 78, 166, 14, 12, s.heat / 100, s.heat > 70 ? RED : GOLD);
    this.specialSlot(s, y);
  }

  private specialSlot(s: HudState, y: number) {
    const { g } = this;
    const def = SPECIALS[s.special] ?? SPECIALS[0];
    const cd = s.cooldowns[s.special] ?? 0;
    const tint = def?.color ?? CREAM;
    plate(g, 22, y + 106, 262, 34);
    g.fillStyle = tint;
    g.fillRect(22, y + 106, 5, 34);
    text(g, def?.name ?? "", 38, y + 123, 15, tint);
    g.fillStyle = "rgba(255,255,255,0.14)";
    g.fillRect(136, y + 119, 82, 8);
    g.fillStyle = cd > 0 ? "rgba(255,243,209,0.6)" : tint;
    g.fillRect(136, y + 119, 82 * (1 - cd), 8);

    if (cd <= 0) {
      text(g, "ARMED", 177, y + 113, 9, tint, "center");
    }

    for (let i = 0; i < SPECIALS.length; i += 1) {
      const x = 236 + i * 12;
      const on = i === s.special;
      g.beginPath();
      g.arc(x, y + 123, on ? 5 : 3.5, 0, Math.PI * 2);
      g.fillStyle =
        (s.cooldowns[i] ?? 0) > 0 ? "rgba(255,255,255,0.25)" : (SPECIALS[i]?.color ?? CREAM);
      g.fill();

      if (on) {
        g.strokeStyle = CREAM;
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
  }

  private radar(s: HudState, W: number, H: number) {
    const { g } = this;
    const r = 74;
    const cx = W - r - 24;
    const cy = H - r - 24;
    g.fillStyle = "rgba(16,30,46,0.88)";
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#d8cbb0";
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = "rgba(126,246,255,0.18)";
    g.lineWidth = 1;

    for (const k of [0.35, 0.7]) {
      g.beginPath();
      g.arc(cx, cy, r * k, 0, Math.PI * 2);
      g.stroke();
    }

    g.beginPath();
    g.moveTo(cx - r, cy);
    g.lineTo(cx + r, cy);
    g.moveTo(cx, cy - r);
    g.lineTo(cx, cy + r);
    g.stroke();
    g.strokeStyle = "rgba(26,22,46,0.85)";
    g.lineWidth = 2;

    for (let i = 0; i < 24; i += 1) {
      const a = (i * Math.PI) / 12;
      const inner = i % 6 === 0 ? r - 9 : r - 5;
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
      g.lineTo(cx + Math.sin(a) * (r + 1), cy - Math.cos(a) * (r + 1));
      g.stroke();
    }

    const sweep = (performance.now() / 1000) * 2;
    g.fillStyle = "rgba(126,246,255,0.12)";
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, r - 3, sweep, sweep + 0.7);
    g.closePath();
    g.fill();
    const range = 600;

    for (const b of s.blips) {
      const d = Math.hypot(b.x, b.z);
      const k = Math.sqrt(Math.min(1, d / range)) * (r - 12);
      const a = Math.atan2(b.x, -b.z);
      const x = cx + Math.sin(a) * k;
      const y = cy - Math.cos(a) * k;
      const c = BLIP_COLOR[b.kind];
      g.fillStyle = c;

      if (b.kind === "ally") {
        planeIcon(g, x, y, 0.5, c);
      } else {
        g.beginPath();
        const size = BLIP_SIZE[b.kind];

        if (b.h > 30) {
          g.moveTo(x, y - size - 1);
          g.lineTo(x + size, y + size);
          g.lineTo(x - size, y + size);
        } else if (b.h < -30) {
          g.moveTo(x, y + size + 1);
          g.lineTo(x + size, y - size);
          g.lineTo(x - size, y - size);
        } else {
          g.arc(x, y, size, 0, Math.PI * 2);
        }

        g.strokeStyle = "rgba(16,30,46,0.95)";
        g.lineWidth = 1.5;
        g.stroke();
        g.fill();
      }
    }

    g.fillStyle = "rgba(16,30,46,0.95)";
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
    planeIcon(g, cx, cy, 0.75, GOLD);
    g.fillStyle = GOLD;
    g.beginPath();
    g.moveTo(cx, cy - r - 2);
    g.lineTo(cx - 6, cy - r - 10);
    g.lineTo(cx + 6, cy - r - 10);
    g.fill();

    if (!this.touch) {
      plate(g, cx - 72, cy - r - 46, 106, 28);
      text(
        g,
        `F  ${s.pursuit}`,
        cx - 19,
        cy - r - 32,
        12,
        s.pursuit === "CHASE" ? CREAM : GOLD,
        "center",
      );
    }
  }

  private center(s: HudState, W: number, H: number) {
    const { g } = this;

    if (s.countdown > 0) {
      const n = Math.ceil(s.countdown);
      text(g, n > 0 ? String(n) : "GO!", W / 2, H * 0.4, 84, GOLD, "center", 10);
      text(g, s.goal.toUpperCase(), W / 2, H * 0.4 + 64, 18, CREAM, "center", 6);
    }

    const banner = BANNERS.get(s.phase);

    if (banner !== undefined) {
      text(g, banner, W / 2, H * 0.34, 46, GOLD, "center", 9);
    }

    if (CINEMATIC.has(s.phase)) {
      return;
    }

    let y = 128;

    for (const w of s.wrecked ? [] : s.warnings.slice(0, s.callout ? 1 : 2)) {
      const blink = Math.sin(performance.now() / 90) > -0.4;
      g.font = `15px ${FONT}`;
      const tw = g.measureText(w).width + 40;
      plate(g, W / 2 - tw / 2, y, tw, 28, blink ? "rgba(200,30,20,0.92)" : "rgba(120,16,12,0.9)");
      text(g, w, W / 2, y + 14, 15, CREAM, "center");
      y += 34;
    }

    if (s.callout) {
      const pop = Math.min(1, s.calloutAge * 8);
      g.save();
      g.translate(W / 2, y + 20);
      g.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
      text(g, s.callout, 0, 0, 22, CREAM, "center", 7);
      g.restore();
    }

    for (const c of s.wrecked || s.phase === "clear" ? [] : s.captions) {
      const u = c.age / 1.1;
      const x = W / 2 + c.side * 140;
      const y2 = H * 0.42 - u * 40;
      g.save();
      g.translate(x, y2);
      g.rotate(c.side * -0.08);
      g.globalAlpha = Math.min(1, (1 - u) * 3);
      const pop = 1 + 0.4 * Math.max(0, 1 - u * 6);
      g.scale(pop, pop);
      text(g, c.text, 0, 0, c.side < 0 ? 44 : 28, c.color, "center", c.side < 0 ? 10 : 8);
      g.restore();
    }

    if (s.wrecked) {
      text(g, "SHOT DOWN", W / 2, H * 0.36, 52, RED, "center", 9);
      text(
        g,
        s.lives > 0 ? `${s.lives} PLANE${s.lives > 1 ? "S" : ""} IN RESERVE` : "NO PLANES LEFT",
        W / 2,
        H * 0.36 + 46,
        17,
        CREAM,
        "center",
        6,
      );
    } else if (s.out) {
      plate(g, W / 2 - 220, H * 0.22, 440, 64);
      text(g, "OUT OF PLANES", W / 2, H * 0.22 + 22, 22, RED, "center");
      text(
        g,
        s.spectating
          ? `WATCHING ${s.spectating.toUpperCase()}  ·  BACK NEXT SECTOR`
          : "BACK NEXT SECTOR",
        W / 2,
        H * 0.22 + 46,
        12,
        CREAM,
        "center",
      );
    }
  }

  private results(s: HudState, W: number, H: number) {
    const r = s.results;

    if (!r) {
      return;
    }

    const { g } = this;
    const a = Math.min(1, s.resultsAge * 3);
    g.fillStyle = `rgba(14,10,30,${0.8 * a})`;
    g.fillRect(0, 0, W, H);
    const y = H * 0.24;
    text(g, r.won ? "RAID COMPLETE" : "SHOT DOWN", W / 2, y, 64, r.won ? GOLD : RED, "center", 11);

    const rows: [string, string][] = [
      ["TIME", clock(r.time)],
      ["KILLS", String(r.kills)],
      ["SCORE", String(r.score)],
      ["BEST", String(r.best)],
    ];

    const cw = Math.min(168, (W - 24) / rows.length);
    const k = cw / 168;
    const th = 104 * k;
    const x0 = W / 2 - (cw * rows.length) / 2;
    const top = y + 70;

    for (const [i, [label, v]] of rows.entries()) {
      const x = x0 + i * cw;
      plate(g, x + 5 * k, top, cw - 10 * k, th, "rgba(48, 40, 92, 0.96)");
      g.fillStyle = label === "SCORE" ? GOLD : "rgba(255, 198, 50, 0.55)";
      g.fillRect(x + 5 * k + th * 0.22, top, cw - 10 * k - th * 0.22, 4 * k);
      text(g, label, x + cw / 2, top + 28 * k, 14 * k, GOLD, "center");
      text(g, v, x + cw / 2, top + 66 * k, 34 * k, CREAM, "center", 6 * k);
    }
  }
}
