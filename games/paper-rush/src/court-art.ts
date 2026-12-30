import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import type { Court } from "./map.ts";
import { BASE_Z, HALF_X, HALF_Z } from "./map.ts";

type Pen = CanvasRenderingContext2D;

const drawing = (width: number, height: number) => {
  const paper = document.createElement("canvas");
  paper.width = width;
  paper.height = height;
  const pen = paper.getContext("2d");

  if (!pen) {
    throw new Error("Canvas drawing is unavailable.");
  }

  return pen;
};

export const fibers = () => {
  const pen = drawing(512, 512);
  const image = pen.createImageData(512, 512);
  let seed = 473;

  const random = () => {
    seed = (1_664_525 * seed + 1_013_904_223) % 4_294_967_296;

    return seed / 4_294_967_296;
  };

  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = 255 * random();
    image.data[i + 3] = 255;
  }

  pen.putImageData(image, 0, 0);

  for (let i = 0; i < 5400; i += 1) {
    const x = random() * 512;
    const y = random() * 512;
    pen.strokeStyle = i % 2 === 0 ? "#000" : "#fff";
    pen.lineWidth = 1.3;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + random() * 14 - 7, y + random() * 9 - 4);
    pen.stroke();
  }

  const texture = new CanvasTexture(pen.canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;

  return texture;
};

const print = (pen: Pen, text: string, x: number, y: number, height: number, width: number) => {
  pen.font = `900 ${height}px Arial, sans-serif`;
  pen.textAlign = "center";
  pen.fillText(text, x, y, width);
};

const barcode = (pen: Pen, x: number, y: number) => {
  let pos = x;

  for (const w of [3, 8, 2, 5, 2, 5, 7, 3, 9, 4, 3, 6, 2, 9, 3, 4, 2, 8, 3, 2]) {
    pen.fillRect(pos, y, w, 30);
    pos += w + 4;
  }
};

export const stencils = ({ name, stamp, id }: Court) => {
  const [first, second = ""] = name.toUpperCase().split(" ");
  const pen = drawing(1024, 1024);
  pen.fillStyle = "white";
  pen.strokeStyle = "white";

  for (const [i, team] of ["A", "B"].entries()) {
    pen.save();
    pen.translate(i * 512, 0);
    print(pen, team, 256, 389, 425, 330);
    print(pen, "F L A G    B A S E", 256, 459, 36, 330);

    for (const y of [51, 411]) {
      pen.fillRect(62, y, 388, 5);
    }

    for (const x of [40, 464]) {
      pen.fillRect(x, 38, 8, 36);
      pen.fillRect(x, 402, 8, 64);
    }

    pen.restore();
  }

  pen.translate(0, 512);
  pen.save();
  pen.translate(66, 38);
  pen.scale(4.75, 4.75);
  pen.lineWidth = 2;

  if (id === "lotus") {
    pen.translate(40, 35);

    for (let i = 0; i < 8; i += 1) {
      pen.rotate(Math.PI / 4);
      pen.beginPath();
      pen.moveTo(0, 6);
      pen.lineTo(-8, 22);
      pen.lineTo(0, 36);
      pen.lineTo(8, 22);
      pen.fill();
    }

    ring(pen, 0, 0, 31, 1);
    ring(pen, 0, 0, 4, 2);
  } else if (id === "skyport") {
    ring(pen, 40, 35, 22, 2);
    print(pen, "09", 40, 44, 25, 30);

    for (const direction of [-1, 1]) {
      pen.save();
      pen.translate(40, 35);
      pen.scale(direction, 1);
      pen.beginPath();
      pen.moveTo(24, -7);
      pen.lineTo(40, -7);
      pen.lineTo(35, -2);
      pen.lineTo(24, -2);
      pen.moveTo(24, 1);
      pen.lineTo(33, 1);
      pen.lineTo(28, 6);
      pen.lineTo(24, 6);
      pen.fill();
      pen.restore();
    }
  } else {
    pen.stroke(
      new Path2D(
        "M4 25 78 4 53 61 37 44 19 50 26 33Z M78 4 19 50 26 33Z M78 4 31 38 53 61Z M2 42 16 36 M1 62 25 53 M20 65 35 57",
      ),
    );
  }

  pen.restore();
  print(pen, first ?? "", 256, 410, 88, 360);
  print(pen, second.replaceAll(/.(?=.)/gu, "$& "), 256, 463, 38, 360);
  pen.translate(512, 0);
  print(pen, name.toUpperCase(), 256, 195, 99, 477);
  pen.fillRect(19, 222, 474, 6);
  print(pen, stamp, 150, 292, 40, 260);
  barcode(pen, 315, 262);
  const texture = new CanvasTexture(pen.canvas);
  texture.anisotropy = 4;

  return texture;
};

