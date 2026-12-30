import { useSearch } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";

import { GameCanvas } from "#/components/canvas/game-canvas.tsx";
import { focusPage } from "#/lib/page-scroller.ts";

/**
 * Where the game plays. It sits beside the page rather than in it, so a game
 * can fade out under the cartridge coming out of the dock when the page it
 * belongs to is already gone.
 */
export const GameStage = () => {
  const play = useSearch({ from: "/_site/", shouldThrow: false });

  return (
    <AnimatePresence initial={false} onExitComplete={focusPage}>
      {play && (
        <motion.div
          key="stage"
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: "none" }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="pointer-events-auto relative z-0 col-start-1 row-span-full"
        >
          <GameCanvas key={play.game} slug={play.game} />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
