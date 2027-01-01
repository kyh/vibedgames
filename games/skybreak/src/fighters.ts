import { paintHead } from "./fighter-heads.ts";
import { cream, gold, ink, oval, paint } from "./fighter-ink.ts";
import type { Pen } from "./fighter-ink.ts";
import { poseFor } from "./fighter-pose.ts";
import type { Joint } from "./fighter-pose.ts";
import type { Fighter, Hero } from "./types.ts";

const colors = {
  bao: {
    gi: "#ffa321",
    glove: "#29283e",
    hem: "#46212e",
    light: "#ffe68d",
    scarf: "#753229",
    shade: "#c45216",
    trim: "#ef3e2a",
  },
  kage: {
    gi: "#9860ff",
    glove: "#382c66",
    hem: "#422070",
    light: "#e5bdff",
    scarf: "#6b35c9",
    shade: "#4d309b",
    trim: "#dfadff",
  },
  kiro: {
    gi: "#334774",
    glove: "#353857",
    hem: "#a61329",
    light: "#7385c0",
    scarf: "#fc2730",
    shade: "#1d2548",
    trim: gold,
  },
  yuna: {
    gi: "#20e6cc",
    glove: "#174272",
    hem: "#111b47",
    light: "#a4ffe8",
    scarf: "#253264",
    shade: "#0086a1",
    trim: "#61ffe4",
  },
};

const streamers = (c: Pen, f: Fighter, neck: Joint, tick: number) => {
  if (f.hero === "bao") {
    return;
  }

  const palette = colors[f.hero];
  const wave = Math.sin(tick * 0.19);
  const lift = Math.min(1.2, Math.max(-1, f.vy / 17));
  c.save();
  c.translate(neck[0] - 8, neck[1]);
  c.rotate(0.08 + 0.08 * wave + lift * 0.58);
  c.scale(0.83 + Math.min(0.5, Math.abs(f.vx) * 0.04), 1);
  paint(
    c,
    palette.scarf,
    "M2 7 Q-13 9 -31 -3 C-46 -13 -54 -5 -73 -8 Q-57 -13 -51 -16 Q-36 -22 -25 -13 Q-14 -4 5 -6 Z",
    2,
  );
  paint(
    c,
    palette.hem,
    "M-5 4 Q-27 -9 -32 -10 L-24 -7 Q-43 -20 -59 -10 Q-42 -13 -34 -6 Q-17 6 -5 4",
  );
  paint(
    c,
    f.hero === "kiro" ? "#ff9961" : palette.light,
    "M-47 -16 Q-35 -19 -25 -11 L-32 -13 L-30 -10 Z",
  );
  c.rotate(-0.34 + 0.12 * Math.cos(tick * 0.15));
  paint(
    c,
    palette.scarf,
    "M0 6 Q-18 12 -32 2 C-38 -3 -48 -5 -59 2 L-56 -5 L-63 -6 Q-41 -16 -29 -7 L-4 -4 Z",
    1.8,
  );
  paint(c, palette.hem, "M-5 3 Q-20 10 -38 -4 L-25 0 L-29 -4 Z");
  c.restore();
};

const tail = (c: Pen, f: Fighter, hips: Joint, tick: number) => {
  c.save();
  c.translate(hips[0] - 7, hips[1]);
  c.rotate(Math.sin(tick * 0.11) * 0.14 - Math.min(0.68, Math.abs(f.vx) * 0.042) + f.vy * 0.017);

  switch (f.hero) {
    case "kiro": {
      paint(
        c,
        "#ff8020",
        "M5 -7 Q-9 2 -20 -16 Q-29 -32 -50 -27 L-47 -24 L-58 -25 L-53 -20 L-61 -19 Q-47 -17 -41 -6 Q-29 17 -4 9 L4 4 Z",
        2.8,
      );
      paint(c, "#d74016", "M-47 -16 Q-30 -14 -25 -6 L-27 -13 Q-13 6 2 -3 Q-11 17 -34 2 Z");
      paint(
        c,
        cream,
        "M-39 -27 L-50 -27 L-46 -24 L-58 -25 L-53 -20 L-61 -19 Q-47 -17 -41 -6 L-34 3 L-35 -10 L-27 -7 L-34 -19 L-26 -17 Z",
      );
      paint(c, "#f4c79c", "M-50 -18 L-38 -15 L-42 -17 L-33 -12 L-36 -10 L-34 1 Z");
      break;
    }

    case "kage": {
      paint(c, "#4b457e", "M0 -14 L-53 -4 L-42 0 L-52 11 L-33 8 L-34 14 L2 6 Z", 2.7);
      paint(c, "#8a76e1", "M-45 -4 L-14 -10 L-26 -5 L-13 -6 L-47 8 L-35 -2 Z");
      break;
    }

    case "yuna": {
      oval(c, "#fefbff", -12, -1, 11, 11, 2.3);
      paint(c, "#c1d6ed", "M-22 1 L-16 4 L-19 0 L-4 4 Q-14 16 -22 1");
      break;
    }

    default: {
      break;
    }
  }

  c.restore();
};

