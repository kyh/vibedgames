import { paint, ink } from "./fighter-ink.ts";
import type { Pen } from "./fighter-ink.ts";
import { move } from "./sim.ts";
import type { CombatEvent, Fighter, Match, Projectile } from "./types.ts";

interface Palette {
  edge: string;
  light: string;
}

const aura = {
  bao: { edge: "#f57911", light: "#ffe34f" },
  kage: { edge: "#8129ef", light: "#f68fff" },
  kiro: { edge: "#ff3519", light: "#ffb728" },
  yuna: { edge: "#049fc5", light: "#42fff3" },
};

const white = "#fffef4";
const turn = Math.PI * 2;

const glow = (c: Pen, x: number, y: number, radius: number, tint: string) => {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, `${tint}96`);
  g.addColorStop(1, `${tint}00`);
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
};

const ring = (c: Pen, tint: string, rx: number, ry: number, width: number) => {
  c.strokeStyle = tint;
  c.lineWidth = width;
  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, turn);
  c.stroke();
};

const slash = (c: Pen, pal: Palette, phase: number) => {
  c.rotate(0.38 - phase * 0.8);
  glow(c, 86, 0, 36, pal.light);
  paint(c, pal.edge, "M9 49 Q95 40 82 -20 L91 -13 L81 -45 Q109 -21 89 12 L103 -3 Q84 42 9 49", 1);
  paint(c, pal.light, "M0 42 Q83 40 87 5 L88 15 L91 -14 L92 -8 L87 -34 Q117 32 0 42");
  paint(c, white, "M8 44 Q64 40 84 18 L83 22 Q100 6 91 -23 Q103 -6 92 11 L104 -3 Q85 39 8 44");
  paint(c, white, "M30 31 L67 17 L52 27 Z M78 40 L92 30 L87 36 Z M108 -23 L111 -11 L104 -14 Z");
};

const shockwave = (c: Pen, phase: number) => {
  c.scale(0.82 + phase * 0.24, 1 - 0.4 * phase);
  glow(c, 109, -12, 89, aura.bao.light);
  paint(
    c,
    "#b23a1e",
    "M32 -1 L51 -42 L71 -13 L113 -74 L104 -39 L146 -69 L135 -31 L179 -48 L155 -18 L181 -23 L169 0 Z",
    1.8,
  );
  paint(
    c,
    "#ffaf17",
    "M42 -2 L56 -30 L71 -9 L103 -53 L92 -16 L138 -52 L115 -11 L159 -36 L139 -8 L180 -15 L153 3 Z",
  );
  paint(
    c,
    "#fff66c",
    "M35 0 L56 -18 L63 -7 L97 -33 L88 -12 L119 -24 L102 -9 L143 -19 L132 -8 L174 -9 L151 1 Z",
  );
  paint(c, white, "M4 0 L67 -5 L87 -16 L83 -7 L121 -13 L107 -5 L198 -8 L154 1 Z");
  c.translate(phase * 38, -28 * phase);
  paint(
    c,
    "#774148",
    "M58 -46 L67 -53 L70 -42 L61 -38 Z M120 -74 L128 -82 L137 -78 L127 -66 Z M166 -43 L170 -49 L177 -44 L169 -37 Z",
    1.7,
  );
  paint(
    c,
    "#ffd652",
    "M58 -46 L67 -53 L65 -48 L62 -43 Z M121 -74 L128 -82 L137 -78 L129 -78 Z M166 -43 L170 -49 L177 -44 L170 -45 Z",
  );
};

const signature = (c: Pen, f: Fighter, phase: number) => {
  switch (f.hero) {
    case "bao": {
      c.save();
      shockwave(c, phase);
      c.restore();
      c.scale(-1, 1);
      shockwave(c, phase);
      break;
    }

    case "kiro": {
      c.translate(0, -43);
      glow(c, 65, 1, 45, "#ffbb14");
      paint(
        c,
        "#fe431e",
        "M8 21 Q55 23 63 0 L42 -25 Q68 -12 78 1 L73 -23 Q130 19 3 29 L35 25 L-16 29 Z",
      );
      paint(c, "#ffca1e", "M18 24 Q86 27 70 -13 L81 3 L80 -10 Q94 9 58 19 L76 17 L39 27 Z");
      paint(c, white, "M-35 26 Q66 25 79 7 L70 17 Q95 7 78 -19 Q109 9 62 20 L80 19 Q55 26 -35 26");
      break;
    }

    case "yuna": {
      const beat = phase * 2.99;
      c.translate(0, -49);
      c.scale(1.12, beat > 1 && beat < 2 ? -0.72 : 0.8);
      slash(c, aura.yuna, beat % 1);
      break;
    }

    default: {
      break;
    }
  }
};

