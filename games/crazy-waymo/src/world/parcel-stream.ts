import { isMesh } from "../shared/three-guards.ts";
import * as THREE from "three";

import { WORLD_HALF_X, WORLD_HALF_Z } from "../shared/constants.ts";
import { drawDistance } from "../render/quality.ts";
import { parcelPreview } from "./parcel-preview.ts";
import { parcelMeshOf } from "./parcel-build.ts";
import { buildParcelGeometrySteps } from "./parcel-mesh.ts";
import type { DetailLevel, ParcelGeometry } from "./parcel-mesh.ts";
import type { ParcelLot, ParcelPlan } from "./parcel-plan.ts";
import { packedCentre, unpackLots, unpackPlans } from "./parcel-pack.ts";
import type { PackedLots, PackedPlans } from "./parcel-pack.ts";

export const STREAM_CELL = 80;
const STREAM_PAD = 60;

/** A cell is freed this far beyond the build radius, so a U-turn does not thrash. */
export const STREAM_HYSTERESIS = 80;
const BUILD_BUDGET_MS = 3;
const PREVIEW_BYTES_PER_CORNER = 5 * 18 + 9 * Uint32Array.BYTES_PER_ELEMENT;
const PREVIEW_MS = 1.25;
const PREVIEW_BYTES = 4 * 1024 * 1024;
const FACADE_RADIUS = 220;
const FACADE_HYSTERESIS = 40;

/** Shared with the residency harness so the memory gate measures the drawn LOD. */
export const parcelDetailForDistance: (
  distance: number,
  detail: DetailLevel,
  previous?: DetailLevel,
) => DetailLevel = (distance, detail, previous = 0) => {
  if (detail === 0) {
    return 0;
  }

  const radius = FACADE_RADIUS * (detail === 1 ? 0.8 : 1);

  return distance <= radius + (previous > 0 ? FACADE_HYSTERESIS : 0) ? detail : 0;
};

export const streamRadiusFor = (detailScale: number, detail: DetailLevel = 2) =>
  (drawDistance() + STREAM_PAD) * (detail === 1 || detailScale < 1 ? 0.72 : 1);

export const streamCellKey = (x: number, z: number) =>
  Math.floor((x + WORLD_HALF_X) / STREAM_CELL) * 4096 +
  Math.floor((z + WORLD_HALF_Z) / STREAM_CELL);

export interface StreamCellPlans {
  readonly plans: ParcelPlan[];
  readonly lots: ParcelLot[];
}

/** Split plans and lots into stream cells by their centre. */
export const streamCells = (plans: readonly ParcelPlan[], lots: readonly ParcelLot[]) => {
  const cells = new Map<number, StreamCellPlans>();

  const at = (x: number, z: number) => {
    const k = streamCellKey(x, z);
    let c = cells.get(k);

    if (!c) {
      c = { lots: [], plans: [] };
      cells.set(k, c);
    }

    return c;
  };

  for (const p of plans) {
    at(p.obb.cx, p.obb.cz).plans.push(p);
  }

  for (const l of lots) {
    at(l.obb.cx, l.obb.cz).lots.push(l);
  }

  return cells;
};

/** GPU bytes of built geometry, as three uploads it. */
export const geometryBytes = (geometry: ParcelGeometry) => {
  let bytes = 0;

  for (const g of geometry.geos) {
    bytes +=
      g.position.byteLength +
      g.normal.byteLength +
      g.color.byteLength +
      g.index.byteLength +
      (g.fuv?.byteLength ?? 0) +
      (g.facade?.byteLength ?? 0) +
      (g.facade2?.byteLength ?? 0) +
      (g.uv?.byteLength ?? 0);
  }

  return bytes;
};

interface CellSource {
  readonly previewEstimate: number;
  readonly plans: PackedPlans;
  readonly planIdx: Uint32Array;
  readonly lots: PackedLots;
  readonly lotIdx: Uint32Array;
}

