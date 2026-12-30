import { isCoarsePointer } from "@repo/embed";
import { Vector3 } from "three";
import type { PerspectiveCamera } from "three";
import { distance, eye, chest, visible } from "./motion.ts";
import { heroes, base } from "./roster.ts";
import type { Actor, Match, SimEvent, Point, Team } from "./sim.ts";
import { el, kit, icon, portraitCell } from "./kit.ts";
import faces from "./heroes.webp";

const blue = "#1745d8";
const red = "#e13223";
const paper = "#fffcef";
const ink = "#101b37";
const green = "#00775a";
const teams = [blue, red];
const palette = (team: Team) => teams[team] ?? ink;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));
const portrait = new Image();

portrait.src = faces;

const project = new Vector3();

const text = (
  c: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  size: number,
  fill = ink,
  align: CanvasTextAlign = "center",
  font = "Label",
  outline = 0,
) => {
  c.textAlign = align;
  c.textBaseline = "middle";
  c.font = font === "Label" ? `700 ${size}px Label` : `${size}px Strike`;

  if (outline) {
    c.lineJoin = "round";
    c.lineWidth = outline;
    c.strokeStyle = paper;
    c.strokeText(label, x, y);
  }

  c.fillStyle = fill;
  c.fillText(label, x, y);
};

const plate = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  border = 0,
) => {
  c.save();
  c.translate(x, y);
  c.transform(1, 0, -0.1, 1, 0, 0);
  c.fillStyle = fill;
  c.fillRect(-w / 2, -h / 2, w, h);

  if (border) {
    c.strokeStyle = ink;
    c.lineWidth = border;
    c.strokeRect(-w / 2, -h / 2, w, h);
  }

  c.restore();
};

const flag = (c: CanvasRenderingContext2D, x: number, y: number, size: number, fill = paper) => {
  c.save();
  c.translate(x, y);
  c.scale(size / 24, size / 24);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(-10, -11);
  c.lineTo(0, -11);
  c.lineTo(9, -9);
  c.lineTo(9, 4);
  c.lineTo(0, 2);
  c.lineTo(-7, 2);
  c.lineTo(-7, 11);
  c.lineTo(-10, 11);
  c.fill();
  c.restore();
};

const hatch = (c: CanvasRenderingContext2D, x: number, y: number, color: string) => {
  c.fillStyle = color;
  c.save();
  c.translate(x, y);
  c.transform(1, 0, -0.53, 1, 0, 0);

  for (let i = 0; i < 5; i += 1) {
    c.fillRect(i * 5, 0, 2.7, 9);
  }

  c.restore();
};

const clock = (c: CanvasRenderingContext2D, match: Match, x: number, y: number, pulse: number) => {
  const s = Math.ceil(match.remaining);
  const timer = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "OT";
  c.save();
  c.translate(x, y);
  c.scale(1 + pulse * 0.06, 1 + pulse * 0.06);
  plate(c, 2, 3, 244, 48, ink);
  plate(c, 0, 0, 244, 48, paper, 2);
  plate(c, 0, 0, 81, 48, ink);
  text(c, timer, 0, 1, 25, s > 20 ? paper : "#ffb461", "center", "Strike");

  for (const f of match.flags) {
    const dir = f.team === 0 ? -1 : 1;
    const color = palette(f.team);
    plate(c, dir * 81, 0, 78, 44, color);
    text(c, String(match.score[f.team]), dir * 64, -2, 29, paper, "center", "Strike");
    c.globalAlpha = f.home ? 1 : 0.36;
    flag(c, dir * 97, -2, 23);
    c.globalAlpha = 1;

    for (let i = 0; i < 3; i += 1) {
      plate(c, (55 + i * 23) * dir - 2, 18, 20, 3, match.score[f.team] > i ? paper : "#101b3766");
    }
  }

  c.restore();
};

