import * as THREE from "three";

import { hash2 } from "../shared/random.ts";
import {
  BOMB,
  BRICK,
  BRICK_DARK,
  BRIDGE,
  BRIDGE_STRIPE,
  DANGER,
  INK,
  MORTAR,
  PAD,
  PAD_LINE,
  SCORCH,
  VENT_BLADE,
  VENT_FACE,
  VENT_HUB,
  WORD_FILLS,
} from "./palette.ts";


const canvas = (w: number, h = w) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  if (!ctx) {
    throw new Error("2d canvas unavailable");
  }

  return { c, ctx };
};

const texture = (c: HTMLCanvasElement, colour = true) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;

  return t;
};

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

/**
 * A floor tile's detail in greys over white, multiplied by the tile's tint:
 * a soft bevel, a grout line, and now and then a drain, a hatch or a stud.
 */
export const tileTexture = (variant: number) => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "rgba(60,50,70,0.32)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, S - 4, S - 4);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillRect(4, 4, S - 8, 3);
  ctx.fillRect(4, 4, 3, S - 8);
  ctx.fillStyle = "rgba(70,60,80,0.10)";
  ctx.fillRect(4, S - 8, S - 8, 4);
  ctx.fillRect(S - 8, 4, 4, S - 8);
  ctx.strokeStyle = "rgba(60,50,70,0.16)";
  ctx.lineWidth = 2.5;

  if (variant === 1) {
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, 5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (variant === 2) {
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(S * 0.3 + i * 10, S * 0.66);
      ctx.lineTo(S * 0.42 + i * 10, S * 0.42);
      ctx.stroke();
    }
  } else if (variant === 3) {
    ctx.fillStyle = "rgba(60,50,70,0.13)";

    for (const [x, y] of [
      [0.22, 0.22],
      [0.78, 0.22],
      [0.22, 0.78],
      [0.78, 0.78],
    ] as const) {
      ctx.beginPath();
      ctx.arc(S * x, S * y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return texture(c);
};

/** The top of a vent block: a dark rounded face, a white four-blade fan, a red hub. */
export const fanTexture = () => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.clearRect(0, 0, S, S);
  roundRect(ctx, 14, 14, S - 28, S - 28, 22);
  ctx.fillStyle = VENT_FACE;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.save();
  ctx.translate(S / 2, S / 2);

  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.quadraticCurveTo(30, -18, 40, -2);
    ctx.quadraticCurveTo(26, 6, 0, 6);
    ctx.closePath();
    ctx.fillStyle = VENT_BLADE;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fillStyle = VENT_HUB;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();

  return texture(c);
};

/** Brick courses for the chimneys, wrapped round a cylinder-ish box. */
export const brickTexture = () => {
  const W = 128;
  const H = 128;
  const { c, ctx } = canvas(W, H);
  ctx.fillStyle = MORTAR;
  ctx.fillRect(0, 0, W, H);
  const rows = 6;
  const bh = H / rows;

  for (let r = 0; r < rows; r += 1) {
    const off = r % 2 === 0 ? 0 : W / 4;

    for (let k = -1; k < 3; k += 1) {
      const x = off + k * (W / 2);
      ctx.fillStyle = hash2(r, k) > 0.5 ? BRICK : BRICK_DARK;
      roundRect(ctx, x + 3, r * bh + 3, W / 2 - 6, bh - 6, 3);
      ctx.fill();
    }
  }

  return texture(c);
};

/** Halftone dots on red, edged by a dashed line: a cell a blast is about to reach. */
export const dangerTexture = () => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = "rgba(255,236,232,0.9)";
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "rgba(222,95,88,0.38)";
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = DANGER;
  const step = 25.6;

  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      const ox = row % 2 === 0 ? 0 : step / 2;
      ctx.beginPath();
      ctx.arc(col * step + ox, row * step + step / 2, 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.lineWidth = 8;
  ctx.strokeStyle = DANGER;
  ctx.strokeRect(4, 4, S - 8, S - 8);

  return texture(c);
};

/** A hot blast cell: a bright tile with a lighter centre. */
export const fireTexture = () => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.clearRect(0, 0, S, S);
  roundRect(ctx, 3, 3, S - 6, S - 6, 10);
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, "#fff3a0");
  g.addColorStop(1, "#ffc42e");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(35,26,43,0.75)";
  ctx.stroke();

  return texture(c);
};