interface Cell {
  readonly key: number;
  readonly tile: number;
  readonly cx: number;
  readonly cz: number;
  readonly source: CellSource;
  targetDetail: DetailLevel;
  residence:
    | { readonly kind: "absent" }
    | {
        readonly kind: "resident";
        readonly group: THREE.Group;
        readonly detail: DetailLevel | "preview";
        readonly verts: number;
        readonly bytes: number;
      };
}

export interface ParcelStreamStats {
  readonly cells: number;
  readonly resident: number;
  readonly detailedCells: number;
  readonly verts: number;
  readonly bytes: number;
  readonly builtMs: number;
  readonly pending: number;
}

interface CellBuild {
  readonly cell: Cell;
  readonly detail: DetailLevel;
  readonly steps: Generator<void, ParcelGeometry>;
}

const cellIndices = (p: PackedPlans | PackedLots) => {
  const cells = new Map<number, number[]>();

  for (let i = 0; i < p.count; i += 1) {
    const [x, z] = packedCentre(p, i);
    const k = streamCellKey(x, z);
    const list = cells.get(k);

    if (list) {
      list.push(i);
    } else {
      cells.set(k, [i]);
    }
  }

  return cells;
};

export const parcelPriority = (distance: number, dx: number, dz: number, view?: THREE.Matrix4) => {
  const near = 2 * STREAM_CELL;

  if (!view || distance <= near) {
    return distance;
  }

  const m = view.elements;
  const depth = -(dx * m[8] + dz * m[10]);
  const lateral = Math.abs(dx * m[0] + dz * m[2]);

  if (depth > 0 && lateral <= depth + STREAM_CELL) {
    return distance;
  }

  return distance + Math.min(720, (distance - near) * 3);
};

interface Want {
  readonly cell: Cell;
  readonly distance: number;
  readonly detail: DetailLevel;
  readonly previewPriority: number;
}

export class ParcelStreamer {
  private readonly cells = new Map<number, Cell>();
  private readonly resident = new Set<number>();
  private view: { readonly x: number; readonly z: number } | null = null;
  private builtMs = 0;
  private pending = 0;
  private building: CellBuild | null = null;
  private preview: Pick<CellBuild, "cell" | "steps"> | null = null;
  private previewBytes = 0;
  private readonly root: THREE.Object3D;
  private readonly detail: DetailLevel;

  constructor(root: THREE.Object3D, detail: DetailLevel) {
    this.root = root;
    this.detail = detail;
  }

  /**
   * Take on a world tile's fabric. Cells are keyed on the 80u grid inside the
   * tile; a later update() streams them like any other. A tile already
   * present is replaced.
   */
  addTile(tile: number, plans: PackedPlans, lots: PackedLots) {
    this.removeTile(tile);
    const planCells = cellIndices(plans);
    const lotCells = cellIndices(lots);
    const keys = new Set([...planCells.keys(), ...lotCells.keys()]);

    for (const key of keys) {
      const gx = Math.floor(key / 4096);
      const gz = key % 4096;

      const planIdx = Uint32Array.from(planCells.get(key) ?? []);
      const corners = planIdx.reduce((sum, i) => sum + (plans.n[i] ?? 0), 0);

      const cell: Cell = {
        cx: (gx + 0.5) * STREAM_CELL - WORLD_HALF_X,
        cz: (gz + 0.5) * STREAM_CELL - WORLD_HALF_Z,
        key,
        residence: { kind: "absent" },
        source: {
          lotIdx: Uint32Array.from(lotCells.get(key) ?? []),
          lots,
          planIdx,
          previewEstimate: corners * PREVIEW_BYTES_PER_CORNER,
          plans,
        },
        targetDetail: 0,
        tile,
      };

      const previous = this.cells.get(key);

      if (previous) {
        this.free(previous);
      }

      this.cells.set(key, cell);
    }
  }