const meter = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  fraction: number,
  tint: string,
  lag = 0,
) => {
  c.save();
  c.translate(x, y);
  c.transform(1, 0, -0.13, 1, 0, 0);
  c.fillStyle = ink;
  c.fillRect(-2, -2, w + 4, h + 4);
  c.fillStyle = "#d9dae0";
  c.fillRect(0, 0, w, h);

  if (lag > fraction) {
    c.fillStyle = "#ff8045";
    c.fillRect(0, 0, w * lag, h);
  }

  c.fillStyle = tint;
  c.fillRect(0, 0, w * fraction, h);
  c.fillStyle = paper;

  for (let i = 1; i < count; i += 1) {
    c.fillRect((i * w) / count - 0.6, 0, 1.2, h);
  }

  c.restore();
};

const info = (c: CanvasRenderingContext2D, p: Actor, w: number, h: number, lag: number) => {
  const stats = heroes[p.hero];
  const health = Math.ceil(p.hp);
  const color = health < 54 ? red : blue;
  const y = h - 51;
  const heroName = stats.name.toUpperCase();
  const portraitX = 57;
  plate(c, 155, y + 3, 255, 62, ink);
  plate(c, 152, y, 255, 62, paper, 2.4);
  c.save();
  c.translate(portraitX, y);
  c.transform(1, 0, -0.1, 1, 0, 0);
  c.beginPath();
  c.rect(-32, -30, 65, 60);
  c.clip();

  if (portrait.naturalWidth) {
    const span = portrait.naturalWidth / 5;
    const { col, row } = portraitCell(p.hero);
    c.drawImage(
      portrait,
      (col + 0.11) * span,
      (row + 0.02) * span,
      span * 0.84,
      span * 0.8,
      -32,
      -30,
      65,
      60,
    );
  }

  c.restore();
  plate(c, portraitX + 33, y, 3, 62, ink);
  text(c, heroName, 104, y - 10, 21, ink, "left", "Strike");
  text(c, String(health), 226, y - 10, 25, color, "right", "Strike");
  text(c, `/ ${stats.hp}`, 233, y - 7, 17, ink, "left");
  meter(
    c,
    103,
    y + 7,
    161,
    14,
    Math.round(stats.hp / 20),
    health / stats.hp,
    color,
    lag / stats.hp,
  );
  let labelY = y - 47;

  const status = (label: string, time: number, tint: string) => {
    if (time > 0 && health > 0) {
      const span = label.length * 8 + 42;
      plate(c, 32 + span / 2, labelY, span, 21, tint, 1.5);
      text(c, `${label} · ${Math.ceil(time)}s`, 32 + span / 2, labelY, 15, paper);
      labelY -= 25;
    }
  };

  status("SLOWED", p.slow, red);
  status("ARMORED", p.shield, blue);
  status("PROTECTED", p.invulnerable, blue);
  status("HASTE", p.haste, green);
  status("DAMAGE +45%", p.boost, kit(p.hero).tint);
  const low = p.ammo <= Math.ceil(stats.ammo * 0.2);
  plate(c, w - 104, y + 3, 168, 62, ink);
  plate(c, w - 107, y, 168, 62, paper, 2.4);
  plate(c, w - 106, y - 20, 166, 21, ink);
  text(c, kit(p.hero).gun[1].toUpperCase(), w - 107, y - 19, 17, paper);
  text(c, String(p.ammo), w - 145, y + 11, 27, low ? red : ink, "right", "Strike");
  text(c, `/ ${stats.ammo}`, w - 140, y + 14, 16, ink, "left");
  meter(c, w - 101, y + 5, 62, 12, Math.min(stats.ammo, 12), p.ammo / stats.ammo, low ? red : ink);
};

interface HudPoint {
  x: number;
  y: number;
}