const line = (pen: Pen, width: number, ...coords: number[]) => {
  pen.beginPath();
  pen.lineWidth = width;

  for (let i = 0; i < coords.length; i += 2) {
    pen.lineTo(coords[i] ?? 0, coords[i + 1] ?? 0);
  }

  pen.stroke();
};

const ring = (pen: Pen, x: number, z: number, radius: number, width: number) => {
  pen.beginPath();
  pen.lineWidth = width;
  pen.arc(x, z, radius, 0, Math.PI * 2);
  pen.stroke();
};

const paintBase = (pen: Pen, side: number) => {
  const color = side > 0 ? "#223ba7" : "#e84435";
  pen.save();

  if (side < 0) {
    pen.rotate(Math.PI);
  }

  pen.fillStyle = color;
  pen.strokeStyle = color;

  for (const x of [-1, 1]) {
    line(pen, 0.093, 2.2 * x, 0, 2.2 * x, 17, 5.5 * x, 20.3, 5.5 * x, HALF_Z);
    line(pen, 0.03, 2.4 * x, 0, 2.4 * x, 16.9, 5.7 * x, 20.2, 5.7 * x, HALF_Z);
    pen.setLineDash([0.45, 0.22]);
    line(pen, 0.1, 15.2 * x, 4, 15.2 * x, 19, 10.2 * x, 24, 6.5 * x, 24);
    pen.setLineDash([]);

    for (let j = 0; j < 9; j += 1) {
      line(pen, 0.077, 2.55 * x, j * 0.24 + 12, 2.79 * x, j * 0.24 + 12.2);
    }

    for (const k of [1, 6.5, 15.7]) {
      pen.fillRect(x * 1.75, k, 0.39 * x, 0.055);
      pen.fillRect(x * 1.95, k + 0.18, 0.19 * x, 0.055);
    }
  }

  for (const z of [3, 10, 17.9]) {
    for (let i = 0; i < 3; i += 1) {
      const y = z + i * 0.49;
      pen.globalAlpha = 0.64 - i * 0.21;
      line(pen, 0.145, -0.72, y, 0, y - 0.31, 0.72, y);
    }
  }

  pen.globalAlpha = 1;
  pen.translate(0, BASE_Z);
  const halo = pen.createRadialGradient(0, 0, 0.2, 0, 0, 2.76);
  halo.addColorStop(0, "rgba(27,24,76,0.44)");
  halo.addColorStop(0.29, "rgba(60,59,104,0.05)");
  halo.addColorStop(0.9, `${color}30`);
  halo.addColorStop(1, `${color}10`);
  pen.fillStyle = halo;
  pen.beginPath();
  pen.arc(0, 0, 2.76, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = color;

  for (const radius of [1.05, 2.4, 2.65, 2.83]) {
    ring(pen, 0, 0, radius, radius === 2.65 ? 0.17 : 0.046);
  }

  for (let i = 0; i < 4; i += 1) {
    line(pen, 0.12, -0.47, 1.95, 0, 1.6, 0.47, 1.95);
    line(pen, 0.05, -0.47, 2.14, 0, 1.79, 0.47, 2.14);
    pen.rotate(Math.PI / 2);
  }

  for (let i = 0; i < 48; i += 1) {
    const h = i % 6 === 0 ? 0.4 : 0.14;
    pen.fillRect(-0.04, 2.95, 0.08, h);
    pen.rotate(Math.PI / 24);
  }

  pen.restore();
};

const shadows = (pen: Pen, scale: number, { boxes, id }: Court) => {
  pen.beginPath();

  for (const { minX: x, minZ: z, maxX: r, maxZ: b, height: h } of boxes) {
    const dx = h * 0.76;
    const dz = -h * 0.56;

    if (id === "district" && r - x > 6) {
      const left = x > 0 ? 5.4 : -HALF_X;
      pen.rect(left + dx, z + dz - 0.5, HALF_X - 5.4, b - z + 1);
    } else if (id === "district" && r - x > 4 && h > 2) {
      pen.rect(x + dx - 0.65, z + dz - 0.65, r - x + 1.3, b - z + 1.3);
    }

    pen.moveTo(x, b);
    pen.lineTo(x, z);
    pen.lineTo(x + dx, z + dz);
    pen.lineTo(r + dx, z + dz);
    pen.lineTo(r + dx, b + dz);
    pen.lineTo(r, b);
    pen.closePath();
  }

  pen.rect(-HALF_X, -HALF_Z, 1.7, 2 * HALF_Z);
  pen.rect(-HALF_X, HALF_Z - 1.78, HALF_X * 2, 1.78);
  pen.rect(-4, HALF_Z - 3.92, 16, 3.92);
  pen.fillStyle = "rgba(44,62,133,0.175)";
  pen.fill();
  pen.shadowColor = "rgba(32,31,66,0.47)";
  pen.fillStyle = "#dbd9d7";

  for (const blur of [0.68, 0.17]) {
    pen.shadowBlur = scale * blur;

    for (const { minX: x, minZ: z, maxX: r, maxZ: b } of boxes) {
      pen.fillRect(x, z, r - x, b - z);
    }

    pen.strokeStyle = "#eae8e3";
    pen.lineWidth = 0.1;
    pen.strokeRect(-HALF_X - 0.05, -HALF_Z - 0.05, 2 * HALF_X + 0.1, 2 * HALF_Z + 0.1);
  }

  pen.shadowBlur = 0;
};

export const court = (layout: Court) => {
  const scale = 40;
  const pen = drawing(HALF_X * 2 * scale, HALF_Z * 2 * scale);
  pen.scale(scale, scale);
  pen.translate(HALF_X, HALF_Z);
  const ivory = pen.createLinearGradient(-HALF_X, HALF_Z, HALF_X, -HALF_Z);
  ivory.addColorStop(0, layout.id === "skyport" ? "#eff7f7" : "#fffae9");
  ivory.addColorStop(1, layout.id === "lotus" ? "#ffdfcf" : "#f2ecdf");
  pen.fillStyle = ivory;
  pen.fillRect(-HALF_X, -HALF_Z, 2 * HALF_X, 2 * HALF_Z);

  for (let i = -HALF_Z; i <= HALF_Z; i += 1) {
    pen.fillStyle = i % 2 === 0 ? "rgba(78,88,116,0.17)" : "rgba(78,88,116,0.07)";
    pen.fillRect(i, -HALF_Z, 0.029, HALF_Z * 2);
    pen.fillRect(-HALF_X, i, HALF_X * 2, 0.029);

    if (i % 2 === 0) {
      for (let j = -18; j <= 18; j += 2) {
        pen.fillStyle = "rgba(46,55,88,0.35)";
        pen.fillRect(j - 0.105, i, 0.24, 0.029);
        pen.fillRect(j, i - 0.105, 0.029, 0.24);
      }
    }
  }

  if (layout.id === "lotus") {
    pen.strokeStyle = "#c242574a";

    for (let petal = 0; petal < 12; petal += 1) {
      pen.rotate(Math.PI / 6);
      line(pen, 0.13, 0, 0, -2.1, 4, 0, 7.4, 2.1, 4, 0, 0);
    }

    ring(pen, 0, 0, 6.6, 0.06);
    ring(pen, 0, 0, 6.4, 0.12);
  } else if (layout.id === "skyport") {
    pen.strokeStyle = "#b87d09";
    pen.setLineDash([1.25, 0.8]);

    for (const x of [-10.4, 10.4]) {
      line(pen, 0.24, x, -HALF_Z, x, HALF_Z);
    }

    pen.setLineDash([]);

    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) {
        line(pen, 0.22, s * (0.54 + i * 0.4), 4, s * (0.54 + i * 0.4), 6.2);
      }

      pen.rotate(Math.PI);
    }
  }

  paintBase(pen, 1);
  paintBase(pen, -1);
  pen.fillStyle = "#494964";
  pen.fillRect(-HALF_X, -0.03, HALF_X * 2, 0.06);

  for (const { x, z } of layout.packs) {
    pen.save();
    pen.translate(x, z);
    pen.fillStyle = "#eefbf0";
    pen.strokeStyle = "#245960";
    ring(pen, 0, 0, 0.61, 0.035);
    pen.fill();
    pen.fillStyle = "#4fb992";
    pen.fillRect(-0.27, -0.085, 0.54, 0.17);
    pen.fillRect(-0.085, -0.27, 0.17, 0.54);
    pen.restore();
  }

  shadows(pen, scale, layout);
  const texture = new CanvasTexture(pen.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;

  return texture;
};