const striking = (c: Pen, f: Fighter, phase: number, reach: number) => {
  const pal = aura[f.hero];

  switch (f.action) {
    case "attack": {
      c.translate(0, -48);
      c.scale(reach / 106, 0.89);
      slash(c, pal, phase);
      break;
    }

    case "up":
    case "recovery": {
      c.translate(0, -44);
      c.rotate(-1.21);
      c.scale((reach - 32) / 102, 1.23);
      slash(c, pal, phase);
      break;
    }

    case "down": {
      c.translate(0, f.grounded ? -24 : 8 + phase * 20);
      c.scale(1.16, f.grounded ? -0.55 : -0.97);
      slash(c, pal, f.grounded ? 0.75 * phase : phase);
      break;
    }

    case "special": {
      signature(c, f, phase);
      break;
    }

    default: {
      break;
    }
  }
};

const actionLight = (c: Pen, f: Fighter) => {
  const { active, startup, reach } = move(f.hero, f.action);
  const frame = f.frame - startup;

  if (!active || frame >= active + 4) {
    return;
  }

  c.save();
  c.translate(f.x, f.y);
  c.scale(f.facing, 1);

  if (frame >= 0) {
    const phase = Math.min(1, frame / active);
    c.globalAlpha *= Math.min(1, (active + 4 - frame) / 6);
    striking(c, f, phase, reach);
  } else if (f.action === "special") {
    const progress = f.frame / startup;
    const pal = aura[f.hero];
    c.translate(f.hero === "bao" ? 42 : 28, f.hero === "bao" ? -76 : -43);
    glow(c, 0, 0, progress * 39 + 1, pal.light);
    c.scale(progress, progress);
    c.rotate(progress * 2);
    paint(c, white, "M0 -26 L4 -3 L19 0 L3 3 L0 24 L-2 3 L-19 0 L-2 -3 Z");
  }

  c.restore();
};

const bolt = (c: Pen, shot: Projectile, tick: number) => {
  c.save();
  c.translate(shot.x, shot.y);
  c.scale(Math.sign(shot.vx), 1 + Math.sin(tick) * 0.08);
  glow(c, -7, 0, 54, aura.kage.light);
  paint(
    c,
    "#9e42f5",
    "M-112 1 L-40 -6 L-74 -18 L-24 -14 L-52 -25 Q-4 -24 21 0 Q-11 27 -63 25 L-18 14 L-60 16 L-42 9 Z",
    1.8,
  );
  paint(
    c,
    "#ffb0ff",
    "M-69 -10 L-11 -9 L-29 -19 Q-2 -14 20 0 Q-2 13 -41 19 L-11 9 L-83 6 L-21 2 Z",
  );
  paint(
    c,
    ink,
    "M-35 -13 L-9 -7 L-16 -13 Q0 -13 21 0 L-10 12 L-6 7 L-39 8 L-19 2 L-67 0 L-18 -3 Z",
  );
  paint(
    c,
    white,
    "M-101 -1 L-14 -2 L-3 -6 L15 0 L-8 6 L-5 3 Z M-85 14 L-75 10 L-56 12 Z M-57 -21 L-34 -17 L-38 -21 Z",
  );
  c.restore();
};

