import { readFile } from "node:fs/promises";
import { mock } from "node:test";
import { fetchTilesAhead, fetchWorldTile, worldTilePath } from "../src/world/world-fetch.ts";
import { tilesNear } from "../src/world/world-tiles.ts";

type Check = (name: string, condition: boolean, detail?: string) => void;

const SIZE = 320;

const ref = (ix: number, iz: number) => ({
  bytes: 1,
  cx: ix * SIZE,
  cz: iz * SIZE,
  ix,
  iz,
});

export const checkTilesAhead = async (check: Check) => {
  const near = tilesNear([ref(3, 0), ref(1, 0), ref(0, 0)], SIZE, 0, 0, 200);
  check(
    "tiles near a point come nearest first and stop at the radius",
    near.map(({ ix }) => ix).join(",") === "0,1",
  );

  const tile = ref(5, 2);
  const bytes = await readFile(new URL(`../public/${worldTilePath(tile)}`, import.meta.url));
  let refuse = 0;

  const fetched = mock.method(globalThis, "fetch", async () => {
    await Promise.resolve();
    refuse -= 1;

    return refuse >= 0 ? new Response(null, { status: 503 }) : new Response(bytes);
  });

  try {
    fetchTilesAhead([tile]);
    const early = await fetchWorldTile(tile);
    check("a tile downloaded ahead is not asked for twice", fetched.mock.callCount() === 1);
    check("a tile downloaded ahead is the tile", early !== null);

    const again = await fetchWorldTile(tile);
    check(
      "a tile wanted again is downloaded again",
      again !== null && fetched.mock.callCount() === 2,
    );

    refuse = 1;
    fetchTilesAhead([tile]);
    const late = await fetchWorldTile(tile);
    check("a failed early download is tried again when wanted", late !== null);
  } finally {
    fetched.mock.restore();
  }
};
