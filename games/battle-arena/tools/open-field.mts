import { OBSTACLES } from "../src/data/map.ts";
import { paintTile, settleTiles, TILES } from "../src/data/terrain.ts";

/** Flatten the forest to bare grass, for checks about fighting, not the map. */
export const openField = () => {
  OBSTACLES.length = 0;

  for (let i = 0; i < TILES.length; i += 1) {
    paintTile(i, "grass");
  }

  settleTiles();
};
