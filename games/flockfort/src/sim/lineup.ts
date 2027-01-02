import { SHEEP_BREEDS, WOLF_BREEDS } from "../shared/breeds.ts";
import type { Breed, Picks } from "../shared/breeds.ts";
import { GRID } from "../shared/constants.ts";
import { TILE } from "./map.ts";
import { Relief } from "./relief.ts";
import { STAGED, World, newUnit } from "./world.ts";
import type { Team, Unit } from "./world.ts";

/** Where the line-up stands. */
export const ROW = { x: 47, y: 44 };

const ROOM = 9;
const GAP = { sheep: 3, wolf: 4.4 };

const far = (x: number, y: number) =>
  Math.abs(x - ROW.x) > ROOM + 2 || y < ROW.y - 4 || y > ROW.y + 22;

/** The types of one side in a row, to pick from: the picked one a step ahead, in the picked color. */
export class Lineup {
  readonly world = new World(41, STAGED);
  private key = "";
  now = 100;

  constructor() {
    const { field } = this.world;
    field.relief = new Relief();

    for (let i = 0; i < field.tiles.length; i += 1) {
      if (!far(i % GRID, Math.floor(i / GRID)) && field.tiles[i] !== TILE.fence) {
        field.tiles[i] = TILE.grass;
        field.brush[i] = 0;
      }
    }

    field.props = field.props.filter((p) => far(p.x, p.y));
    field.ponds = field.ponds.filter((p) => far(p.x, p.y));
  }

  /** Move time on and stand the row as picked. */
  step(team: Team, picks: Picks, dt: number) {
    this.now += dt;
    const chosen: Breed = picks[team];
    const skin = team === "wolf" ? picks.fur : picks.coat;
    const key = `${team}${chosen}${skin}`;

    if (key !== this.key) {
      this.key = key;
      this.stand(team, chosen, skin);
    }

    return this.world.units.get(chosen) ?? null;
  }

  private stand(team: Team, chosen: Breed, skin: number) {
    const breeds: readonly Breed[] = team === "wolf" ? WOLF_BREEDS : SHEEP_BREEDS;
    const { units } = this.world;
    units.clear();

    for (const [i, breed] of breeds.entries()) {
      const own = breed === chosen;
      const unit = newUnit(breed, "", team, own ? skin : i * 2, true, breed);

      Object.assign(unit, {
        face: Math.PI / 2,
        x: ROW.x + (i - (breeds.length - 1) / 2) * GAP[team],
        y: ROW.y + (own ? 1.3 : 0),
      });
      units.set(breed, unit);
    }
  }

  /** Which of the row a point on the ground touches. */
  at(x: number, y: number) {
    let best: Unit | null = null;
    let least = 1.9;

    for (const u of this.world.units.values()) {
      const d = Math.hypot(u.x - x, u.y - 0.6 - y);

      if (d < least) {
        best = u;
        least = d;
      }
    }

    return best;
  }
}
