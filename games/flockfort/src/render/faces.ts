import * as THREE from "three";

import type { Team } from "../sim/world.ts";
import { FURS, PAINT as P } from "./palette.ts";

export const MOODS = ["calm", "blink", "glad", "scared", "sad", "push", "dizzy", "rage"] as const;

export type Mood = (typeof MOODS)[number];

const WIDE = 384;
const TALL = 288;
const COLS = 8;

type Pen = CanvasRenderingContext2D;

interface Eye {
  x: number;
  y: number;
  w: number;
  h: number;
  iris: string;
  glow: string;
  look: number;
  small: boolean;
}

const oval = (g: Pen, x: number, y: number, w: number, h: number, turn = 0) => {
  g.beginPath();
  g.ellipse(x, y, w, h, turn, 0, Math.PI * 2);
};

const stroke = (g: Pen, wide: number, draw: () => void) => {
  g.lineWidth = wide;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = P.ink;
  g.beginPath();
  draw();
  g.stroke();
};

const openEye = (g: Pen, e: Eye) => {
  g.save();
  oval(g, e.x, e.y, e.w, e.h);
  g.fillStyle = "#fffdf6";
  g.fill();
  g.clip();
  const r = e.small ? 0.68 : 0.86;
  oval(g, e.x + e.look, e.y + e.h * (e.small ? 0 : 0.06), e.w * r, e.h * r);
  g.fillStyle = P.ink;
  g.fill();
  g.clip();
  oval(g, e.x + e.look, e.y + e.h * 0.62, e.w * 0.72, e.h * 0.5);
  g.fillStyle = e.iris;
  g.fill();
  oval(g, e.x + e.look, e.y + e.h * 0.78, e.w * 0.46, e.h * 0.28);
  g.fillStyle = e.glow;
  g.fill();
  g.restore();
  g.fillStyle = "#ffffff";
  oval(g, e.x + e.look - e.w * 0.24, e.y - e.h * 0.34, e.w * 0.3, e.h * 0.25, -0.3);
  g.fill();
  oval(g, e.x + e.look + e.w * 0.3, e.y + e.h * 0.24, e.w * 0.14, e.h * 0.11);
  g.fill();
  oval(g, e.x, e.y, e.w, e.h);
  g.lineWidth = 6;
  g.strokeStyle = P.ink;
  g.stroke();
};

const redEye = (g: Pen, e: Eye) => {
  const lit = g.createRadialGradient(e.x + e.look, e.y + e.h * 0.3, 4, e.x, e.y, e.h);
  lit.addColorStop(0, "#ffd23f");
  lit.addColorStop(0.42, "#ff5a24");
  lit.addColorStop(1, "#d3122a");
  oval(g, e.x, e.y, e.w, e.h);
  g.fillStyle = lit;
  g.fill();
  oval(g, e.x + e.look, e.y + e.h * 0.24, e.w * 0.2, e.h * 0.42);
  g.fillStyle = P.ink;
  g.fill();
  oval(g, e.x + e.look - e.w * 0.4, e.y + e.h * 0.1, e.w * 0.15, e.h * 0.12);
  g.fillStyle = "#ffffff";
  g.fill();
  oval(g, e.x, e.y, e.w, e.h);
  g.lineWidth = 8;
  g.strokeStyle = P.ink;
  g.stroke();
};

const lash = (g: Pen, e: Eye, side: number) => {
  stroke(g, 13, () => {
    g.ellipse(e.x, e.y, e.w, e.h, 0, Math.PI * 1.12, Math.PI * 1.88);
  });
  stroke(g, 9, () => {
    g.moveTo(e.x + side * e.w * 0.86, e.y - e.h * 0.52);
    g.lineTo(e.x + side * e.w * 1.32, e.y - e.h * 0.74);
  });
};

const shutEye = (g: Pen, e: Eye, up: boolean) => {
  stroke(g, up ? 18 : 13, () => {
    if (up) {
      g.ellipse(e.x, e.y + e.h * 0.3, e.w * 1.02, e.h * 0.62, 0, Math.PI * 1.08, Math.PI * 1.92);
    } else {
      g.ellipse(e.x, e.y - e.h * 0.12, e.w * 1.02, e.h * 0.44, 0, Math.PI * 0.08, Math.PI * 0.92);
    }
  });
};

const squint = (g: Pen, e: Eye, side: number) => {
  stroke(g, 13, () => {
    g.moveTo(e.x + side * e.w * 0.9, e.y - e.h * 0.42);
    g.lineTo(e.x - side * e.w * 0.6, e.y + e.h * 0.08);
    g.lineTo(e.x + side * e.w * 0.9, e.y + e.h * 0.5);
  });
};

const spiral = (g: Pen, e: Eye, side: number) => {
  oval(g, e.x, e.y, e.w, e.h);
  g.fillStyle = "#fffdf6";
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = P.ink;
  g.stroke();
  stroke(g, 9, () => {
    for (let i = 0; i <= 44; i += 1) {
      const a = i * 0.36;
      const k = (i / 44) * 0.8;
      g.lineTo(e.x + side * Math.cos(a) * e.w * k, e.y + Math.sin(a) * e.h * k);
    }
  });
};

