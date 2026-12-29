import { z } from "zod";

import type { GameCategory } from "@repo/contract/games/featured-games";
import { GAME_CATEGORIES } from "@repo/contract/games/featured-games";

export {
  featuredGames,
  filterGames,
  GAME_CATEGORIES,
  GAME_TAGS,
  gameUrl,
  type FeaturedGame,
  type GameCategory,
  type GameTag,
} from "@repo/contract/games/featured-games";

export const DEFAULT_GAME = "starfall";

/** Share the poster's framing with both ends of the Discover transition. */
export const coverLayout = (slug: string) => {
  const framed = slug === "paper-rush";

  return {
    framed,
    transition: {
      viewTransitionClass: framed ? "fit-poster" : undefined,
      viewTransitionName: "game-cover",
    },
  };
};

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  action: "Action",
  arcade: "Arcade",
  driving: "Driving",
  rpg: "RPG",
  shooter: "Shooter",
};

export const gameSearchSchema = z.object({
  game: z.string().default(DEFAULT_GAME),
});

export const discoverSearchSchema = z.object({
  category: z.enum(GAME_CATEGORIES).optional().catch(undefined),
  game: z.string().optional().catch(undefined),
  q: z.string().optional().catch(undefined),
});
