import { Vector3 } from "three";
import { HEIGHT, MID_Y, NET_X, WIDTH, GOAL_HALF } from "./sport.ts";
import { GOAL_TIME } from "./sim.ts";
import { REPLAY_START, REPLAY_IMPACT } from "./replay.ts";
import type { PerspectiveCamera } from "three";
import type { Car, Match, Team } from "./sim.ts";

type Pen = CanvasRenderingContext2D;

const ink = "#061029";
const gold = "#ffe82f";
const white = "#fff";
const bright = (team: Team) => (team === 0 ? "#63eaff" : "#ffad51");
const paint = (team: Team) => (team === 0 ? "#1063d7" : "#f45317");

const rect = (ctx: Pen, color: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};

const label = (ctx: Pen, value: string, x: number, y: number, size: number, color = white) => {
  ctx.font = `${size}px Turbo, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size >= 20 ? 4 : 2;
  ctx.strokeStyle = ink;
  ctx.strokeText(value, x, y + 1);
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
};

const meter = (ctx: Pen, c: Car, x: number, y: number) => {
  ctx.fillStyle = "#071629e6";
  ctx.beginPath();
  ctx.arc(x, y, 23, 0, 2 * Math.PI);
  ctx.fill();
  const active = c.boosting ? white : "#ffce40";
  ctx.lineWidth = 3;

  for (let i = 0; i < 12; i += 1) {
    const start = Math.PI * (0.725 + i * 0.13);
    ctx.strokeStyle = c.boost <= (i * 100) / 12 ? "#3e526e" : active;
    ctx.beginPath();
    ctx.arc(x, y, 19, start, start + 0.37);
    ctx.stroke();
  }

  label(ctx, String(Math.round(c.boost)), x, y - 2, 13);
  label(ctx, "BOOST", x, y + 10, 7, c.boosting ? gold : white);
};

const map = (ctx: Pen, m: Match, x: number, y: number) => {
  ctx.save();
  ctx.translate(x, y);

  const box = (w: number, h: number) => {
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 6);
  };

  box(72, 44);
  ctx.fillStyle = "#070834bd";
  ctx.fill();
  ctx.strokeStyle = "#dadcff7a";
  ctx.lineWidth = 1;
  box(67, 39);
  ctx.stroke();
  rect(ctx, "#dadcff8a", 0, -19, 1, 38);

  const sx = 66 / WIDTH;
  const sy = 38 / HEIGHT;
  const post = Math.round(GOAL_HALF * sy);

  for (const c of m.cars) {
    rect(ctx, bright(c.team), c.team === 0 ? -35 : 32, -post, 4, 2 * post);
    ctx.save();
    ctx.translate((c.x - NET_X) * sx, (c.y - MID_Y) * sy);
    ctx.rotate(c.angle);
    ctx.fillStyle = paint(c.team);
    ctx.strokeStyle = bright(c.team);
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3, 3);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-3, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const bx = (m.ball.x - NET_X) * sx;
  const by = (m.ball.y - MID_Y) * sy;
  rect(ctx, ink, bx - 3, by - 3, 6, 6);
  rect(ctx, white, bx - 2, by - 2, 4, 4);
  ctx.restore();
};

const marker = (
  ctx: Pen,
  m: Match,
  cam: PerspectiveCamera,
  team: Team,
  w: number,
  h: number,
  invert: boolean,
) => {
  const { ball: b } = m;
  const point = new Vector3(b.x, b.z + 10, b.y).project(cam);

  if (point.z < 1 && point.z > -1 && Math.abs(point.x) < 0.98 && Math.abs(point.y) < 0.98) {
    return;
  }

  const car = m.cars[team];
  const side = (b.y - car.y) * Math.cos(car.angle) - (b.x - car.x) * Math.sin(car.angle);

  const right =
    point.z < 1 && Math.abs(point.x) > 0.98 ? point.x * (invert ? -1 : 1) > 0 : side >= 0;

  const x = right ? w - 20 : 20;
  const y = Math.round(h * (point.y * (invert ? -1 : 1) > 0 ? 0.46 : 0.59));
  label(ctx, "BALL", x, y, 9, gold);

  for (let i = 0; i < 5; i += 1) {
    rect(ctx, ink, x + (right ? 1 : -1) * (i + 1) - 1, y + 8 + i, 3, 1);
    rect(ctx, gold, x + (right ? 1 : -1) * i, y + 7 + i, 2, 1);
    rect(ctx, gold, x + (right ? 1 : -1) * i, y + 15 - i, 2, 1);
  }
};

interface DriverDisplay {
  team: Team;
  w: number;
  h: number;
  duo: boolean;
  invert: boolean;
  time: number;
  pickup: number;
  dash: number;
  reduced: boolean;
  wide: boolean;
  tracking: boolean;
  touch: boolean;
}

const rush = (ctx: Pen, w: number, h: number, team: Team, travel: number, amount: number) => {
  ctx.save();
  ctx.translate(w / 2, h * 0.49);
  ctx.globalAlpha = amount * 0.57;

  for (let i = 0; i < 12; i += 1) {
    const f = (travel * 2.8 + i * 0.371) % 1;
    const y = h * (((i % 6) - 2.5) * 0.162);
    const x = (i < 6 ? 1 : -1) * w;
    const start = 0.38 + f * 0.12;
    const end = start + 0.032 + (i % 3) * 0.014;
    ctx.fillStyle = i % 2 ? white : bright(team);
    ctx.beginPath();
    ctx.moveTo(x * start, y * start * 2);
    ctx.lineTo(x * end, y * end * 2 - 1);
    ctx.lineTo(x * end, y * end * 2 + 1);
    ctx.fill();
  }

  ctx.restore();
};

const visible = (p: Vector3) => p.z > 0 && p.z < 1;
const target = new Vector3();
const other = new Vector3();
const driver = new Vector3();

const pointer = (ctx: Pen, x: number, y: number, team: Team) => {
  for (let i = 0; i < 6; i += 1) {
    rect(ctx, ink, x - 6 + i, y - 7 + i, 13 - 2 * i, 2);
    rect(ctx, bright(team), x - 5 + i, y - 7 + i, 11 - 2 * i, 1);
  }
};

const driverTag = (ctx: Pen, options: DriverDisplay, bx: number, by: number) => {
  const { team, w, h, invert } = options;
  const flip = invert ? -1 : 1;
  const x = Math.round((w * (1 + driver.x * flip)) / 2);
  const y = Math.round((h * (1 - driver.y * flip)) / 2);

  if (visible(driver) && y > 34 && Math.hypot(bx - x, by - y + 4) > 23) {
    pointer(ctx, x, y, team);
  }
};

const rivalTag = (ctx: Pen, x: number, y: number, options: DriverDisplay) => {
  if (x > 37 && x < options.w - 37 && y > 54 && !options.duo) {
    rect(ctx, "#05112fe0", x - 24, y - 20, 48, 11);
    rect(ctx, bright(1), x - 24, y - 20, 2, 11);
    label(ctx, "RIVAL", x, y - 15, 8);
  }
};

const occluded = (bx: number, by: number, ox: number, oy: number) =>
  visible(target) && Math.abs(bx - ox) < 43 && by >= oy - 40 && by <= oy + 22;

const pipOnScreen = (x: number, y: number, w: number, h: number) =>
  visible(target) && y > h * 0.55 && y < h && x > 10 && x < w - 10;

const locate = (ctx: Pen, m: Match, camera: PerspectiveCamera, options: DriverDisplay) => {
  const { team, w, h, invert } = options;
  const car = m.cars[team];
  const rival = m.cars[team === 0 ? 1 : 0];
  const b = m.ball;
  const flip = invert ? -1 : 1;
  target.set(b.x, b.z + 10, b.y).project(camera);
  other.set(rival.x, rival.z + (options.wide ? 23 : 15), rival.y).project(camera);
  const ox = Math.round((w * (1 + other.x * flip)) / 2);
  const oy = Math.round((h * (1 - other.y * flip)) / 2);
  const bx = Math.round((w * (1 + target.x * flip)) / 2);
  const by = Math.round((h * (1 - target.y * flip)) / 2);

  if (options.wide) {
    driver.set(car.x, car.z + 22, car.y).project(camera);
    driverTag(ctx, options, bx, by);
  }

  const pipY = by - Math.round(h * 0.15);
  const close = Math.hypot(car.x - b.x, car.y - b.y) <= 48;
  const pip = !options.wide && close && pipOnScreen(bx, by, w, h);

  if (
    visible(other) &&
    !occluded(bx, by, ox, oy) &&
    ox > 6 &&
    ox < w - 6 &&
    oy > 39 &&
    oy < h - 20 &&
    (!pip || Math.hypot(bx - ox, pipY - oy) > 16)
  ) {
    rivalTag(ctx, ox, oy, options);

    pointer(ctx, ox, oy, rival.team);
  }

  if (pip) {
    for (let i = -3; i <= 3; i += 1) {
      const d = 3 - Math.abs(i);
      rect(ctx, ink, bx - d - 1, pipY + i, 2 * d + 3, 2);
      rect(ctx, white, bx - d, pipY + i, 2 * d + 1, 1);
    }
  }
};

export const driverHud = (
  ctx: Pen,
  m: Match,
  camera: PerspectiveCamera,
  options: DriverDisplay,
) => {
  const { team, w, h, duo, invert, pickup, dash, reduced, wide } = options;
  const car = m.cars[team];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  if (!wide && !reduced && (dash || car.boosting)) {
    const power = dash ? 1 : Math.max(0, (Math.hypot(car.vx, car.vy) - 108) / 50);
    rush(ctx, w, h, team, options.time, power);
  }

  marker(ctx, m, camera, team, w, h, invert);
  locate(ctx, m, camera, options);
  const pulse = reduced ? 0 : Math.max(0, pickup - 0.25) * 0.34;
  ctx.save();
  const raised = options.touch && wide;
  const meterY = options.touch ? Math.round(h * 0.37) : h - 30;
  ctx.translate(raised ? 31 : w - 31, raised ? Math.min(72, Math.round(h * 0.23)) : meterY);
  ctx.scale(1 + pulse, 1 + pulse);
  meter(ctx, car, 0, 0);

  if (pickup > 0) {
    label(ctx, "REFILL", 0, -31, 8, gold);
  }

  ctx.restore();

  if (duo && !options.touch) {
    ctx.translate(32, h - 26);
    ctx.scale(0.72, 0.72);
    map(ctx, m, 0, 0);
  }

  ctx.restore();
};

const scoreRibbon = (ctx: Pen, m: Match, w: number, h: number, reduced: boolean) => {
  const team = m.lastGoal ?? 0;
  const age = GOAL_TIME - m.phaseTime;
  const clear = reduced ? 0 : Math.min(1, Math.max(0, (age - 0.2) / 0.16)) ** 2;
  const scale = Math.min(w / 340, h / 270, 1.18) * (1 - clear * 0.42);
  const pop = reduced ? 1 : 1 + Math.sin(age * 19) * Math.exp(-age * 8) * 0.18;
  const fly = reduced ? 0 : Math.max(0, 1 - age / 0.15) ** 3;
  ctx.save();
  ctx.translate(w / 2, h * 0.24 - 10 * fly - clear * (h * 0.24 - 46));
  ctx.scale(scale * pop, scale * pop);

  for (let i = -16; i <= 16; i += 1) {
    const y = i + 16;
    const side = 103 - Math.floor(y / 4);
    rect(ctx, ink, -side, i, 2 * side, 2);

    if (Math.abs(i) < 14) {
      rect(ctx, paint(team), -side + 3, i, side * 2 - 6, 1);
      rect(ctx, i < 0 ? "#ffffff20" : "#0b062950", -side + 3, i, side * 2 - 6, 1);

      if (Math.abs(i) > 11) {
        rect(ctx, bright(team), -side + 3, i, side * 2 - 6, 1);
      }
    }
  }

  for (const sign of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      for (let k = 0; k < 4; k += 1) {
        rect(
          ctx,
          (i + k) % 2 ? ink : white,
          sign * (105 + k * 5 + Math.floor((3 - i) / 2)) - 2,
          -11 + i * 5,
          5,
          5,
        );
      }
    }

    for (let k = 0; k < 3; k += 1) {
      const size = 25 - k * 7;
      const x = sign === 1 ? 126 : -126 - size;
      rect(ctx, ink, x - 1, k * 6 - 10, size + 2, 6);
      rect(ctx, k ? paint(team) : bright(team), x, k * 6 - 9, size, 4);
    }
  }

  const name = team === 0 ? "BLUE" : "RED";
  label(ctx, m.sport === "volleyball" ? `${name} POINT!` : `${name} SCORES!`, 0, 0, 22);
  ctx.restore();
};

export const matchHud = (
  ctx: Pen,
  m: Match,
  duo: boolean,
  w: number,
  h: number,
  start: number,
  reduced: boolean,
) => {
  const x = w / 2;
  ctx.save();
  ctx.translate(x, 5);

  if (w >= 450 && !duo) {
    ctx.scale(0.79, 0.79);
  }

  if (h < 220) {
    ctx.scale(0.66, 0.66);
  } else if (w < 420) {
    ctx.scale(0.85, 0.85);
  }

  rect(ctx, ink, -75, 1, 150, 21);
  rect(ctx, "#09132cb0", -74, 22, 148, 2);
  const rival = duo ? "P2" : "CPU";

  for (const c of m.cars) {
    const blue = c.team === 0;
    const l = blue ? -74 : 26;
    rect(ctx, paint(c.team), l, 2, 48, 19);
    rect(ctx, bright(c.team), l, 2, 48, 1);
    rect(ctx, "#120a3336", l, 13, 48, 8);
    label(ctx, blue ? "P1" : rival, blue ? -61 : 61, 11, 8);
    const score = m.score[c.team];
    label(ctx, String(score), blue ? -37 : 37, 11, score >= 10 ? 11 : 15);
  }

  rect(ctx, ink, -26, -1, 52, 26);
  rect(ctx, "#435278", -25, 0, 50, 24);
  rect(ctx, "#0c1a32", -24, 1, 48, 22);
  const s = Math.ceil(m.time);
  const clock = m.overtime ? "OT" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  label(ctx, clock, 0, 12, 14, s <= 10 ? "#ff9064" : white);
  ctx.restore();
  matchCall(ctx, m, w, h, start, reduced);
};

const matchCall = (ctx: Pen, m: Match, w: number, h: number, start: number, reduced: boolean) => {
  const x = w / 2;
  const y = Math.max(m.sport === "soccer" ? 46 : 59, Math.round(h * 0.155));

  if (m.phase === "kickoff") {
    if (m.sport !== "soccer") {
      const server = m.server === 0 ? "BLUE" : "RED";

      const call =
        m.sport === "basketball" ? "SHOOT THROUGH THE RIM" : `${server} SERVES · FIRST TO 7`;

      const width = Math.min(w - 10, 196);
      const tip = h < 220 ? 29 : 35;
      rect(ctx, "#07132ae8", x - width / 2, tip - 8, width, 16);
      label(ctx, call, x, tip, Math.min(10, width / 18));
    }

    const countdown = String(Math.max(1, Math.ceil(m.phaseTime * 1.5)));
    label(ctx, m.overtime ? "SUDDEN DEATH" : countdown, x, y, m.overtime ? 18 : 27, gold);
  } else if (start > 0) {
    label(ctx, "GO!", x, y, 22, gold);
  } else if (m.sport === "volleyball" && m.phase === "play" && m.lastTouch === null) {
    label(ctx, `AUTO SERVE IN ${Math.ceil(m.serveTime)}`, x, y, 11, gold);
  } else if (m.phase === "goal") {
    const age = GOAL_TIME - m.phaseTime;

    if (age < REPLAY_START || reduced) {
      scoreRibbon(ctx, m, w, h, reduced);
    } else {
      const progress = Math.min(1, (age - REPLAY_START) / (REPLAY_IMPACT - REPLAY_START));
      rect(ctx, "#060e26", 0, 0, w, 5);
      rect(ctx, "#060e26", 0, h - 5, w, 5);
      rect(ctx, paint(m.lastGoal ?? 0), 0, h - 4, Math.round(w * progress), 3);
      rect(ctx, "#061029ec", x - 37, 32, 74, 16);
      rect(ctx, "#ff4356", x - 30, 37, 5, 5);
      label(ctx, "REPLAY", x + 5, 39, 10);
    }
  }
};
