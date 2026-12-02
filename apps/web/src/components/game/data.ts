import { z } from "zod";

export {
  featuredGames,
  GAME_TAGS,
  gameUrl,
  type GameTag,
} from "@repo/contract/games/featured-games";

export const gameSearchSchema = z.object({
  game: z.string().default("starfall"),
});
