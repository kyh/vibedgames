import { CHUNK, WORLD_HALF_X, WORLD_HALF_Z, WORLD_W, WORLD_H } from "../shared/constants.ts";
import type { CityModel } from "./city.ts";
import type { CityGenPayload } from "./gen-worker.ts";
import { packLots, packPlans } from "./parcel-pack.ts";
import type { ParcelLot, ParcelPlan } from "./parcel-plan.ts";
import { WORLD_REV } from "./world-bin.ts";
import type {
  BakeFile,
  PackedMeta,
  PackedMergedChunk,
  PackedWorldTile,
  WorldTileRef,
} from "./world-bin.ts";
import { packRest, packSolids, packWorld, serializeWorldBin } from "./world-bin-pack.ts";
import type { Solid } from "../shared/types.ts";
import { inOrder } from "../shared/paced.ts";

const NX = Math.ceil(WORLD_W / CHUNK);
const NZ = Math.ceil(WORLD_H / CHUNK);

const tileIndex: (x: number, z: number) => readonly [number, number] = (x, z) => [
  Math.min(NX - 1, Math.max(0, Math.floor((x + WORLD_HALF_X) / CHUNK))),
  Math.min(NZ - 1, Math.max(0, Math.floor((z + WORLD_HALF_Z) / CHUNK))),
];

interface TileDraft {
  readonly ix: number;
  readonly iz: number;
  readonly mergedChunks: PackedMergedChunk[];
  readonly plans: ParcelPlan[];
  readonly lots: ParcelLot[];
  readonly solids: Solid[];
}

const gzip = async (bytes: Uint8Array) => {
  const stream = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));

  return new Uint8Array(await new Response(stream).arrayBuffer());
};

export const downloadWorldArtifacts = async (
  bakePayload: CityGenPayload | null,
  city: CityModel,
) => {
  const rest = city.restCapture;
  const parcels = city.parcelCapture;

  if (!bakePayload || !rest || !parcels) {
    throw new Error("World bake is incomplete: terrain, city and parcel captures are all required");
  }

  const files: BakeFile[] = [];

  console.log("[bake] packing world…");
  files.push({
    data: await gzip(serializeWorldBin({ rev: WORLD_REV, world: packWorld(bakePayload) })),
    name: "world.bin",
  });

  console.log("[bake] packing tiles…");
  const drafts = new Map<number, TileDraft>();

  const draftAt: (x: number, z: number) => TileDraft = (x, z) => {
    const [ix, iz] = tileIndex(x, z);
    const key = ix * 1024 + iz;
    let d = drafts.get(key);

    if (!d) {
      d = { ix, iz, lots: [], mergedChunks: [], plans: [], solids: [] };
      drafts.set(key, d);
    }

    return d;
  };

  for (const rec of rest.mergedChunks) {
    draftAt(rec.cx, rec.cz).mergedChunks.push(rec);
  }

  for (const p of parcels.fabric) {
    draftAt(p.obb.cx, p.obb.cz).plans.push(p);
  }

  for (const l of parcels.lots) {
    draftAt(l.obb.cx, l.obb.cz).lots.push(l);
  }

  for (const p of parcels.all) {
    draftAt(p.obb.cx, p.obb.cz).solids.push(...p.solids);
  }

  const refs: WorldTileRef[] = [];

  for await (const d of inOrder(
    [...drafts.values()].toSorted((a, b) => a.iz - b.iz || a.ix - b.ix),
  )) {
    const tile: PackedWorldTile = {
      cx: (d.ix + 0.5) * CHUNK - WORLD_HALF_X,
      cz: (d.iz + 0.5) * CHUNK - WORLD_HALF_Z,
      ix: d.ix,
      iz: d.iz,
      lots: packLots(d.lots),
      mergedChunks: d.mergedChunks,
      plans: packPlans(d.plans),
      solids: packSolids(d.solids),
    };

    const data = await gzip(serializeWorldBin({ rev: WORLD_REV, tile }));
    files.push({ data, name: `tiles/${d.ix}_${d.iz}.bin` });
    refs.push({ bytes: data.byteLength, cx: tile.cx, cz: tile.cz, ix: d.ix, iz: d.iz });
  }

  console.log("[bake] packing meta…");

  const packed = packRest({
    ...rest,
    mergedChunks: [],
    parkedCars: [...city.parkedCarSpecs],
  });

  const meta: PackedMeta = {
    decks: packed.decks,
    items: packed.items,
    lampHeads: packed.lampHeads,
    parkedCars: packed.parkedCars,
    rawGeos: packed.rawGeos,
    skyline: packPlans(parcels.skyline),
    solids: packed.solids,
    tiles: refs,
  };

  files.push({
    data: await gzip(serializeWorldBin({ meta, rev: WORLD_REV })),
    name: "meta.bin",
  });

  const total = files.reduce((a, f) => a + f.data.byteLength, 0);
  console.log(`[bake] ${files.length} artifacts, ${total} bytes gzipped — downloading container…`);
  const container = serializeWorldBin({ files, rev: WORLD_REV });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([new Uint8Array(container)]));
  a.download = "world-bake.bin";
  a.click();
  console.log(
    "[bake] artifacts downloaded — tools/bake-world.mts installs them into public/world/",
  );
};