  /** Drop a tile's cells: resident geometry disposes, queued work is abandoned. */
  removeTile(tile: number) {
    if (this.preview?.cell.tile === tile) {
      this.preview = null;
    }

    if (this.building && this.building.cell.tile === tile) {
      this.building = null;
    }

    for (const [key, cell] of this.cells) {
      if (cell.tile !== tile) {
        continue;
      }

      this.free(cell);
      this.cells.delete(key);
    }
  }

  stats() {
    let verts = 0;
    let bytes = 0;
    let detailedCells = 0;

    for (const k of this.resident) {
      const c = this.cells.get(k);

      if (!c || c.residence.kind === "absent") {
        continue;
      }

      if (c.residence.detail !== "preview" && c.residence.detail > 0) {
        detailedCells += 1;
      }

      verts += c.residence.verts;
      bytes += c.residence.bytes;
    }

    return {
      builtMs: this.builtMs,
      bytes,
      cells: this.cells.size,
      detailedCells,
      pending: this.pending,
      resident: this.resident.size,
      verts,
    };
  }

  /**
   * Hold the fabric around (x, z) to `radius`. The first call fills the
   * whole radius synchronously under the loading screen. Later calls yield
   * between parcels, nearest first, and atomically replace completed cells.
   * Editor show-all is explicit synchronous work, independent of the budget.
   */
  update(x: number, z: number, radius: number, view?: THREE.Matrix4) {
    const started = performance.now();
    const fill = this.view === null || radius === Infinity;

    const reach = Number.isFinite(radius)
      ? Math.min(radius, streamRadiusFor(1, this.detail))
      : radius;

    const jump =
      this.view === null || Math.hypot(x - this.view.x, z - this.view.z) > STREAM_CELL * 2;

    this.view = { x, z };
    const want = this.wanted(x, z, reach, jump, view);
    this.pending = want.length;
    const { building } = this;

    if (
      building &&
      (jump || !want.some((next) => next.cell === building.cell && next.detail === building.detail))
    ) {
      this.building = null;
    }

    want.sort((a, b) => a.distance - b.distance);
    this.updatePreviews(want, started, jump, fill);

    if (want.length === 0) {
      return;
    }

    const deadline = fill ? Infinity : started + BUILD_BUDGET_MS;

    let advanced = false;

    while (want.length > 0 && (!advanced || performance.now() < deadline)) {
      const [next] = want;

      if (!next) {
        break;
      }

      if (!this.building) {
        const src = next.cell.source;
        this.building = {
          cell: next.cell,
          detail: next.detail,
          steps: buildParcelGeometrySteps(
            unpackPlans(src.plans, src.planIdx),
            next.detail,
            unpackLots(src.lots, src.lotIdx),
          ),
        };
      }

      const job = this.building;
      const t0 = performance.now();
      let result = job.steps.next();
      advanced = true;

      while (result.done !== true && performance.now() < deadline) {
        result = job.steps.next();
      }

      if (result.done === true) {
        this.install(job.cell, job.detail, result.value);
        this.building = null;
        this.pending -= 1;
        const completed = want.findIndex((item) => item.cell === job.cell);
        want.splice(completed, 1);
      }

      this.builtMs += performance.now() - t0;

      if (result.done !== true) {
        break;
      }
    }
  }

  private updatePreviews(want: readonly Want[], started: number, jump: boolean, fill: boolean) {
    if (jump) {
      this.preview = null;
    }

    if (fill || want.length <= 4) {
      this.preview = null;

      return;
    }

    const t0 = performance.now();
    this.coverVisibleGaps(want, started + PREVIEW_MS);
    this.builtMs += performance.now() - t0;
  }