const robe = (c: Pen, hero: Hero, hips: Joint, lean: number) => {
  const pal = colors[hero];
  c.save();
  c.translate(...hips);
  c.rotate(lean);

  if (hero === "bao") {
    c.scale(1.3, 1.05);
  }

  paint(
    c,
    pal.gi,
    "M-18 -20 Q-17 -31 -4 -30 Q20 -30 18 -15 L16 -2 L21 8 L4 11 L0 6 L-4 10 L-22 7 L-16 -3 Z",
    2.7,
  );
  paint(
    c,
    pal.shade,
    "M-18 -21 L-11 -22 L-8 -12 L-2 -9 L-4 -15 L8 -2 L3 0 L6 10 L-1 4 L-7 9 L-19 6 L-16 -5 Z",
  );
  paint(c, pal.light, "M15 -16 L17 -18 L14 -5 L6 -5 Z M18 6 L11 7 L15 3 Z");
  paint(c, ink, "M-7 -24 L13 -25 L4 -11 Z");
  paint(c, cream, "M-4 -23 L4 -14 L12 -22 L15 -21 L4 -8 L-9 -22 Z");
  paint(c, ink, "M-16 -6 L18 -7 L18 0 L-17 2 Z", 1.2);
  paint(c, pal.scarf, "M-17 -5 L17 -6 L16 -2 L-10 0 Z");
  paint(c, gold, "M0 -3 L5 -8 L11 -4 L6 2 Z", 1.4);
  paint(c, ink, "M4 -3 L6 -5 L8 -3 L6 -1 Z");
  c.restore();
};

const collar = (c: Pen, hero: Hero, neck: Joint) => {
  const pal = colors[hero];
  c.save();
  c.translate(...neck);

  if (hero === "bao") {
    for (let i = -3; i <= 3; i += 1) {
      const x = i * 6.8 + 3;
      const y = 13 - i * i * 1.15;
      oval(c, "#803f32", x, y, 4, 4, 1.4);
      oval(c, gold, x - 0.6, y - 1, 1.4, 1.3);
    }
  } else {
    paint(
      c,
      pal.scarf,
      "M-20 -9 Q-6 -2 18 -6 Q24 1 17 6 Q12 8 10 12 Q-5 12 -20 5 Q-24 -4 -20 -9",
      2.3,
    );
    paint(c, pal.hem, "M-19 -4 Q-13 3 12 4 Q1 7 -8 5 L10 11 L-11 7 Z");
    paint(c, hero === "kiro" ? "#ff9263" : pal.light, "M-7 0 Q11 2 20 -3 L18 1 L9 3 L12 1 Z");
  }

  c.restore();
};

const limb = (c: Pen, start: Joint, middle: Joint, end: Joint, color: string, width: number) => {
  c.beginPath();
  c.moveTo(...start);
  c.lineTo(...middle);
  c.lineTo(...end);
  c.strokeStyle = ink;
  c.lineWidth = width + 4.8;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
};

const leg = (c: Pen, hero: Hero, hips: Joint, foot: Joint, near: boolean) => {
  const pal = colors[hero];
  const start: Joint = [hips[0] + (near ? -9 : 10), hips[1]];
  const bend = Math.max(0, 1 - Math.abs(start[0] - foot[0]) / 37);

  const knee: Joint = [
    (start[0] + foot[0]) / 2 + (near ? -7 : 10) * bend,
    (start[1] + foot[1]) / 2 - 4 * bend,
  ];

  limb(c, start, knee, foot, near ? "#343757" : "#282941", hero === "bao" ? 20 : 15);

  if (foot[0] - hips[0] > 40) {
    c.save();
    c.translate(...knee);
    c.rotate(Math.atan2(foot[1] - knee[1], foot[0] - knee[0]));
    paint(c, pal.shade, "M-7 -9 L5 -10 L12 -6 L8 9 L-4 8 Z", 1.8);
    paint(c, pal.light, "M-7 -9 L4 -9 L-1 -5 L-6 -5 Z");
    paint(c, pal.trim, "M12 -8 L16 -8 L13 8 L9 8 Z", 1);
    c.restore();
  }

  c.save();
  c.translate(...foot);

  if (foot[0] - hips[0] > 40) {
    c.rotate(-1.23);
    c.scale(1.2, 1.18);
  } else if (foot[1] < -10 && foot[0] < 0) {
    c.rotate(0.8);
  }

  if (hero === "bao") {
    c.scale(1.18, 1);
  }

  paint(c, "#252744", "M-9 5 L-7 -7 L6 -7 L8 -3 Q17 -3 16 5 L11 7 L-6 7 Z", 2.4);
  paint(c, pal.trim, "M-8 -8 L8 -9 L7 -4 L-8 -3 Z", 1.2);
  paint(c, pal.light, "M-8 -8 L-2 -9 L-5 -5 L-8 -5 Z M-8 3 L15 3 L13 5 L-6 6 Z");
  paint(c, "#565579", "M-2 2 L4 -3 L8 -2 L5 2 Z M9 1 L11 -2 L14 1 Z");
  c.restore();
};

