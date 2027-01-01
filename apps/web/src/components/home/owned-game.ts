import type { RouterOutputs } from "@repo/contract";

import { featuredGames, labelImage } from "#/components/game/data.ts";

export type OwnedGame = RouterOutputs["games"]["list"]["games"][number];

const scramble = (value: number) => (value * 48_271) % 2_147_483_647;

const hashOf = (text: string) => {
  let hash = 1;

  for (const char of text) {
    hash = scramble(hash + (char.codePointAt(0) ?? 0));
  }

  return scramble(hash);
};

const CLEAN_HUES = [15, 40, 150, 185, 230, 262, 295, 335];

/**
 * A colour for a game that has none picked for it: always the same for one slug.
 * Its hues are ones that stay clean when a label darkens them; yellows turn to mud.
 */
export const accentOf = (slug: string) =>
  `oklch(0.7 0.17 ${CLEAN_HUES[hashOf(slug) % CLEAN_HUES.length]})`;

const SPRITE = { half: 4, height: 6 };

/** A little creature for a game with no art, always the same for one slug: its lit pixels, mirrored down the middle. */
export const spriteOf = (slug: string) => {
  const pixels: { x: number; y: number }[] = [];
  const width = SPRITE.half * 2;

  for (let y = 0; y < SPRITE.height; y += 1) {
    for (let x = 0; x < SPRITE.half; x += 1) {
      if (hashOf(`${slug}:${x}:${y}`) % 100 < 35 + x * 15) {
        pixels.push({ x, y }, { x: width - 1 - x, y });
      }
    }
  }

  return { height: SPRITE.height, pixels, width };
};

/** What goes on the cartridge of a person's own game: the art the site made for it if it is featured, else the cover it ships. */
export const cartridgeOf = ({ coverUrl, deployment, name, slug }: OwnedGame) => {
  const live = deployment !== null;
  const featured = live ? featuredGames.find((game) => game.slug === slug) : undefined;

  return {
    accent: featured?.accent ?? accentOf(slug),
    clip: featured?.clip,
    cover: featured === undefined ? coverUrl : labelImage(featured),
    live,
    name: name ?? slug,
  };
};
