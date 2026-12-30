import type { BrowseInput, BrowseOutput } from "@repo/contract/games/games-schema";
import { filterGames, gameUrl, SITE_URL } from "@repo/contract/games/featured-games";

/** The site's featured games, filtered by `query` words (all must match), `category` and `tag`. */
export const browseGames = (input: BrowseInput) => {
  const games = filterGames(input).map((game) => ({
    categories: [...game.categories],
    coverUrl: `${SITE_URL}${game.preview}`,
    description: game.description,
    name: game.name,
    playUrl: gameUrl(game.slug),
    portraitUrl:
      game.previewPortrait === undefined ? undefined : `${SITE_URL}${game.previewPortrait}`,
    slug: game.slug,
    tags: [...game.tags],
  }));

  return { galleryUrl: `${SITE_URL}/discover`, games } satisfies BrowseOutput;
};
