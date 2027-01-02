import { jumpHeight } from "./arena.ts";
import type { Game } from "./sim.ts";

/** Check the current footprint at impact height, including a landing before detonation. */
export const groundThreat = (game: Game, me: number) => {
  const player = game.p[me];

  if (game.phase !== "fight" || !player || player.h <= 0) {
    return null;
  }

  let first: Game["marks"][number] | null = null;

  for (const mark of game.marks) {
    const until = Math.ceil(mark.life * 60) / 60;

    if (
      mark.i === me ||
      until <= 0 ||
      until < Math.max(player.ward, player.dash) ||
      (first && first.life <= mark.life) ||
      Math.hypot(mark.x - player.x, mark.z - player.z) >= mark.radius ||
      jumpHeight(Math.max(0, player.air - until), player.airStart) >= 0.85
    ) {
      continue;
    }

    first = mark;
  }

  return first;
};
