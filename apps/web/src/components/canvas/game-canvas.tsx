import { motion } from "motion/react";

import { featuredGames, gameUrl } from "#/components/game/data.ts";
import { Iframe } from "./iframe.tsx";

const COVER_TRANSITION_S = 0.45;

/**
 * The full-page game. Its cover is the far end of the `game-cover` view
 * transition a gallery card starts, and the poster while the game loads; the
 * game fades in over it once the card has finished growing.
 */
export const GameCanvas = ({ slug }: { slug: string }) => {
  const cover = featuredGames.find((game) => game.slug === slug);

  return (
    <div className="fixed inset-0 z-0">
      {cover && (
        <picture>
          <source media="(orientation: portrait)" srcSet={cover.previewPortrait} />
          <img
            src={cover.preview}
            alt=""
            style={{ viewTransitionName: "game-cover" }}
            className="absolute inset-0 size-full object-cover"
          />
        </picture>
      )}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: COVER_TRANSITION_S, duration: 0.3 }}
      >
        <Iframe url={gameUrl(slug)} />
      </motion.div>
    </div>
  );
};
