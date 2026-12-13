import {
  GRID_X,
  GRID_Z,
  WORLD_H,
  WORLD_HALF_X,
  WORLD_HALF_Z,
  WORLD_W,
} from "../shared/constants.ts";
import type { CityPlan } from "../world/grid.ts";
import type { SurfaceDeck } from "../world/city.ts";
import { districtAt } from "../world/sf-map.ts";

export interface MinimapMarker {
  readonly x: number;
  readonly z: number;
  readonly color: string;
  readonly ring?: boolean;
  readonly glyph?: "player" | "square";
  readonly edgeClamp?: boolean;
}

const WATER = "#3a9fe0";
const LAND = "#2c2144";
const PARK = "#5fbf4f";
const ROAD = "#fff4e2";
const DECK = "#c0483c";
export const ROUTE = "#6bff8e";

const blipRadius = (clamped: boolean, glyph: "player" | "square" | undefined) => {
  if (clamped) {
    return 3.2;
  }

  return glyph === "player" ? 3.4 : 2.8;
};

const VIEW_DESKTOP = 560;
const VIEW_MOBILE = 340;
export const BASE_PX = 2048;

/**
 * The whole city, north-up, at `scale` px per world unit: water, land, parks,
 * decks and (with `roads`) the street cells. The big map draws its streets as
 * vectors over a road-free paint.
 */
export const paintCity = (
  canvas: HTMLCanvasElement,
  plan: CityPlan,
  decks: readonly SurfaceDeck[],
  scale: number,
  roads: boolean,
) => {
  canvas.width = Math.ceil(WORLD_W * scale);
  canvas.height = Math.ceil(WORLD_H * scale);
  const b = canvas.getContext("2d");

  if (!b) {
    return;
  }

  const cellX = (WORLD_W * scale) / GRID_X;
  const cellZ = (WORLD_H * scale) / GRID_Z;

  for (let gx = 0; gx < GRID_X; gx += 1) {
    for (let gz = 0; gz < GRID_Z; gz += 1) {
      const kind = plan.cells[gx]?.[gz];
      let fill = WATER;

      if (kind === "road") {
        fill = roads ? ROAD : LAND;
      } else if (kind === "lot") {
        fill = districtAt(gx, gz).character === "park" ? PARK : LAND;
      }

      b.fillStyle = fill;
      b.fillRect(gx * cellX, gz * cellZ, cellX + 0.5, cellZ + 0.5);
    }
  }

  b.fillStyle = DECK;

  for (const d of decks) {
    b.fillRect(
      (d.minX + WORLD_HALF_X) * scale,
      (d.minZ + WORLD_HALF_Z) * scale,
      Math.max(2, (d.maxX - d.minX) * scale),
      Math.max(2, (d.maxZ - d.minZ) * scale),
    );
  }
};

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly base: HTMLCanvasElement;
  private readonly size: number;
  private readonly dpr: number;
  private t = 0;
  private readonly baseScale: number;
  private readonly view: number;

  constructor(plan: CityPlan, decks: readonly SurfaceDeck[]) {
    const node = document.querySelector("#minimap");
    this.canvas = node instanceof HTMLCanvasElement ? node : document.createElement("canvas");
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    // oxlint-disable-next-line unicorn/prefer-number-coercion -- the resolved width carries a "px" suffix; Number() would give NaN
    this.size = Number.parseFloat(getComputedStyle(this.canvas).width) || 148;
    this.view = this.size < 128 ? VIEW_MOBILE : VIEW_DESKTOP;
    this.canvas.width = this.size * this.dpr;
    this.canvas.height = this.size * this.dpr;
    this.ctx = this.canvas.getContext("2d");

    this.baseScale = BASE_PX / Math.max(WORLD_W, WORLD_H);
    this.base = document.createElement("canvas");
    paintCity(this.base, plan, decks, this.baseScale, true);
  }

  /** Clicking the corner map (it ignores the pointer otherwise). */
  onClick(open: () => void) {
    this.canvas.style.pointerEvents = "auto";
    this.canvas.style.cursor = "pointer";
    this.canvas.addEventListener("click", open);
  }

  setVisible(v: boolean) {
    this.canvas.style.display = v ? "block" : "none";
  }

  update(
    dt: number,
    carX: number,
    carZ: number,
    heading: number,
    markers: readonly MinimapMarker[],
    route: Float64Array | null = null,
  ) {
    const { ctx } = this;

    if (!ctx) {
      return;
    }

    this.t += dt;

    const winPx = this.view * this.baseScale;
    const sx = (carX + WORLD_HALF_X) * this.baseScale - winPx / 2;
    const sz = (carZ + WORLD_HALF_Z) * this.baseScale - winPx / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = WATER;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.base, sx, sz, winPx, winPx, 0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const vScale = this.size / this.view;
    const px = (x: number) => (x - carX + this.view / 2) * vScale;
    const pz = (z: number) => (z - carZ + this.view / 2) * vScale;

    if (route && route.length >= 4) {
      ctx.strokeStyle = ROUTE;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(px(route[0] ?? 0), pz(route[1] ?? 0));

      for (let k = 2; k + 1 < route.length; k += 2) {
        ctx.lineTo(px(route[k] ?? 0), pz(route[k + 1] ?? 0));
      }

      ctx.stroke();
    }

    for (const m of markers) {
      const rawX = px(m.x);
      const rawZ = pz(m.z);
      const mx = Math.min(this.size - 5, Math.max(5, rawX));
      const mz = Math.min(this.size - 5, Math.max(5, rawZ));
      const clamped = mx !== rawX || mz !== rawZ;

      if (clamped && m.edgeClamp === false) {
        continue;
      }

      if (m.ring === true && !clamped) {
        const pulse = 4 + Math.sin(this.t * 5) * 1.4;
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(mx, mz, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (m.glyph === "square") {
        const s = clamped ? 2.8 : 3.6;
        ctx.fillStyle = m.color;
        ctx.strokeStyle = "#1b1428";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.rect(mx - s, mz - s, s * 2, s * 2);
        ctx.fill();
        ctx.stroke();
        continue;
      }

      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, mz, blipRadius(clamped, m.glyph), 0, Math.PI * 2);
      ctx.fill();

      if (m.glyph === "player") {
        ctx.strokeStyle = "#1b1428";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    ctx.save();
    ctx.translate(this.size / 2, this.size / 2);
    ctx.rotate(Math.PI - heading);
    ctx.fillStyle = "#ffd147";
    ctx.strokeStyle = "#1b1428";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.2, 4.6);
    ctx.lineTo(0, 2.4);
    ctx.lineTo(-4.2, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
