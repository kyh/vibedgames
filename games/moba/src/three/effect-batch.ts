import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
} from "three";
import type { Scene } from "three";

const TAU = Math.PI * 2;
const SIZE = 256;

const cells = {
  glow: 0,
  glint: 1,
  spark: 2,
  ripple: 3,
  seal: 4,
  pool: 5,
  shell: 6,
  arrow: 7,
  bomb: 8,
  smoke: 9,
  shard: 10,
  cross: 11,
};

type Stamp = keyof typeof cells;

export const createMasks = () => {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * 3;
  canvas.height = SIZE * 4;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Missing effects canvas");
  }

  const c = ctx;

  const stamp = (name: Stamp, draw: () => void) => {
    c.save();
    const index = cells[name];
    c.translate(SIZE * ((index % 3) + 0.5), SIZE * (Math.floor(index / 3) + 0.5));
    c.fillStyle = "white";
    c.strokeStyle = "white";
    draw();
    c.restore();
  };

  const radial = (...stops: [number, number][]) => {
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 124);

    for (const [r, a] of stops) {
      gradient.addColorStop(r, `rgba(255,255,255,${a})`);
    }

    c.fillStyle = gradient;
    c.fillRect(-124, -124, 248, 248);
  };

  const ring = (r: number, width: number) => {
    c.lineWidth = width;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
  };

  const diamond = (x: number, y: number, w: number, h: number) => {
    c.beginPath();
    c.moveTo(x - w, y);
    c.lineTo(x, y + h);
    c.lineTo(x + w, y);
    c.lineTo(x, y - h);
    c.closePath();
    c.fill();
  };

  stamp("glow", () => {
    radial([0, 1], [0.15, 0.85], [0.36, 0.4], [0.65, 0.1], [1, 0]);
  });
  stamp("spark", () => {
    diamond(0, 0, 121, 95);
  });
  stamp("glint", () => {
    c.beginPath();
    c.moveTo(0, -124);

    for (let i = 0; i < 4; i += 1) {
      c.quadraticCurveTo(7, -8, 124, 0);
      c.rotate(Math.PI / 2);
    }

    c.fill();
  });
  stamp("ripple", () => {
    radial([0, 0], [0.68, 0], [0.88, 0.25], [0.96, 1], [1, 0]);
  });
  stamp("seal", () => {
    ring(119, 2.5);
    ring(115, 1);
    ring(97, 1.5);

    for (let i = 0; i < 48; i += 1) {
      if (i % 6 === 0) {
        diamond(0, -105, 6, 15);
        diamond(0, -83, 3, 7);
      } else {
        c.fillRect(-1, -109, 2, i % 3 === 0 ? 9 : 4);
      }

      c.rotate(TAU / 48);
    }
  });
  stamp("pool", () => {
    radial([0, 0.24], [0.65, 0.47], [0.92, 0.82], [0.965, 1], [1, 0]);
  });
  stamp("shell", () => {
    radial([0, 0.02], [0.66, 0.04], [0.89, 0.24], [0.93, 0.55], [0.96, 1], [0.98, 0.45], [1, 0]);
  });
  stamp("arrow", () => {
    c.fillRect(-113, -7, 202, 14);
    diamond(78, 0, 44, 38);

    for (let j = 0; j < 3; j += 1) {
      diamond(-108 + j * 18, 0, 15, 34);
    }
  });
  stamp("bomb", () => {
    c.fillStyle = "#21172a";
    c.beginPath();
    c.arc(0, 8, 102, 0, TAU);
    c.fill();
    c.fillStyle = "#936459";
    c.fillRect(-34, -112, 68, 30);
    c.fillStyle = "#ffd970";
    c.fillRect(-81, -6, 162, 24);
    diamond(0, 6, 25, 42);
    c.fillStyle = "#fff";
    diamond(-46, -42, 12, 18);
  });

  stamp("smoke", () => {
    for (let i = 0; i < 6; i += 1) {
      c.beginPath();
      c.arc(52, 0, 58 + 7 * Math.sin(i * 4), 0, TAU);
      c.fill();
      c.rotate(TAU / 6);
    }
  });
  stamp("shard", () => {
    c.beginPath();
    c.moveTo(-104, -26);
    c.lineTo(-38, -102);
    c.lineTo(101, -59);
    c.lineTo(66, 95);
    c.lineTo(-64, 62);
    c.closePath();
    c.fill();
    c.fillStyle = "#705760";
    c.beginPath();
    c.moveTo(-104, -26);
    c.lineTo(50, -3);
    c.lineTo(66, 95);
    c.lineTo(-64, 62);
    c.fill();
  });
  stamp("cross", () => {
    c.fillRect(-36, -111, 72, 222);
    c.fillRect(-111, -36, 222, 72);
  });

  return new CanvasTexture(canvas);
};