  private coverVisibleGaps(want: readonly Want[], deadline: number) {
    const gaps = want.filter(
      ({ cell, previewPriority }) =>
        previewPriority < Infinity &&
        cell !== this.building?.cell &&
        cell !== want[0]?.cell &&
        cell.source.planIdx.length > 0,
    );

    gaps.sort((a, b) => a.previewPriority - b.previewPriority);

    if (this.preview && !gaps.some(({ cell }) => cell === this.preview?.cell)) {
      this.preview = null;
    }

    for (const next of gaps) {
      const { cell } = next;

      if (cell.residence.kind !== "absent") {
        continue;
      }

      if (performance.now() >= deadline || this.previewBytes >= PREVIEW_BYTES) {
        return;
      }

      if (!this.preview) {
        const { plans, planIdx, previewEstimate } = cell.source;

        if (this.previewBytes + previewEstimate > PREVIEW_BYTES) {
          continue;
        }

        this.preview = { cell, steps: parcelPreview(plans, planIdx, cell.cx, cell.cz, STREAM_PAD) };
      }

      const job = this.preview;
      let result = job.steps.next();

      while (result.done !== true && performance.now() < deadline) {
        result = job.steps.next();
      }

      if (result.done !== true) {
        return;
      }

      this.preview = null;

      if (job.cell.residence.kind === "absent") {
        this.install(job.cell, "preview", result.value);
      }
    }
  }

  private wanted(x: number, z: number, radius: number, jump: boolean, view?: THREE.Matrix4) {
    const want: Want[] = [];
    const drop = radius + (jump ? 0 : STREAM_HYSTERESIS);

    for (const c of this.cells.values()) {
      const d = Math.hypot(c.cx - x, c.cz - z);
      const oldDetail = c.residence.kind === "resident" ? c.residence.detail : 0;
      const detail = parcelDetailForDistance(d, this.detail, jump ? 0 : c.targetDetail);
      c.targetDetail = detail;

      if (c.residence.kind === "absent") {
        if (d < radius) {
          const distance = parcelPriority(d, c.cx - x, c.cz - z, view);
          const m = view?.elements;

          const previewPriority =
            m && distance === d && d > STREAM_CELL * 2
              ? d + Math.abs((c.cx - x) * m[0] + (c.cz - z) * m[2])
              : Infinity;

          want.push({ cell: c, detail, distance, previewPriority });
        }
      } else if (d > drop || (oldDetail === "preview" && d >= radius)) {
        this.free(c);
      } else if (detail !== oldDetail) {
        want.push({
          cell: c,
          detail,
          distance: parcelPriority(d, c.cx - x, c.cz - z, view),
          previewPriority: Infinity,
        });
      }
    }

    return want;
  }

  private install(c: Cell, detail: DetailLevel | "preview", geometry: ParcelGeometry) {
    if (this.preview?.cell === c) {
      this.preview = null;
    }

    const group = new THREE.Group();
    group.name = detail === "preview" ? "parcel-preview" : "parcel-cell";

    for (const g of geometry.geos) {
      const mesh = parcelMeshOf(g);
      mesh.name = `parcel-${g.tier}-${g.mat}`;
      mesh.castShadow =
        detail !== "preview" && detail > 0 && (g.mat === "wall" || g.mat === "facade");
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }

    this.free(c);
    c.residence = {
      bytes: geometryBytes(geometry),
      detail,
      group,
      kind: "resident",
      verts: geometry.stats.vertices,
    };

    if (detail === "preview") {
      this.previewBytes += c.residence.bytes;
    }

    this.root.add(group);
    group.updateMatrixWorld(true);
    group.traverse((object) => {
      object.matrixAutoUpdate = false;
      object.matrixWorldAutoUpdate = this.root.matrixWorldAutoUpdate;
    });
    this.resident.add(c.key);
  }

  private free(c: Cell) {
    if (c.residence.kind === "absent") {
      return;
    }

    for (const child of c.residence.group.children) {
      if (isMesh(child)) {
        child.geometry.dispose();
      }
    }

    if (c.residence.detail === "preview") {
      this.previewBytes -= c.residence.bytes;
    }

    this.root.remove(c.residence.group);
    c.residence = { kind: "absent" };
    this.resident.delete(c.key);
  }
}