const slipstream = (c: Pen, f: Fighter) => {
  const speed = Math.hypot(f.vx, f.vy);
  const dodging = f.action === "dodge";
  const rush = f.action === "special" && f.hero === "kiro";
  const flying = f.action === "hurt" && speed > 11;
  const rise = f.action === "recovery" && f.vy < -8;

  if (!(dodging || flying || rise || (rush && speed > 10))) {
    return;
  }

  const pal = aura[f.hero];
  c.save();
  c.translate(f.x, f.y - 46);

  if (dodging) {
    c.globalAlpha *= Math.max(0, 1 - f.frame / 16);
    c.save();
    c.rotate(f.frame * 0.33);
    c.scale(0.67, 0.96);

    for (let i = 0; i < 2; i += 1) {
      c.rotate(Math.PI);
      paint(c, pal.light, "M-41 -36 C-13 -70 43 -68 54 -5 L59 -14 C47 -78 -18 -72 -41 -36");
      paint(c, white, "M-51 -29 Q-2 -88 46 -34 Q-2 -100 -51 -29");
    }

    c.restore();
  }

  if (speed > 3) {
    c.rotate(Math.atan2(f.vy, f.vx));
    c.scale(Math.min(1.4, speed / 15) * (0.94 + 0.06 * Math.sin(f.frame * 1.1)), 1);
    c.globalAlpha *= flying ? 0.64 : 0.86;
    paint(
      c,
      pal.edge,
      "M30 -21 L-143 -44 L-89 -20 L-169 -21 L-114 -4 L-189 -6 L-67 16 L-83 19 L-104 31 L-59 29 L-125 42 L28 23 Z",
    );
    paint(
      c,
      pal.light,
      "M37 -15 L-106 -33 L-58 -16 L-132 -15 L-54 -3 L-147 2 L-39 12 L-96 25 L-45 24 L-65 32 L15 22 Z",
    );
    paint(
      c,
      white,
      "M5 -18 L-77 -25 L-15 -9 L-87 -12 L-50 -2 L-174 -3 L-30 9 L-69 19 L-52 18 L-71 24 L26 15 Z M16 33 L-170 45 L-39 30 Z M-73 -48 L22 -33 L-26 -32 Z",
    );
  }

  c.restore();
};

const sparks = (c: Pen, age: number, pal: Palette, count: number) => {
  const progress = Math.min(1, age / 18);
  c.save();
  c.globalAlpha *= 1 - progress * progress;

  for (let i = 0; i < count; i += 1) {
    c.rotate(2.4);
    c.save();
    c.translate(12 + (53 + ((i * 47) % 84)) * (2 - progress) * progress, 0);
    c.scale((0.5 + (i % 4) * 0.18) * (1.2 - progress), 1 - progress);
    paint(c, i % 2 ? pal.light : white, "M-26 0 L0 -3 L10 0 L0 3 Z", 0.85);
    c.restore();
  }

  c.restore();
};

const impact = (c: Pen, age: number, power: number, pal: Palette) => {
  const size = 0.61 + power * 0.66;
  c.scale(size, size);
  sparks(c, age, pal, 16);

  if (age >= 11) {
    return;
  }

  const phase = age / 11;
  c.globalAlpha *= 1 - phase * phase;
  glow(c, 0, 0, 98 - 48 * phase, pal.light);
  ring(c, white, 28 + phase * 70, 28 + phase * 70, 4 * (1 - phase));

  if (age > 6) {
    return;
  }

  const flare = 1.25 - 0.1 * age;
  c.scale(flare, flare);
  c.rotate(-0.1 - age * 0.04);
  paint(
    c,
    pal.edge,
    "M-19 -9 L-58 -53 L-14 -26 L-11 -42 L-4 -19 L32 -72 L18 -18 L32 -24 L23 -12 L80 -9 L26 5 L47 35 L14 19 L6 54 L-7 18 L-46 37 L-20 8 L-68 -6 Z",
    2,
  );
  paint(
    c,
    "#ffdf2f",
    "M-17 -5 L-43 -39 L-11 -15 L-9 -23 L-2 -11 L26 -55 L12 -12 L60 -8 L16 2 L31 25 L10 12 L4 44 L-5 11 L-31 25 L-14 6 L-61 -5 Z",
  );
  paint(
    c,
    white,
    "M-8 -3 L-26 -24 L-3 -7 L14 -30 L7 -7 L50 -7 L8 2 L16 15 L5 10 L2 28 L-6 7 L-25 19 L-11 3 L-42 -5 Z",
  );
};

