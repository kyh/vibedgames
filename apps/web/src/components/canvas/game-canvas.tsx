import { cn } from "cn";
import { motion } from "motion/react";

import { featuredGames, FRAMED_POSTERS, gameUrl } from "#/components/game/data.ts";
import { Iframe } from "./iframe.tsx";

/**
 * The full-page game. Its cover comes up first, the picture on the cartridge
 * that was just put in, and is the poster while the game loads and fades in
 * over it.
 */
export const GameCanvas = ({ slug }: { slug: string }) => {
  const cover = featuredGames.find((game) => game.slug === slug);
  const framed = FRAMED_POSTERS.has(slug);

  return (
    <div className="fixed inset-0 z-0 transition-opacity duration-300 ease-out starting:opacity-0">
      {cover && (
        <picture
          className={cn(
            framed && "paper-rush-poster absolute inset-0 block px-4 py-rail-text md:p-rail",
          )}
        >
          <source media="(orientation: portrait)" srcSet={cover.previewPortrait} />
          <img
            src={cover.preview}
            alt=""
            className={
              framed
                ? "size-full object-contain drop-shadow-2xl"
                : "absolute inset-0 size-full object-cover"
            }
          />
        </picture>
      )}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3, duration: 0.3 }}
      >
        <Iframe url={gameUrl(slug)} />
      </motion.div>
    </div>
  );
};