/** An eight-point scorch splat, dark and soft-edged, for the floor after a blast. */
export const scorchTexture = () => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.clearRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2);
  ctx.beginPath();
  const points = 11;

  for (let i = 0; i <= points * 2; i += 1) {
    const a = (i / (points * 2)) * Math.PI * 2 + (hash2(i, 8) - 0.5) * 0.18;
    const r = i % 2 === 0 ? S * (0.3 + hash2(i, 3) * 0.19) : S * (0.13 + hash2(i, 5) * 0.06);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }

  ctx.closePath();
  ctx.fillStyle = SCORCH;
  ctx.fill();

  return texture(c);
};

/** A comic starburst: spikes in a colour, a white heart, an ink rim. */
export const burstTexture = (colour: string, points = 14) => {
  const S = 256;
  const { c, ctx } = canvas(S);
  ctx.clearRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2);

  const star = (outer: number, inner: number) => {
    ctx.beginPath();

    for (let i = 0; i <= points * 2; i += 1) {
      const a = (i / (points * 2)) * Math.PI * 2;
      const jitter = 0.82 + hash2(i, points) * 0.3;
      const r = i % 2 === 0 ? outer * jitter : inner;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }

    ctx.closePath();
  };

  star(S * 0.46, S * 0.24);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.stroke();
  star(S * 0.34, S * 0.17);
  ctx.fillStyle = "#ffd345";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.stroke();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, S * 0.18);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, S * 0.2, 0, Math.PI * 2);
  ctx.fill();

  return texture(c);
};

/** The fuse spark: a small four-point star. */
export const sparkTexture = () => {
  const S = 64;
  const { c, ctx } = canvas(S);
  ctx.translate(S / 2, S / 2);
  ctx.beginPath();

  for (let i = 0; i <= 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? (i % 4 === 0 ? 30 : 18) : 7;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }

  ctx.closePath();
  ctx.fillStyle = "#ffe066";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  return texture(c);
};

