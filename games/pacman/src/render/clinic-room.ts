import * as THREE from "three";

import { COLORS, FLOOR_Y, GRID_COLS, GRID_ROWS, isOpen, ROOM } from "../shared/constants.ts";

const ROOM_RADIUS = 34;
const ROOM_HEIGHT = 17;
const ROOM_TILES = 2;
const AO_PX = 16;
const AO_MARGIN = 2;
const AO_REACH = 0.55;

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

const canvas2d = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  return { canvas, ctx: canvas.getContext("2d") };
};

const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const slab = (
  ctx: CanvasRenderingContext2D,
  [x, y, w, h]: readonly [number, number, number, number],
  r: number | number[],
  fill: string,
) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
};

const medallion = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
  disc(ctx, x, y + 4, 46, "#dfa18f");
  disc(ctx, x, y, 46, "#f0c98f");
  disc(ctx, x, y, 37, "#fff0e2");
  slab(ctx, [x - 8, y - 24, 16, 48], 5, "#ec8397");
  slab(ctx, [x - 24, y - 8, 48, 16], 5, "#ec8397");
};

const sunnyWindow = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
  slab(ctx, [x - 54, y - 62, 108, 128], [54, 54, 8, 8], "#fff3e6");
  slab(ctx, [x - 45, y - 53, 90, 110], [45, 45, 4, 4], "#cfe3f4");
  slab(ctx, [x - 45, y + 20, 90, 37], [0, 0, 4, 4], "#cfe8cf");
  slab(ctx, [x - 3, y - 56, 6, 114], 0, "#fff3e6");
  slab(ctx, [x - 46, y, 92, 6], 0, "#fff3e6");
  slab(ctx, [x - 62, y + 62, 124, 10], 5, css(ROOM.sill));
};

const clinicDoor = (ctx: CanvasRenderingContext2D, x: number, base: number) => {
  slab(ctx, [x - 54, base - 176, 108, 176], [54, 54, 0, 0], "#fbdccb");
  slab(ctx, [x - 42, base - 162, 84, 162], [42, 42, 0, 0], "#e88296");
  disc(ctx, x - 8, base - 100, 11, "#f9b6c0");
  disc(ctx, x + 8, base - 100, 11, "#f9b6c0");
  ctx.beginPath();
  ctx.moveTo(x - 18, base - 95);
  ctx.lineTo(x + 18, base - 95);
  ctx.lineTo(x, base - 74);
  ctx.fill();
  disc(ctx, x + 30, base - 66, 5, "#f0c98f");
};

const toyShelf = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
  slab(ctx, [x - 80, y, 160, 9], 4, css(ROOM.shelf));
  const jars = ["#f6a9b6", "#bfe0c4", "#f8cf96", "#c3cdf2", "#f6a9b6"];

  for (const [i, fill] of jars.entries()) {
    const h = 26 + ((i * 7) % 15);
    slab(ctx, [x - 72 + i * 30, y - h, 22, h], 7, fill);
    slab(ctx, [x - 70 + i * 30, y - h - 6, 18, 8], 3, "#fff0e2");
  }
};