const fist = (c: Pen, hero: Hero, hand: Joint, angle: number) => {
  const pal = colors[hero];
  c.save();
  c.translate(...hand);
  c.rotate(angle);

  if (hero === "bao") {
    c.scale(1.23, 1.23);
  }

  paint(c, pal.glove, "M-11 -9 L0 -11 L8 -10 L12 -6 L12 4 L8 10 L-8 10 L-12 3 Z", 2.5);
  paint(c, ink, "M-8 2 L-4 6 L6 6 L11 2 L9 9 L-10 10 Z M1 -10 L0 -3 L-2 -9 Z M6 -9 L5 -3 L4 -9 Z");
  paint(
    c,
    pal.light,
    "M-4 -9 L-2 -9 L-4 -4 L-7 -3 Z M2 -9 L4 -9 L3 -5 L1 -5 Z M7 -8 L10 -6 L9 -3 L6 -4 Z",
  );
  paint(c, pal.trim, "M-15 -10 L-9 -12 L-6 9 L-12 11 Z", 1.55);
  paint(c, cream, "M-14 -10 L-10 -11 L-9 -6 L-13 -4 Z");

  if (hero === "bao") {
    paint(c, "#e83326", "M-9 -10 L4 8 L-8 8 Z M-3 -11 L9 5 L7 7 L-6 -10 Z");
    paint(c, "#ff7353", "M-9 -6 L0 6 L-8 0 Z M-15 -6 L-9 1 L-9 -4 Z");
  } else {
    paint(c, pal.trim, "M-5 1 L1 -4 L6 1 L1 5 Z");
    paint(c, cream, "M1 -3 L4 0 L1 0 L-2 2 Z");
  }

  c.restore();
};

const fur = { bao: "#34354c", kage: "#4a4778", kiro: "#ff8328", yuna: "#f9fbff" };

const arm = (c: Pen, hero: Hero, neck: Joint, hand: Joint, near: boolean) => {
  const shoulder: Joint = [neck[0] + (near ? -12 : 11), neck[1] + 7];
  const bend = Math.max(0, 1 - Math.hypot(shoulder[0] - hand[0], shoulder[1] - hand[1]) / 54);

  const elbow: Joint = [
    (shoulder[0] + hand[0]) / 2 - 19 * bend,
    (shoulder[1] + hand[1]) / 2 + 22 * bend,
  ];

  const pal = colors[hero];
  limb(c, shoulder, elbow, hand, fur[hero], hero === "bao" ? 19 : 15);
  c.save();
  c.translate(...elbow);
  c.rotate(Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]));
  paint(c, hero === "kage" ? pal.light : cream, "M-6 -6 L7 -6 L1 -3 L4 -2 L-3 -1 Z");

  if (Math.hypot(shoulder[0] - hand[0], shoulder[1] - hand[1]) > 42) {
    paint(c, pal.gi, "M0 -9 L9 -10 L9 9 L-1 8 Z", 1.8);
    paint(c, pal.trim, "M3 -8 L8 -9 L7 -2 Z");
  }

  c.restore();
  fist(c, hero, hand, Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]));
};

export const drawHead = (c: Pen, hero: Hero, tick: number) => {
  c.save();
  c.scale(1.14, 1.14);
  paintHead(c, hero, 0.037 * Math.sin(tick * 0.13));
  c.restore();
};

export const drawFighter = (c: Pen, f: Fighter, tick: number) => {
  const pose = poseFor(f, tick);

  const neck: Joint = [
    pose.hips[0] + 25 * Math.sin(pose.lean),
    pose.hips[1] - 25 * Math.cos(pose.lean),
  ];

  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  c.translate(f.x, f.y);
  c.scale(f.facing, 1);

  if (pose.roll) {
    const tuck = Math.sin(pose.roll * 0.5);
    c.translate(0, -37 - 31 * tuck * tuck - 12 * Math.sin(pose.roll));
    c.scale(1 - 0.16 * tuck, 1 - 0.16 * tuck);
    c.rotate(pose.roll);
    c.translate(0, 37);
  }

  tail(c, f, pose.hips, tick);
  streamers(c, f, neck, tick);
  leg(c, f.hero, pose.hips, pose.front, false);
  leg(c, f.hero, pose.hips, pose.back, true);
  arm(c, f.hero, neck, pose.right, false);
  robe(c, f.hero, pose.hips, pose.lean);
  collar(c, f.hero, neck);

  c.save();
  c.translate(neck[0] + 3 + pose.lean * 11, neck[1] - 23);
  c.rotate(pose.tilt);
  const swing = 0.05 * Math.sin(tick * 0.14) - Math.min(0.45, Math.abs(f.vx) * 0.021);
  const blink = (tick + f.facing * 17 + 196) % 196 < 4;
  paintHead(c, f.hero, swing, f.action === "hurt" || (f.action === "idle" && blink));
  c.restore();
  arm(c, f.hero, neck, pose.left, true);
  c.restore();
};
