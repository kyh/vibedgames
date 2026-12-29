import { CHAMP_BY_ID } from "../data/champions.ts";
import { isEnemy } from "./combat.ts";
import type { Vec2 } from "./math.ts";
import { isUntargetable } from "./stats.ts";
import type { AbilityKey, Unit, World } from "./types.ts";

const PLAIN_THROW = 8;
const AIM_WIDTH = 2.4;

/** Where a player's ground spell should land: on the nearest enemy along the
 *  crosshair and inside the cast range, else a fixed throw ahead. */
export const groundPoint = (w: World, me: Unit, key: AbilityKey, aim: Vec2) => {
  const def = CHAMP_BY_ID[me.champId]?.abilities[key];
  const range = def?.targeting === "ground" ? def.castRange : 0;
  let best = Infinity;
  let point = { x: me.x + aim.x * PLAIN_THROW, y: me.y + aim.y * PLAIN_THROW };

  for (const t of w.units.values()) {
    if (!t.alive || t.kind === "prop" || t.kind === "boss" || !isEnemy(me, t)) {
      continue;
    }

    const rx = t.x - me.x;
    const ry = t.y - me.y;
    const along = rx * aim.x + ry * aim.y;
    const across = Math.abs(rx * aim.y - ry * aim.x);
    const near = along + across * 2 + (t.kind === "hero" ? 0 : 4);

    if (along > 0 && along <= range && across <= AIM_WIDTH && near < best && !isUntargetable(t)) {
      best = near;
      point = { x: t.x, y: t.y };
    }
  }

  return point;
};