const nameplates = (
  c: CanvasRenderingContext2D,
  game: Match,
  camera: PerspectiveCamera,
  w: number,
  h: number,
  markers: HudPoint[],
) => {
  const from = eye(game.player);
  const labels: HudPoint[] = [];

  for (const a of game.actors) {
    if (a.id === 0 || a.hp <= 0 || !visible(from, chest(a), game.court.boxes)) {
      continue;
    }

    project.set(a.x, a.y + 2.35, a.z).project(camera);

    if (project.z > 1 || project.z < 0 || Math.abs(project.x) > 1) {
      continue;
    }

    const x = ((1 + project.x) * w) / 2;
    const y = ((1 - project.y) * h) / 2;

    if (
      y < 95 ||
      y > h - 104 ||
      x < 38 ||
      x > w - 38 ||
      (Math.abs(x - w / 2) < 57 && Math.abs(y - h / 2) < 28) ||
      markers.some((pos) => Math.abs(pos.x - x) < 93 && y > pos.y - 27 && y < pos.y + 55) ||
      labels.some((pos) => Math.abs(pos.x - x) < 72 && Math.abs(pos.y - y) < 30)
    ) {
      continue;
    }

    const stats = heroes[a.hero];
    const color = palette(a.team);
    const d = distance(game.player, a);
    const len = clamp(810 / d, 30, 68);

    if (d > 28 && a.hp === stats.hp) {
      continue;
    }

    labels.push({ x, y });

    if (d < 23) {
      text(c, stats.name.toUpperCase(), x, y - 12, 14, color, "center", "Label", 3);
    }

    c.fillStyle = ink;
    c.fillRect(x - len / 2 - 1, y - 1, len + 2, 6);
    c.fillStyle = paper;
    c.fillRect(x - len / 2, y, len, 4);
    c.fillStyle = color;
    c.fillRect(x - len / 2, y, (len * a.hp) / stats.hp, 4);
  }
};

const waypoint = (
  c: CanvasRenderingContext2D,
  match: Match,
  camera: PerspectiveCamera,
  point: Point,
  label: string,
  color: string,
  w: number,
  h: number,
  markers: HudPoint[],
  inset: number,
) => {
  const p = match.player;
  const d = distance(p, point);

  if (d < 1.6) {
    return;
  }

  project.set(point.x, point.y + 3.3, point.z).project(camera);

  const side =
    Math.sign((point.x - p.x) * Math.cos(p.yaw) - (point.z - p.z) * Math.sin(p.yaw)) || 1;

  const behind = project.z > 1 || project.z < 0;
  const edge = 58 + (side > 0 ? inset : 0);
  const off = behind || Math.abs(project.x) > 1 - (2 * edge) / w;
  const x = off ? w / 2 + side * (w / 2 - edge) : (w / 2) * (1 + project.x);
  let y = behind ? h * 0.43 : clamp(((1 - project.y) * h) / 2 - 47, 116, h - 136);

  if (off) {
    y = h * (color === red ? 0.33 : 0.46);
  }

  if (Math.abs(x - w / 2) < 86) {
    y = Math.max(123, Math.min(y, h * 0.5 - 125));
  }

  for (const other of markers) {
    if (Math.abs(other.x - x) < 112 && Math.abs(other.y - y) < 56) {
      y = other.y >= 179 ? other.y - 56 : other.y + 56;
    }
  }

  markers.push({ x, y });
  plate(c, x, y - 4, 30, 28, color, 1.8);
  flag(c, x, y - 4, 18);

  if (off) {
    text(c, side === 1 ? "›" : "‹", x + side * 28, y - 2, 34, color, "center", "Strike", 4);
  }

  const caption = `${label} · ${Math.round(d)}m`;
  plate(c, x, y + 20, Math.max(78, caption.length * 7.6), 20, ink);
  text(c, caption, x, y + 20, 15, paper);
};