const edgeBlast = (c: Pen, e: CombatEvent, age: number) => {
  const pal = e.player === 0 ? aura.kiro : aura.yuna;
  const side = e.x < 0 || e.x > 1280;

  if (side) {
    c.translate(e.x < 0 ? 0 : 1280, Math.min(655, Math.max(65, e.y - 45)));
    c.rotate(e.x < 0 ? 0 : Math.PI);
  } else {
    c.translate(e.x, e.y < 0 ? 0 : 720);
    c.rotate(e.y < 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  const phase = Math.min(1, age / 31);
  c.globalAlpha *= 1 - phase * phase;
  const scale = 0.82 + 0.3 * Math.sin(phase * Math.PI);
  c.scale(scale, scale);
  glow(c, 20, 0, 211, pal.light);
  ring(c, white, 63 + 260 * phase, 137 + 260 * phase, 6 * (1 - phase));
  c.save();
  c.scale(2.3, 1.7);
  sparks(c, age * 0.64, pal, 25);
  c.restore();
  const fade = Math.max(0, 1 - phase * 1.23);
  c.scale(fade, fade);
  paint(
    c,
    pal.edge,
    "M-80 -145 L145 -173 L79 -88 L292 -155 L112 -56 L234 -45 L404 -28 L141 6 L251 96 L94 43 L184 145 L49 88 L61 218 L-71 107 Z",
    3,
  );
  paint(
    c,
    pal.light,
    "M-80 -105 L102 -135 L25 -55 L241 -132 L76 -36 L187 -53 L137 -32 L347 -30 L128 2 L198 69 L54 23 L133 106 L28 57 L47 173 L-71 107 Z",
  );
  paint(
    c,
    white,
    "M-60 -79 L77 -104 L8 -35 L187 -100 L49 -27 L302 -26 L68 -4 L159 48 L27 17 L85 75 L13 45 L23 109 L-51 87 Z",
  );
};

const dust = (c: Pen, age: number, up: boolean) => {
  const phase = age / 17;
  const distance = phase * (2 - phase);
  c.globalAlpha *= 1 - phase;

  if (up) {
    ring(c, white, 17 + distance * 42, 5 + distance * 10, 4 * (1 - phase));
  }

  for (const dir of [-1, 1]) {
    c.save();
    c.scale(dir, 1);
    c.translate(14 + distance * 51, -phase * 11);
    c.scale(1.3 - phase, 0.83 + phase * 0.3);
    paint(c, "#fefcf4de", "M-30 1 Q-5 -4 2 -17 Q7 -28 16 -18 Q26 -22 24 -11 Q33 0 12 0 Z");
    paint(c, "#bdccd9ad", "M-21 1 Q-3 -4 0 -10 Q5 0 15 -7 L12 -4 Q20 -3 24 -9 Q30 -4 16 0 Z");
    paint(c, white, "M29 -20 L35 -25 L34 -18 Z M-8 -7 L-1 -17 L-8 -14 Z");
    c.restore();
  }
};

const rebirth = (c: Pen, age: number, pal: Palette) => {
  c.globalAlpha *= 1 - age / 28;
  glow(c, 0, -61, 115, pal.light);
  ring(c, pal.light, 27 + age * 2, 9 + age / 2, 3);

  for (let i = 0; i < 12; i += 1) {
    c.save();
    c.translate(Math.cos(i * 2.4) * 46, -age * (2 + (i % 5)));
    paint(c, i % 2 ? pal.light : white, "M0 0 L-3 -69 L0 -123 L3 -66 Z");
    c.restore();
  }
};

interface Burst {
  age: number;
  event: CombatEvent;
  lifetime: number;
  pal: Palette;
}

const duration = {
  dodge: 0,
  hit: 18,
  jump: 17,
  ko: 31,
  land: 17,
  recovery: 17,
  respawn: 28,
  special: 0,
  swing: 0,
};

export class Effects {
  private bursts: Burst[] = [];

  update(m: Match, events: CombatEvent[]) {
    for (const burst of this.bursts) {
      burst.age += 1;
    }

    this.bursts = this.bursts.filter((b) => b.age < b.lifetime);

    for (const event of events) {
      const lifetime = duration[event.type];

      if (lifetime) {
        this.bursts.push({ age: 0, event, lifetime, pal: aura[m.fighters[event.player].hero] });
      }
    }
  }

  behind(c: Pen, m: Match) {
    c.save();
    c.lineJoin = "round";

    for (const { age, event, pal } of this.bursts) {
      if (event.type === "ko" || event.type === "hit") {
        continue;
      }

      c.save();
      c.translate(event.x, event.y);

      if (event.type === "respawn") {
        rebirth(c, age, pal);
      } else {
        dust(c, age, event.type !== "land");
      }

      c.restore();
    }

    for (const f of m.fighters) {
      slipstream(c, f);
    }

    for (const shot of m.shots) {
      bolt(c, shot, m.tick);
    }

    c.restore();
  }

  front(c: Pen, m: Match) {
    c.save();
    c.lineJoin = "round";

    for (const f of m.fighters) {
      actionLight(c, f);
    }

    for (const { age, event, pal } of this.bursts) {
      c.save();

      if (event.type === "hit") {
        c.translate(event.x - event.dir * 15, event.y);
        c.scale(event.dir, 1);
        impact(c, age, event.power ?? 0.45, pal);
      } else if (event.type === "ko") {
        edgeBlast(c, event, age);
      }

      c.restore();
    }

    c.restore();
  }
}
