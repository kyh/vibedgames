import { z } from "zod";

import type { FeaturedGame, GameCategory } from "@repo/contract/games/featured-games";
import { GAME_CATEGORIES } from "@repo/contract/games/featured-games";

export {
  featuredGames,
  filterGames,
  GAME_CATEGORIES,
  gameUrl,
  type FeaturedGame,
  type GameCategory,
} from "@repo/contract/games/featured-games";

export const DEFAULT_GAME = "starfall";

/** Posters whose artwork runs to its edges, shown whole between the controls instead of cropped. */
export const FRAMED_POSTERS = new Set(["paper-rush", "skybreak"]);

/** The cover cut down to the size of a cartridge's label; `test/og-media.test.ts` says how to make one. */
export const labelImage = ({ slug }: FeaturedGame) => `/covers/labels/${slug}.webp`;

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  battle: "Battle",
  "co-op": "Co-op",
  driving: "Driving",
  shooter: "Shooter",
  sports: "Sports",
  webcam: "Webcam",
};

export const gameSearchSchema = z.object({
  game: z.string().default(DEFAULT_GAME),
});

export const discoverSearchSchema = z.object({
  category: z.enum(GAME_CATEGORIES).optional().catch(undefined),
  game: z.string().optional().catch(undefined),
  q: z.string().optional().catch(undefined),
});