const roomTexture = () => {
  const width = 2048;
  const height = 320;
  const { canvas, ctx } = canvas2d(width, height);

  if (ctx) {
    const wall = ctx.createLinearGradient(0, 0, 0, height);
    wall.addColorStop(0, css(COLORS.bg));
    wall.addColorStop(0.45, css(ROOM.wallHigh));
    wall.addColorStop(1, css(ROOM.wallLow));
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(255, 236, 222, 0.4)";

    for (let x = 0; x < width; x += 64) {
      ctx.fillRect(x, 0, 32, height);
    }

    const rail = height - 62;
    slab(ctx, [0, rail, width, 62], 0, css(ROOM.rail));

    for (let x = 0; x < width; x += 64) {
      slab(ctx, [x + 7, rail + 14, 50, 36], 9, css(ROOM.panel));
    }

    slab(ctx, [0, rail - 5, width, 10], 0, "#ffe3d2");

    for (let i = 0; i < 2; i += 1) {
      const x = i * 1024;
      medallion(ctx, x + 130, 172);
      sunnyWindow(ctx, x + 340, 168);
      toyShelf(ctx, x + 540, 212);
      clinicDoor(ctx, x + 730, height - 4);
      toyShelf(ctx, x + 920, 190);
    }

    const haze = ctx.createLinearGradient(0, height - 90, 0, height);
    haze.addColorStop(0, `${css(COLORS.fog)}00`);
    haze.addColorStop(1, css(COLORS.fog));
    const veil = ctx.createLinearGradient(0, 0, 0, height * 0.4);
    veil.addColorStop(0, css(COLORS.bg));
    veil.addColorStop(1, `${css(COLORS.fog)}59`);
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = haze;
    ctx.fillRect(0, height - 90, width, 90);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = -ROOM_TILES;

  return tex;
};

/** The clinic around the maze: one painted drum, already hazed, so it sits behind everything. */
export const buildClinicRoom = () => {
  const room = new THREE.Mesh(
    new THREE.CylinderGeometry(ROOM_RADIUS, ROOM_RADIUS, ROOM_HEIGHT, 64, 1, true),
    new THREE.MeshBasicMaterial({
      fog: false,
      map: roomTexture(),
      side: THREE.BackSide,
      toneMapped: false,
    }),
  );

  room.position.set((GRID_COLS - 1) / 2, FLOOR_Y + ROOM_HEIGHT / 2, (GRID_ROWS - 1) / 2);

  return room;
};

const wallDistance = (x: number, z: number) => {
  const col = Math.round(x);
  const row = Math.round(z);
  let best = Infinity;

  for (let r = row - 1; r <= row + 1; r += 1) {
    for (let c = col - 1; c <= col + 1; c += 1) {
      if (c < 0 || r < 0 || c >= GRID_COLS || r >= GRID_ROWS || isOpen(c, r)) {
        continue;
      }

      const dx = Math.max(0, Math.abs(x - c) - 0.5);
      const dz = Math.max(0, Math.abs(z - r) - 0.5);
      best = Math.min(best, Math.hypot(dx, dz));
    }
  }

  return best;
};

/** Occlusion the walls lay on the floor, worked out once from the map: it needs no shadow pass. */
export const buildFloorOcclusion = () => {
  const cols = GRID_COLS + AO_MARGIN * 2;
  const rows = GRID_ROWS + AO_MARGIN * 2;
  const width = cols * AO_PX;
  const height = rows * AO_PX;
  const data = new Uint8Array(width * height * 4);

  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      const x = (px + 0.5) / AO_PX - AO_MARGIN - 0.5;
      const z = (py + 0.5) / AO_PX - AO_MARGIN - 0.5;
      const near = Math.max(0, 1 - wallDistance(x, z) / AO_REACH);
      data.set([255, 255, 255, Math.round(near * near * 255)], (py * width + px) * 4);
    }
  }

  const tex = new THREE.DataTexture(data, width, height);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(cols, rows).rotateX(-Math.PI / 2);
  const uv = geo.getAttribute("uv");

  for (let i = 0; i < uv.count; i += 1) {
    uv.setY(i, 1 - uv.getY(i));
  }

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color: COLORS.contact,
      depthWrite: false,
      map: tex,
      opacity: 0.55,
      transparent: true,
    }),
  );

  mesh.position.set((GRID_COLS - 1) / 2, FLOOR_Y + 0.008, (GRID_ROWS - 1) / 2);
  mesh.renderOrder = 1;

  return mesh;
};

const glow = (color: number, power: number) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(power),
    side: THREE.DoubleSide,
  });

/** What glossy things reflect: the clinic's warm walls, its floor and two tall bright windows. */
export const buildClinicEnvironment = (renderer: THREE.WebGLRenderer) => {
  const room = new THREE.Scene();
  const side = glow(ROOM.wallHigh, 0.6);
  const ceiling = glow(ROOM.ceiling, 1.1);
  const ground = glow(COLORS.floor, 0.5);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), [
    side,
    side,
    ceiling,
    ground,
    side,
    side,
  ]);

  room.add(walls);

  for (const [x, z] of [
    [4.8, -2.4],
    [-2.4, -4.8],
  ] as const) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3), glow(0xff_f6_ea, 7));
    pane.position.set(x, 1.3, z);
    pane.lookAt(0, 0, 0);
    room.add(pane);
  }

  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), glow(0xff_f6_ea, 5));
  lamp.position.set(1, 2.9, -1);
  lamp.rotation.x = Math.PI / 2;
  room.add(lamp);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(room, 0.12);
  pmrem.dispose();

  return texture;
};
