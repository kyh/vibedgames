import { Effects } from "./effects.ts";
import { drawFighter, drawHead } from "./fighters.ts";
import { stageList, tag } from "./menus.ts";
import { drawPlatforms } from "./platforms.ts";
import { drawPath } from "./trajectory.ts";
import type { Point } from "./trajectory.ts";
import { stats } from "./sim.ts";
import { stages } from "./types.ts";
import type { CombatEvent, Fighter, Match, Mode, Player, Stage } from "./types.ts";

type Pen = CanvasRenderingContext2D;

const ink = "#091226";
const sun = "#ffca38";
const team = ["#ff5139", "#3ac4fc"] as const;
const portrait = matchMedia("(orientation: portrait)");
const score = document.querySelector<HTMLCanvasElement>("#portrait-score")?.getContext("2d");
const stageArt = new Map<Stage, HTMLImageElement>();

for (const s of stageList) {
  const img = new Image();
  img.src = `./art/${s}.webp`;
  stageArt.set(s, img);
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

const lettering = (
  c: Pen,
  title: string,
  x: number,
  y: number,
  size: number,
  color: string,
  stroke = 0,
) => {
  c.save();
  c.translate(x, y);
  c.transform(1, 0, -0.13, 1, 0, 0);
  c.fillStyle = color;
  c.strokeStyle = ink;
  c.lineJoin = "round";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `${size}px Anton, sans-serif`;

  if (stroke) {
    c.lineWidth = stroke;
    c.strokeText(title, 0, 1);
  }

  c.fillText(title, 0, 0);
  c.restore();
};

const plaque = (c: Pen, x: number, y: number, w: number, h: number, color: string) => {
  c.beginPath();
  c.moveTo(x + 0.18 * h, y);
  c.lineTo(x + w, y);
  c.lineTo(x + w - 0.18 * h, y + h);
  c.lineTo(x, y + h);
  c.closePath();
  c.fillStyle = color;
  c.fill();
};

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const meters = (c: Pen, f: Fighter) => {
  plaque(c, 58, 55, 229, 11, ink);
  const charge = clamp(1 - f.specialCooldown / stats[f.hero].cooldown, 0, 1);

  if (charge > 0) {
    plaque(c, 63, 59, 218 * charge + 2, 5, charge === 1 ? sun : "#a3aeca");
  }

  if (f.guard < 100 || f.action === "shield") {
    plaque(c, 58, 65, 229, 11, ink);
    plaque(c, 63, 68, 220, 5, "#364662");
    const guard = clamp(f.guard / 100, 0, 1);

    if (guard > 0) {
      plaque(c, 63, 68, 218 * guard + 2, 5, guard < 0.3 ? "#ff5c47" : "#68edff");
    }
  }
};

const fighterHud = (c: Pen, m: Match, p: Player, label: string, stacked: boolean) => {
  const f = m.fighters[p];
  const dir = p ? -1 : 1;
  const inset = stacked ? 62 : 188;
  c.save();
  c.translate(p ? 1280 - inset : inset, stacked ? 153 : 25);

  if (stacked) {
    c.scale(1.81, 1.81);
  }

  c.scale(dir, 1);
  plaque(c, -18, -2, 318, 70, ink);
  plaque(c, -10, 0, 303, 61, "#26354c");
  plaque(c, -10, 1, 298, 60, "#111d31");
  meters(c, f);

  c.beginPath();
  c.arc(23, 32, 43, 0, Math.PI * 2);
  c.fillStyle = team[p];
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = ink;
  c.stroke();
  c.save();
  c.translate(21, f.hero === "yuna" ? 41 : 37);
  const scale = f.hero === "yuna" ? 0.78 : 0.92;
  c.scale(scale, scale);
  drawHead(c, f.hero, m.tick);
  c.restore();
  c.scale(dir, 1);
  lettering(c, f.hero.toUpperCase(), dir * 121, 17, stacked ? 26 : 23, "#fff");
  const base = f.damage > 44 ? sun : "#fff";
  const danger = f.damage > 83 ? "#ff573f" : base;
  lettering(c, `${Math.round(f.damage)}%`, dir * 226, 29, 39, danger, 3);

  if (m.training) {
    lettering(c, "∞", dir * 118, 44, 20, team[p]);
  } else {
    for (let i = 0; i < 3; i += 1) {
      c.save();
      c.translate(dir * (98 + 21 * i), 42);
      c.rotate(Math.PI / 4);
      c.fillStyle = i < f.stocks ? team[p] : "#435263";
      c.fillRect(-6, -6, 12, 12);
      c.restore();
    }
  }

  const badge = stacked ? 30 : 25;
  plaque(c, dir * 19 - badge, 56, badge * 2, stacked ? 29 : 22, ink);
  lettering(c, label, dir * 19, stacked ? 70 : 67, stacked ? 21 : 16, team[p]);
  c.restore();
};

const hud = (c: Pen, m: Match, mode: Mode, side: Player, stacked: boolean) => {
  const names = [tag(mode, 0), tag(mode, 1)];
  const label = (p: Player) => (mode === "online" && p === side ? "YOU" : (names[p] ?? ""));

  if (stacked) {
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  }

  fighterHud(c, m, 0, label(0), stacked);
  fighterHud(c, m, 1, label(1), stacked);
  const t = Math.ceil(m.remaining / 60);
  const time = m.training ? "TRAINING" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  c.save();

  if (stacked) {
    c.translate(640, 62);
    c.scale(1.85, 1.85);
    c.translate(-640, -52);
  }

  plaque(c, 571, 24, 138, 58, ink);
  plaque(c, 577, 77, 122, 4, sun);
  lettering(c, time, 640, 52, m.training ? 25 : 36, t <= 10 ? team[0] : "#fff");
  c.restore();
};

const marker = (c: Pen, f: Fighter, p: Player, label: string) => {
  const scale = portrait.matches ? 2 : 1;
  const y = clamp(f.y - (f.hero === "yuna" ? 160 : 137) - 17 * (scale - 1), 21 * scale, 675);
  const x = clamp(f.x, 28 * scale, 1280 - 28 * scale);
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.beginPath();
  c.moveTo(-8, 6);
  c.lineTo(8, 6);
  c.lineTo(0, 17);
  c.closePath();
  c.fillStyle = team[p];
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.stroke();
  c.fill();
  lettering(c, label, 0, -7, 18, team[p], 4);
  c.restore();
};

const shadow = (c: Pen, m: Match, f: Fighter) => {
  const under = stages[m.stage].filter((a) => f.y <= a.y && f.x >= a.x && f.x <= a.x + a.w);
  const d = Math.min(...under.map((a) => a.y)) - f.y;

  if (d >= 230) {
    return;
  }

  c.fillStyle = `rgba(9,14,26,${0.42 - d / 600})`;
  c.beginPath();
  c.ellipse(f.x, f.y + d + 1, 42 - d * 0.08, 6, 0, 0, Math.PI * 2);
  c.fill();
};

const petals = (c: Pen, tick: number, night: boolean) => {
  for (let i = 0; i < 28; i += 1) {
    const t = tick * (0.6 + (i % 5) * 0.1);
    const x = ((t + i * 589) % 1320) - 20;
    const y = ((i * 123 + t * 0.44) % 760) - 25 + 16 * Math.sin(t * 0.024 + i);
    const leaf = i % 2 ? "#c93310" : "#f89c25";
    c.fillStyle = night ? "#ffcaed" : leaf;
    c.beginPath();
    c.ellipse(x, y, 2 + (i % 5), 1 + Math.sin(t * 0.06), i + t * 0.03, 0, 2 * Math.PI);
    c.fill();
  }
};

const roundMessage = (c: Pen, m: Match, count: number, end: number) => {
  if (!end && (count > 0 || (m.tick < 34 && !m.training))) {
    const scale = count > 0 ? 1 + ((count % 60) / 60) ** 6 * 0.3 : 1;
    lettering(
      c,
      count > 0 ? String(Math.ceil(count / 60)) : "FIGHT!",
      640,
      302,
      104 * scale,
      sun,
      15,
    );

    if (count > 0) {
      lettering(c, "3 LIVES   •   KNOCK YOUR RIVAL OFF THE STAGE", 640, 389, 22, "#fff", 6);
    }
  }

  if (end > 0) {
    lettering(c, m.remaining <= 0 ? "TIME!" : "K.O.!", 640, 320, 125, sun, 19);
  }
};

const backdrop = (c: Pen, m: Match, reduced: boolean) => {
  const bg = stageArt.get(m.stage);

  if (bg && bg.naturalWidth > 0) {
    c.drawImage(bg, 0, 0, 1280, 720);
  } else {
    c.fillStyle = "#679ab2";
    c.fillRect(0, 0, 1280, 720);
  }

  const haze = c.createLinearGradient(0, 0, 0, 720);
  haze.addColorStop(0, "#060b2508");
  haze.addColorStop(0.43, "#2438630c");
  haze.addColorStop(0.77, m.stage === "moon" ? "#29154223" : "#12274739");
  haze.addColorStop(1, "#10203d44");
  c.fillStyle = haze;
  c.fillRect(0, 0, 1280, 720);

  if (!reduced) {
    petals(c, m.tick, m.stage === "moon");
  }
};

const terrain = (c: Pen, m: Match, reduced: boolean) => {
  drawPlatforms(c, m.stage, reduced ? 0 : m.tick);

  for (const f of m.fighters) {
    if (f.action !== "ko") {
      shadow(c, m, f);
      const halo = c.createRadialGradient(f.x, f.y - 56, 22, f.x, f.y - 56, 98);
      halo.addColorStop(0, "#fffbe27a");
      halo.addColorStop(1, "#fffbe200");
      c.fillStyle = halo;
      c.fillRect(f.x - 98, f.y - 154, 196, 196);
    }
  }
};

export const drawShowcase = (c: Pen, m: Match, reduced: boolean) => {
  c.save();
  backdrop(c, m, reduced);
  terrain(c, m, reduced);

  for (const f of m.fighters) {
    if (f.action !== "ko") {
      drawFighter(c, f, m.tick);
    }
  }

  c.restore();
};

const neutralCamera = { x: 640, y: 360, zoom: 1 };

const track = (previous: typeof neutralCamera, m: Match) => {
  const [a, b] = m.fighters;
  const heights = stages[m.stage].map((platform) => platform.y);
  const left = clamp(Math.min(a.x, b.x) - 226, 0, 1280);
  const right = clamp(Math.max(a.x, b.x) + 226, 0, 1280);
  const highestLedge = Math.min(...heights);
  const lowestLedge = Math.max(...heights);
  const feet = Math.max(a.y, b.y);
  const top = Math.max(0, Math.min(Math.min(a.y, b.y) - 256, highestLedge - 96));
  const bottom = Math.min(720, Math.max(feet + 112, Math.min(feet + 216, lowestLedge + 38)));
  const limit = Math.min(1280 / (right - left), 720 / (bottom - top));
  const separation = Math.hypot(a.x - b.x, (a.y - b.y) * 1.45);

  const target =
    a.action === "ko" || b.action === "ko"
      ? 1
      : Math.min(limit, 1 + clamp((935 - separation) / 1290, 0, 0.53));

  const zoom = Math.min(
    limit,
    previous.zoom + (target - previous.zoom) * (target < previous.zoom ? 0.18 : 0.045),
  );

  const pan = (center: number, focus: number, min: number, max: number, span: number) => {
    const half = span / (2 * zoom);

    return clamp(
      center + (focus - center) * 0.1,
      Math.max(half, max - half),
      Math.min(span - half, min + half),
    );
  };

  const x = pan(previous.x, (a.x + b.x) / 2, left, right, 1280);
  const y = pan(previous.y, (a.y + b.y) / 2 - 108, top, bottom, 720);

  return { x, y, zoom };
};

export class Arena {
  private readonly effects = new Effects();
  private shake = 0;
  private camera = neutralCamera;
  private reducedOverride?: boolean;

  get reduced() {
    return this.reducedOverride ?? reducedMotion.matches;
  }

  set reduced(value: boolean) {
    this.reducedOverride = value;

    if (value) {
      this.resetCamera();
    }
  }

  private resetCamera() {
    this.camera = neutralCamera;
    this.shake = 0;
  }

  update(m: Match, events: CombatEvent[]) {
    this.effects.update(m, events);

    if (this.reduced) {
      this.resetCamera();

      return;
    }

    this.shake *= 0.72;

    for (const e of events) {
      if (e.type === "ko" || e.type === "break") {
        this.shake = 12;
      }

      if (e.type === "hit") {
        this.shake = 4 + (e.power ?? 0) * 7;
      }
    }

    this.camera = track(this.camera, m);
  }

  draw(c: Pen, m: Match, mode: Mode, side: Player, count: number, end: number, path: Point[] = []) {
    c.save();

    if (this.reduced) {
      this.resetCamera();
    }

    const { x, y, zoom } = this.camera;
    c.save();
    const depth = 1 + (zoom - 1) * 0.24;
    c.translate(640 + 0.24 * zoom * (640 - x), 360 + 0.24 * zoom * (360 - y));
    c.scale(depth, depth);
    c.translate(-640, -360);
    backdrop(c, m, this.reduced);
    c.restore();

    c.save();
    c.translate(640 + this.shake * Math.cos(m.tick * 2), 360 + this.shake * Math.sin(m.tick * 2.4));
    c.scale(zoom, zoom);
    c.translate(-x, -y);
    terrain(c, m, this.reduced);

    this.effects.behind(c, m, this.reduced);
    drawPath(c, path);

    for (const [i, f] of m.fighters.entries()) {
      if (f.action === "ko") {
        continue;
      }

      c.save();

      if (f.invuln > 0) {
        c.globalAlpha = this.reduced ? 0.74 : 0.53 + 0.25 * Math.cos(m.tick * 0.22);
      }

      drawFighter(c, f, m.tick);
      c.restore();
      marker(c, f, i === 0 ? 0 : 1, mode === "online" && i === side ? "YOU" : tag(mode, i));
    }

    this.effects.front(c, m);
    c.restore();
    const board = portrait.matches ? score : null;
    hud(board ?? c, m, mode, side, Boolean(board));
    roundMessage(c, m, count, end);
    c.restore();
  }
}
