import { ceilingOf, strikesIn } from "./abilities.ts";
import { jumpHeight } from "./arena.ts";
import type { Game, Zone } from "./state.ts";

/** The next spell to strike where the player stands, and the seconds left to get away. */
export const groundThreat = (game: Game, me: number) => {
  const player = game.p[me];

  if (game.phase !== "fight" || !player || player.h <= 0) {
    return null;
  }

  const smoke = player.aura === "shroud" ? player.auraT : 0;
  const safe = Math.max(player.ward, player.dash, player.leap, smoke);
  let first: { zone: Zone; until: number } | null = null;

  for (const zone of game.zones) {
    const time = zone.i === me ? undefined : strikesIn(zone, player);

    if (time === undefined) {
      continue;
    }

    const until = Math.ceil(time * 60) / 60;

    if (
      until < safe ||
      (first && first.until <= until) ||
      jumpHeight(Math.max(0, player.air - until), player.airStart) >= ceilingOf(zone.kind)
    ) {
      continue;
    }

    first = { zone, until };
  }

  return first;
};
