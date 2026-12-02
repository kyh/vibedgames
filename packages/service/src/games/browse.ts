import type { BrowseInput, BrowseOutput } from "@repo/contract/games/games-schema";
import { featuredGames, gameUrl, SITE_URL } from "@repo/contract/games/featured-games";

const matches = (haystack: string, words: readonly string[]) => {
  const text = haystack.toLowerCase();

  return words.every((word) => text.includes(word));
};

/** The site's featured games, filtered by `query` words (all must match) and `tag`. */
export const browseGames = ({ query, tag }: BrowseInput) => {
  const words = (query ?? "").toLowerCase().split(/\s+/u).filter(Boolean);

  const games = featuredGames
    .filter((game) => tag === undefined || game.tags.includes(tag))
    .filter((game) => matches([game.name, game.description, ...game.tags].join(" "), words))
    .map((game) => ({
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