export const createBatch = (
  scene: Scene,
  map: CanvasTexture,
  additive: boolean,
  capacity: number,
  depthTest = true,
) => {
  const geometry = new BufferGeometry();

  const attr = (name: string, n: number) => {
    const a = new Float32BufferAttribute(capacity * 4 * n, n).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, a);

    return a;
  };

  const positions = attr("position", 3);
  const colors = attr("color", 4);
  const uvs = attr("uv", 2);
  const indices = [];

  for (let k = 0; k < capacity * 4; k += 4) {
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }

  geometry.setIndex(indices);

  const material = new MeshBasicMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthTest,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    blending: additive ? AdditiveBlending : NormalBlending,
  });

  material.forceSinglePass = true;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = additive ? 12 : 10;
  scene.add(mesh);
  const ink = new Color();
  let cos = 1 / Math.hypot(0.82, 1);
  let sin = cos * 0.82;
  let turnX = 1;
  let turnZ = 0;
  let count = 0;

  const draw = (
    stamp: Stamp,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: number,
    alpha = 1,
    angle = 0,
    flat = false,
  ) => {
    if (alpha <= 0 || count >= capacity) {
      return;
    }

    const cell = cells[stamp];
    ink.setHex(color);

    const ca = Math.cos(angle) * 0.5;
    const sa = Math.sin(angle) * 0.5;

    for (let i = 0; i < 4; i += 1) {
      const k = count * 4 + i;

      const u = i === 1 || i === 2 ? 1 : 0;
      const v = i >= 2 ? 1 : 0;

      const a = (u * 2 - 1) * w;
      const b = (v * 2 - 1) * h;

      const dx = ca * a - sa * b;
      const dy = sa * a + ca * b;

      if (flat) {
        positions.setXYZ(k, x + dx, y, z + dy);
      } else {
        positions.setXYZ(
          k,
          x + turnX * dx + turnZ * sin * dy,
          y - cos * dy,
          z - turnZ * dx + turnX * sin * dy,
        );
      }

      colors.setXYZW(k, ink.r, ink.g, ink.b, alpha);
      uvs.setXY(k, ((cell % 3) + u) / 3, 1 - (Math.floor(cell / 3) + v) / 4);
    }

    count += 1;
  };

  const sector = (
    x: number,
    y: number,
    z: number,
    start: number,
    end: number,
    inner: number,
    outer: number,
    color: number,
    alpha: number,
  ) => {
    ink.setHex(color);
    const n = Math.ceil(Math.abs(end - start) * 9);

    for (let j = 0; j < n && count < capacity; j += 1) {
      for (let i = 0; i < 4; i += 1) {
        const a = start + ((end - start) * (j + (i >= 2 ? 1 : 0))) / n;
        const radius = i === 1 || i === 2 ? outer : inner;
        const k = count * 4 + i;
        positions.setXYZ(k, x + radius * Math.cos(a), y, z + radius * Math.sin(a));
        colors.setXYZW(k, ink.r, ink.g, ink.b, alpha);
        uvs.setXY(k, 5 / 6, 7 / 8);
      }

      count += 1;
    }
  };

  const flush = () => {
    geometry.setDrawRange(0, count * 6);

    if (count > 0) {
      for (const a of [positions, colors, uvs]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * 4 * a.itemSize);
        a.needsUpdate = true;
      }
    }

    count = 0;
  };

  return {
    draw,
    face(pitch: number, yaw: number) {
      cos = Math.cos(pitch);
      sin = Math.sin(pitch);
      turnX = Math.cos(yaw);
      turnZ = Math.sin(yaw);
    },
    sector,
    flush,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
};