/** A comic sound word, filled top to bottom, inked, with a white keyline. */
export const wordTexture = (word: string, fill: number) => {
  const W = 512;
  const H = 192;
  const { c, ctx } = canvas(W, H);
  ctx.clearRect(0, 0, W, H);
  const size = Math.min(150, (W - 40) / (word.length * 0.52));
  ctx.font = `${size}px Bangers, Impact, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const x = W / 2;
  const y = H / 2 + 6;
  const [top, bottom] = WORD_FILLS[fill % WORD_FILLS.length] ?? WORD_FILLS[0];
  ctx.lineWidth = 34;
  ctx.strokeStyle = "#ffffff";
  ctx.strokeText(word, x, y);
  ctx.lineWidth = 16;
  ctx.strokeStyle = INK;
  ctx.strokeText(word, x, y);
  const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillText(word, x, y);
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.fillRect(0, y - size * 0.42, W, size * 0.14);
  ctx.restore();

  return texture(c);
};

/** Pick-up icons on a white disc: the bomb, the flame burst, the bolt. */
export const pickupTexture = (kind: "bomb" | "fire" | "speed") => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.clearRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2);
  ctx.lineJoin = "round";
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;

  if (kind === "bomb") {
    ctx.beginPath();
    ctx.arc(-3, 6, 26, 0, Math.PI * 2);
    ctx.fillStyle = BOMB;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(-12, -4, 7, 5, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, -14);
    ctx.quadraticCurveTo(22, -30, 32, -28);
    ctx.stroke();
    ctx.fillStyle = "#ffb92e";
    ctx.beginPath();
    ctx.arc(33, -29, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "fire") {
    ctx.beginPath();

    for (let i = 0; i <= 20; i += 1) {
      const a = (i / 20) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 40 : 18;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }

    ctx.closePath();
    ctx.fillStyle = "#ffb02e";
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3a0";
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(8, -40);
    ctx.lineTo(-22, 6);
    ctx.lineTo(-2, 6);
    ctx.lineTo(-10, 40);
    ctx.lineTo(24, -8);
    ctx.lineTo(4, -8);
    ctx.closePath();
    ctx.fillStyle = "#3aa0e8";
    ctx.fill();
    ctx.stroke();
  }

  return texture(c);
};

/** The helipad: a navy square, a dashed yellow border, a white circle, a big yellow H. */
export const padTexture = () => {
  const S = 512;
  const { c, ctx } = canvas(S);
  ctx.fillStyle = PAD;
  ctx.fillRect(0, 0, S, S);
  ctx.setLineDash([30, 22]);
  ctx.lineWidth = 12;
  ctx.strokeStyle = PAD_LINE;
  ctx.strokeRect(24, 24, S - 48, S - 48);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2);
  ctx.lineWidth = 22;
  ctx.strokeStyle = "#f4f1ea";
  ctx.stroke();
  ctx.fillStyle = PAD_LINE;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  const bar = S * 0.1;
  const h = S * 0.4;

  for (const rect of [
    [S / 2 - S * 0.15, S / 2 - h / 2, bar, h],
    [S / 2 + S * 0.05, S / 2 - h / 2, bar, h],
    [S / 2 - S * 0.15, S / 2 - bar / 2, S * 0.3, bar],
  ] as const) {
    ctx.fillRect(...rect);
  }

  ctx.fillStyle = "#24233f";

  for (const [x, y] of [
    [0.16, 0.16],
    [0.84, 0.16],
    [0.16, 0.84],
    [0.84, 0.84],
  ] as const) {
    ctx.beginPath();
    ctx.arc(S * x, S * y, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  return texture(c);
};

/** A ladder bridge across water: grey rungs and a hazard edge. */
export const bridgeTexture = () => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.fillStyle = BRIDGE;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "#e9ecf0";

  for (let i = 0; i < 6; i += 1) {
    ctx.fillRect(16, 8 + i * 20, S - 32, 11);
  }

  ctx.fillStyle = BRIDGE_STRIPE;

  for (let i = 0; i < 8; i += 1) {
    ctx.save();
    ctx.translate(0, i * 16);
    ctx.fillStyle = i % 2 === 0 ? "#ffd23c" : BRIDGE_STRIPE;
    ctx.fillRect(0, 0, 12, 16);
    ctx.fillRect(S - 12, 0, 12, 16);
    ctx.restore();
  }

  return texture(c);
};

/** The label on a grave box. */
export const graveLabel = () => {
  const W = 256;
  const H = 96;
  const { c, ctx } = canvas(W, H);
  ctx.fillStyle = "#fbf6ea";
  roundRect(ctx, 6, 10, W - 12, H - 20, 10);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = "58px Bangers, Impact, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("K.O.!", W / 2, H / 2 + 3);

  return texture(c);
};

/** A ring decal under the player. */
export const ringTexture = (colour: string) => {
  const S = 128;
  const { c, ctx } = canvas(S);
  ctx.clearRect(0, 0, S, S);
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 58, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.globalAlpha = 0.82;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#9c1f2a";
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 59, 0, Math.PI * 2);
  ctx.stroke();

  return texture(c);
};

/** A soft round shadow for things that float. */
export const blobTexture = () => {
  const S = 64;
  const { c, ctx } = canvas(S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(40,30,50,0.45)");
  g.addColorStop(0.7, "rgba(40,30,50,0.25)");
  g.addColorStop(1, "rgba(40,30,50,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  return texture(c);
};