const objectives = (
  c: CanvasRenderingContext2D,
  m: Match,
  cam: PerspectiveCamera,
  w: number,
  h: number,
  markers: HudPoint[],
  inset: number,
) => {
  const [a, b] = m.flags;
  const carrying = b.carrier === 0;

  if (!carrying) {
    waypoint(c, m, cam, b, b.carrier === null ? "TAKE" : "ESCORT", red, w, h, markers, inset);
  }

  if (!a.home) {
    waypoint(c, m, cam, a, a.carrier === null ? "RETURN" : "STOP", blue, w, h, markers, inset);
  } else if (carrying || b.carrier !== null) {
    waypoint(c, m, cam, base(0), "HOME", blue, w, h, markers, inset);
  }

  if (carrying || !a.home) {
    let label = "RECOVER YOUR FLAG";

    if (carrying) {
      label = a.home ? "BRING THE FLAG HOME" : "HOLD THE FLAG  /  RECOVER BLUE";
    }

    const y = 85;
    plate(c, w / 2, y, label.length * 8.7 + 18, 26, a.home ? blue : ink);
    text(c, label, w / 2, y, 16, paper);
  }
};

const power = (key: "shift" | "ability", p: Actor) => {
  const node = el(key);
  const timer = node.querySelector("time");
  const cd = Math.ceil(p[key]);
  const charge = p[key] / heroes[p.hero][key];

  if (charge || node.classList.contains("cooling")) {
    node.style.setProperty("--cooldown", `${Math.round(charge * 100)}%`);
  }

  if (timer && timer.textContent !== (cd ? String(cd) : "")) {
    timer.textContent = cd ? String(cd) : "";
    node.classList.toggle("cooling", cd > 0);
  }
};

const reticle = (
  c: CanvasRenderingContext2D,
  p: Actor,
  x: number,
  y: number,
  hit: number,
  head: boolean,
) => {
  c.save();
  c.translate(x, y);
  c.beginPath();
  const radius = heroes[p.hero].pellets > 1 ? 20 : 11;
  const spread = radius + p.fire * 10;

  for (let i = 0; i < 4; i += 1) {
    c.rotate(Math.PI / 2);
    c.moveTo(spread * Math.cos(0.26), spread * Math.sin(0.26));
    c.arc(0, 0, spread, 0.26, Math.PI / 2 - 0.26);
  }

  c.strokeStyle = paper;
  c.lineWidth = 3.6;
  c.stroke();
  c.strokeStyle = ink;
  c.lineWidth = 1.7;
  c.stroke();
  c.fillStyle = paper;
  c.fillRect(-3, -3, 6, 6);
  c.fillStyle = ink;
  c.fillRect(-2, -2, 4, 4);

  if (hit > 0) {
    c.beginPath();

    for (let i = 0; i < 4; i += 1) {
      c.rotate(Math.PI / 2);
      const kick = hit * 20;
      c.moveTo(7 + kick, 7 + kick);
      c.lineTo(16 + kick, 16 + kick);
    }

    c.strokeStyle = paper;
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = head ? red : blue;
    c.lineWidth = 3;
    c.stroke();
  }

  if (p.reload > 0) {
    c.beginPath();
    c.lineWidth = 4;
    c.strokeStyle = blue;
    c.arc(0, 0, 26, -Math.PI / 2, Math.PI * (1.5 - (2 * p.reload) / heroes[p.hero].reload));
    c.stroke();
    text(c, "RELOADING", 0, 46, 18, ink, "center", "Label", 4);
  }

  c.restore();
};