const blush = (g: Pen, x: number, y: number, color: string) => {
  g.fillStyle = color;
  oval(g, x, y, 31, 19);
  g.fill();
};

const sheepMouth = (g: Pen, mood: Mood) => {
  const x = WIDE / 2;
  const y = mood === "glad" ? 200 : 214;
  g.fillStyle = "#d9718a";
  g.beginPath();
  g.moveTo(x - 17, y - 17);
  g.quadraticCurveTo(x, y - 26, x + 17, y - 17);
  g.quadraticCurveTo(x + 9, y + 1, x, y + 3);
  g.quadraticCurveTo(x - 9, y + 1, x - 17, y - 17);
  g.fill();

  if (mood === "glad" || mood === "scared") {
    const tall = mood === "glad" ? 58 : 26;
    const wide = mood === "glad" ? 50 : 17;

    const lips = () => {
      if (mood === "glad") {
        g.moveTo(x - wide, y + 5);
        g.quadraticCurveTo(x, y + 17, x + wide, y + 5);
        g.quadraticCurveTo(x + wide * 0.85, y + 10 + tall, x, y + 12 + tall);
        g.quadraticCurveTo(x - wide * 0.85, y + 10 + tall, x - wide, y + 5);
      } else {
        g.ellipse(x, y + 26, wide, tall * 0.62, 0, 0, Math.PI * 2);
      }

      g.closePath();
    };

    g.fillStyle = "#7d2f4f";
    g.beginPath();
    lips();
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = "#ff9aa8";
    oval(g, x, y + 22 + tall * 0.7, wide * 0.8, tall * 0.42);
    g.fill();
    g.restore();
    stroke(g, 6, lips);

    return;
  }

  if (mood === "sad") {
    stroke(g, 8, () => {
      g.moveTo(x - 20, y + 25);
      g.quadraticCurveTo(x - 10, y + 12, x, y + 19);
      g.quadraticCurveTo(x + 10, y + 26, x + 20, y + 21);
    });

    return;
  }

  if (mood === "push") {
    stroke(g, 8, () => {
      g.moveTo(x - 24, y + 20);
      g.quadraticCurveTo(x - 14, y + 10, x - 5, y + 18);
      g.quadraticCurveTo(x + 5, y + 26, x + 13, y + 17);
      g.quadraticCurveTo(x + 18, y + 12, x + 24, y + 18);
    });

    return;
  }

  stroke(g, 7, () => {
    g.moveTo(x, y + 2);
    g.lineTo(x, y + 9);
    g.moveTo(x - 22, y + 9);
    g.quadraticCurveTo(x - 11, y + 23, x, y + 9);
    g.quadraticCurveTo(x + 11, y + 23, x + 22, y + 9);
  });
};

const domino = (g: Pen) => {
  g.fillStyle = "#4b3f7d";
  g.beginPath();
  g.moveTo(WIDE / 2, 78);
  g.bezierCurveTo(270, 40, 366, 34, 372, 96);
  g.bezierCurveTo(376, 176, 300, 224, 236, 196);
  g.quadraticCurveTo(208, 182, WIDE / 2, 164);
  g.quadraticCurveTo(176, 182, 148, 196);
  g.bezierCurveTo(84, 224, 8, 176, 12, 96);
  g.bezierCurveTo(18, 34, 114, 40, WIDE / 2, 78);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = "#6c5cae";
  g.stroke();
};

const sheepFace = (g: Pen, mood: Mood, masked: boolean) => {
  if (masked) {
    domino(g);
  }

  for (const side of [-1, 1]) {
    const x = WIDE / 2 + side * 82;

    const e: Eye = {
      glow: "#d58a72",
      h: mood === "scared" ? 72 : 64,
      iris: "#8d4a63",
      look: side * -5,
      small: mood === "scared",
      w: mood === "scared" ? 50 : 43,
      x,
      y: 128,
    };

    blush(g, x + side * 40, 208, mood === "sad" ? "#f7a5a0" : "#ffab9f");

    if (mood === "blink") {
      shutEye(g, e, false);
    } else if (mood === "dizzy") {
      spiral(g, e, side);
    } else if (mood === "push") {
      squint(g, e, side);
    } else if (mood === "glad") {
      shutEye(g, { ...e, h: e.h * 1.1, w: e.w * 1.12 }, true);
    } else {
      openEye(g, e);
      lash(g, e, side);
    }

    if (mood === "sad") {
      g.fillStyle = "#8fdcf4";
      oval(g, x + side * 22, 190, 13, 19);
      g.fill();
      g.fillStyle = "#ffffff";
      oval(g, x + side * 18, 185, 4, 7);
      g.fill();
    }

    if (mood === "scared" || mood === "sad") {
      stroke(g, 11, () => {
        g.moveTo(x - side * 24, 34);
        g.quadraticCurveTo(x + side * 6, 38, x + side * 30, 54);
      });
    } else {
      stroke(g, 10, () => {
        const up = mood === "glad" ? 12 : 0;
        g.moveTo(x - side * 14, 44 - up);
        g.quadraticCurveTo(x + side * 6, 32 - up, x + side * 24, 42 - up);
      });
    }
  }

  sheepMouth(g, mood);
};

