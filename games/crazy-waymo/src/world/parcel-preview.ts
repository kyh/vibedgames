import { Rng } from "../shared/rng.ts";
import { GeoBuf } from "./parcel-geo-buf.ts";
import type { ParcelGeometry } from "./parcel-mesh.ts";
import { unpackPlan } from "./parcel-pack.ts";
import type { PackedPlans } from "./parcel-pack.ts";
import { colorsFor } from "./parcel-style.ts";

/** Budgeted silhouettes for missing blocks ahead of a moving camera. */
export const parcelPreview = function* parcelPreview(
  plans: PackedPlans,
  indices: Uint32Array,
  cx: number,
  cz: number,
  radius: number,
) {
  const g = new GeoBuf();
  const rng = new Rng(0);

  for (const i of indices) {
    const p = unpackPlan(plans, i);
    const { ring, n, footY } = p;
    const top = p.seatY + p.height;
    rng.reseed(p.seed);
    const colors = colorsFor(p.kind, p.character, p.blockHash, rng.next(), p.district);
    g.cap(ring, n, top, 1, colors.roof);

    for (let j = 0; j < n; j += 1) {
      const k = (j + 1) % n;
      const x = ring[2 * j] ?? 0;
      const z = ring[2 * j + 1] ?? 0;
      const a = ring[2 * k] ?? 0;
      const b = ring[2 * k + 1] ?? 0;
      g.quad(x, footY, z, a, footY, b, a, top, b, x, top, z, b - z, 0, x - a, colors.body);
    }

    yield;
  }

  return {
    geos: [
      {
        color: g.col.slice(0, g.nv * 3),
        cx,
        cz,
        encoding: "float",
        index: g.nv <= 65_535 ? new Uint16Array(g.idx.subarray(0, g.ni)) : g.idx.slice(0, g.ni),
        mat: "wall",
        normal: g.nor.slice(0, g.nv * 3),
        position: g.pos.slice(0, g.nv * 3),
        radius,
        tier: "near",
      },
    ],
    stats: { buffers: 1, triangles: g.ni / 3, vertices: g.nv },
  } satisfies ParcelGeometry;
};