export class Hud {
  private readonly c: CanvasRenderingContext2D;
  private w = 0;
  private inset = 0;
  private readonly markers: HudPoint[] = [];
  private h = 0;
  private hurt = 0;
  private direction = 0;
  private healed = 0;
  private hit = 0;
  private head = false;
  private message = "";
  private notice = 0;
  private tint = blue;
  private killer = "";
  private amount = 0;
  private lag = 0;
  private scorePulse = 0;
  private readonly feed: { label: string; tint: string; age: number }[] = [];
  constructor() {
    const canvas = el("hud");
    const c = canvas instanceof HTMLCanvasElement ? canvas.getContext("2d") : null;

    if (!c) {
      throw new Error("HUD not available");
    }

    this.c = c;
    this.resize();
  }
  resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    const scale = clamp(Math.min(innerWidth / 1040, innerHeight / 690), 0.65, 1.38);
    const { c } = this;
    c.canvas.width = innerWidth * ratio;
    c.canvas.height = innerHeight * ratio;
    this.w = innerWidth / scale;
    this.inset =
      isCoarsePointer() && innerWidth > innerHeight
        ? (innerWidth * 0.05 + Math.max(44, innerHeight * 0.07)) / scale
        : 0;
    this.h = innerHeight / scale;
    c.setTransform(scale * ratio, 0, 0, scale * ratio, 0, 0);
  }
  reset(p: Actor) {
    this.hit = 0;
    this.hurt = 0;
    this.healed = 0;
    this.notice = 0;
    this.killer = "";
    this.lag = p.hp;
    this.feed.length = 0;
    this.scorePulse = 0;

    for (const key of ["shift", "ability"] as const) {
      const [symbol, name, help] = kit(p.hero)[key];
      const node = el(key);
      node.setAttribute("aria-label", name);
      node.title = `${name} · ${help}`;
      node.classList.remove("cooling");
      node.innerHTML = `<span class="skill-name">${name}</span>${icon(symbol)}<time></time><kbd>${key === "shift" ? "Shift" : "E"}</kbd>`;
    }
  }
  private announce(label: string, color: string) {
    this.message = label;
    this.notice = 1.35;
    this.tint = color;
  }
  event(m: Match, e: SimEvent) {
    const a = m.actors[e.actor ?? -1];

    if (e.type === "kill") {
      const victim = m.actors[e.target];

      if (victim && a) {
        this.feed.unshift({
          age: 0,
          label: `${heroes[a.hero].name}  ›  ${heroes[victim.hero].name}`.toUpperCase(),
          tint: palette(a.team),
        });

        if (this.feed.length > 2) {
          this.feed.pop();
        }
      }

      if (e.actor === 0 && victim) {
        this.announce(`ELIMINATED  /  ${heroes[victim.hero].name.toUpperCase()}`, red);
      }

      if (e.target === 0 && a) {
        this.killer = heroes[a.hero].name.toUpperCase();
      }
    }

    if (e.type === "hit") {
      if (e.actor === 0) {
        this.head = e.head;
        this.amount = Math.round(e.amount);
        this.hit = 0.24;
      }

      if (e.target === 0 && a) {
        this.hurt = 0.37;
        this.direction = Math.atan2(a.x - m.player.x, m.player.z - a.z);
      }
    }

    if (e.type === "heal" && e.target === 0) {
      this.healed = 0.4;
    }

    if (e.type === "flag") {
      this.flagEvent(e);
    }
  }
  private flagEvent(e: Extract<SimEvent, { type: "flag" }>) {
    if (e.action === "capture") {
      this.scorePulse = 1;
    }

    const team = e.team === 0 ? "BLUE" : "RED";

    const verbs = {
      capture: "SCORES",
      drop: "FLAG DROPPED",
      return: "FLAG RETURNED",
      take: "FLAG TAKEN",
    };

    const scoring = e.team === 0 ? 1 : 0;
    const scorer = scoring === 0 ? "BLUE" : "RED";
    const name = e.action === "capture" ? scorer : team;
    this.announce(`${name} ${verbs[e.action]}`, palette(e.action === "capture" ? scoring : e.team));
  }
  draw(m: Match, camera: PerspectiveCamera, dt: number, reduced: boolean) {
    const { c, w, h } = this;
    const p = m.player;
    const x = w / 2;
    const y = h / 2;
    c.clearRect(0, 0, w, h);

    if (this.hurt > 0 || this.healed > 0) {
      const grad = c.createRadialGradient(x, y, h * 0.25, x, y, Math.max(w, h) * 0.56);
      grad.addColorStop(0, "transparent");
      grad.addColorStop(1, this.hurt > 0 ? red : green);
      c.globalAlpha = Math.max(this.hurt, this.healed) * (reduced ? 0.48 : 1.15);
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }

    if (this.hurt > 0) {
      c.save();
      c.translate(x, y);
      c.rotate(this.direction + p.yaw);
      c.fillStyle = red;
      c.beginPath();
      c.moveTo(-19, -76);
      c.lineTo(0, -87);
      c.lineTo(19, -76);
      c.lineTo(0, -80);
      c.fill();
      c.lineWidth = 1.25;
      c.strokeStyle = paper;
      c.closePath();
      c.stroke();
      c.restore();
    }

    this.markers.length = 0;

    if (p.hp > 0) {
      objectives(c, m, camera, w, h, this.markers, this.inset);
      nameplates(c, m, camera, w, h, this.markers);
      reticle(c, p, x, y, this.hit, this.head);

      if (this.hit > 0) {
        text(
          c,
          String(this.amount),
          x + 32,
          y - 28 + (reduced ? 0 : (this.hit - 0.24) * 80),
          19,
          this.head ? red : ink,
          "left",
          "Strike",
          3,
        );
      }

      if (this.notice > 0) {
        const life = this.notice / 1.35;
        const width = this.message.length * 9.8 + 32;
        c.save();
        c.globalAlpha = Math.min(1, life * 6);
        const offset = reduced ? 0 : Math.max(0, life - 0.88) ** 2 * 850;
        c.translate(x, y + Math.min(105, h * 0.18) + offset);
        plate(c, 2, 3, width, 31, ink);
        plate(c, 0, 0, width, 31, this.tint, 2);
        hatch(c, -width / 2 - 27, -5, ink);
        hatch(c, width / 2 + 9, -5, ink);
        text(c, this.message, 0, 1, 18, paper, "center", "Strike");
        c.restore();
      }
    } else {
      c.fillStyle = "#11193166";
      c.fillRect(0, 0, w, h);
      plate(c, x, y, 360, 100, ink);
      meter(c, x - 178, y + 51, 360, 7, 4, 1 - p.respawn / 4, blue);
      text(c, `TAGGED BY ${this.killer}`, x, y - 21, 20, paper);
      text(c, `RESPAWNING IN ${Math.ceil(p.respawn)}`, x, y + 17, 32, paper, "center", "Strike");
    }

    if (w > 750) {
      plate(c, 111, 36, 170, 27, ink);
      text(c, `${m.court.name.toUpperCase()}    /    3V3`, 111, 36, 18, paper);
      hatch(c, 29, 57, blue);
      text(c, "FIRST TO 3 CAPTURES", 58, 62, 15, ink, "left", "Label", 4);
    }

    for (const [index, entry] of this.feed.entries()) {
      entry.age += dt;

      if (w > 850 && entry.age < 3) {
        c.globalAlpha = Math.min(1, (3 - entry.age) * 3);

        const px =
          w - (this.inset ? 202 : 168) + (reduced ? 0 : Math.max(0, 1 - entry.age * 6) * 20);

        plate(c, px, 33 + index * 28, 137, 24, entry.tint, 1.4);
        text(c, entry.label, px, 33 + index * 28, 16, paper);
        c.globalAlpha = 1;
      }
    }

    clock(c, m, x, 43, reduced ? 0 : this.scorePulse);
    this.scorePulse *= Math.exp(-6 * dt);
    c.save();
    const scale = Math.min(1, w / 590);
    c.scale(scale, scale);
    this.lag = Math.max(p.hp, this.lag - dt * 135);
    info(c, p, w / scale, h / scale, this.lag);
    c.restore();
    power("shift", p);
    power("ability", p);
    this.hurt -= dt;
    this.healed -= dt;
    this.notice -= dt;
    this.hit -= dt;
  }
}