const lid = (g: Pen, e: Eye, side: number, inner: number, outer: number, fur: string) => {
  g.save();
  oval(g, e.x, e.y, e.w + 4, e.h + 4);
  g.clip();
  g.fillStyle = fur;
  g.beginPath();
  g.moveTo(e.x - 80, e.y - 100);
  g.lineTo(e.x + 80, e.y - 100);
  g.lineTo(e.x + side * 70, e.y - outer);
  g.lineTo(e.x - side * 70, e.y - inner);
  g.closePath();
  g.fill();
  g.lineWidth = 11;
  g.strokeStyle = P.ink;
  g.beginPath();
  g.moveTo(e.x + side * 70, e.y - outer);
  g.lineTo(e.x - side * 70, e.y - inner);
  g.stroke();
  g.restore();
};

const wolfFace = (g: Pen, mood: Mood, fur: string) => {
  for (const side of [-1, 1]) {
    const x = WIDE / 2 + side * 86;

    const e: Eye = {
      glow: "#ffe27a",
      h: 80,
      iris: "#e88b2e",
      look: side * -9,
      small: mood === "scared",
      w: 58,
      x,
      y: 148,
    };

    const fierce = mood === "push" || mood === "rage";
    const sly = mood === "calm" && side > 0;

    if (mood === "blink") {
      shutEye(g, e, false);
    } else if (mood === "dizzy") {
      spiral(g, e, side);
    } else if (mood === "glad") {
      shutEye(g, e, true);
    } else if (mood === "rage") {
      redEye(g, e);
      lid(g, e, side, 16, 62, fur);
    } else {
      openEye(g, e);

      if (mood === "sad") {
        lid(g, e, side, 70, 26, fur);
      } else if (fierce) {
        lid(g, e, side, 34, 66, fur);
      } else if (mood === "calm") {
        lid(g, e, side, sly ? 62 : 48, sly ? 70 : 64, fur);
      }
    }

    const drop = fierce ? 30 : 0;
    const arch = sly || mood === "glad" ? 14 : 0;
    stroke(g, 19, () => {
      g.moveTo(x - side * 36, (mood === "sad" || mood === "dizzy" ? 32 : 52 + drop) - arch);
      g.quadraticCurveTo(
        x + side * 2,
        24 + drop * 0.6 - arch,
        x + side * 40,
        mood === "sad" || mood === "dizzy" ? 54 : 38,
      );
    });
    blush(g, x + side * 58, 236, "rgba(255, 140, 170, 0.55)");
  }
};

const SHEEP_FACES = ["bare", "masked"] as const;
const ROWS = Math.ceil(((SHEEP_FACES.length + FURS.length) * MOODS.length) / COLS);

const atlas = () => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDE * COLS;
  canvas.height = TALL * ROWS;
  const g = canvas.getContext("2d");

  if (g) {
    const sets = [...SHEEP_FACES, ...FURS];

    for (const [i, mood] of sets.flatMap(() => MOODS).entries()) {
      g.save();
      g.translate((i % COLS) * WIDE, Math.floor(i / COLS) * TALL);

      const set = Math.floor(i / MOODS.length);
      const fur = FURS[set - SHEEP_FACES.length]?.fur;

      if (fur === undefined) {
        sheepFace(g, mood, SHEEP_FACES[set] === "masked");
      } else {
        wolfFace(g, mood, fur);
      }

      g.restore();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  return texture;
};

export const faceMap = atlas();

const mask = (team: Team, mood: Mood, set: number) => {
  const wolf = team === "wolf";
  const across = wolf ? 0.92 : 0.98;
  const down = wolf ? 0.62 : 0.72;

  const g = new THREE.SphereGeometry(
    1,
    20,
    14,
    Math.PI / 2 - across,
    across * 2,
    Math.PI / 2 - down,
    down * 2,
  );

  const uv = g.getAttribute("uv");
  const cell = MOODS.indexOf(mood) + MOODS.length * (wolf ? SHEEP_FACES.length + set : set);
  const col = cell % COLS;
  const row = Math.floor(cell / COLS);

  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, (col + uv.getX(i)) / COLS, 1 - (row + 1 - uv.getY(i)) / ROWS);
  }

  return g;
};

const masks = new Map<string, THREE.BufferGeometry>();

/** `set`: which coat a wolf wears; for a sheep, 1 when it is masked. */
export const faceFor = (team: Team, mood: Mood, set = 0) => {
  const key = `${team}-${mood}-${set}`;
  const known = masks.get(key);

  if (known) {
    return known;
  }

  const made = mask(team, mood, set);
  masks.set(key, made);

  return made;
};
