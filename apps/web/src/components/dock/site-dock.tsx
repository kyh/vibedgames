import { useNavigate, useSearch } from "@tanstack/react-router";
import { cn } from "cn";
import { AnimatePresence, motion, MotionConfig, useAnimate } from "motion/react";
import type { Transition } from "motion/react";
import { useWebHaptics } from "web-haptics/react";

import { BLUR_FADE } from "@repo/ui/lib/motion";

import { CartridgeBay } from "#/components/dock/cartridge-bay.tsx";
import { useInsertion } from "#/components/dock/insertion.tsx";
import { SearchFace } from "#/components/dock/search-face.tsx";
import { gameFrame, UrlFace } from "#/components/dock/url-face.tsx";
import { featuredGames } from "#/components/game/data.ts";
import { gameChromeMotion, useGameChromeHidden } from "#/components/game/game-chrome.tsx";

const AT_BOTTOM = "absolute bottom-[calc(1rem+env(safe-area-inset-bottom))]";

const ENTER_GAME = { duration: 0.4, ease: [0.32, 0.72, 0, 1] } as const;

const LEAVE_GAME = { ...ENTER_GAME, delay: 0.1 };

const PLACE = {
  search: "inset-x-4 mx-auto max-w-lg",
  slot: "inset-x-0 mx-auto w-56",
  url: "inset-x-4 md:mx-auto md:w-100",
};

const restingFace = (slug: string | undefined) => (slug === undefined ? "search" : "url");

const MOUTH = {
  search: "[clip-path:inset(0_50%)]",
  slot: "[clip-path:inset(0)]",
  url: "[clip-path:inset(0_13px)]",
};

interface RecessProps {
  mouth: keyof typeof MOUTH;
  transition: Transition;
}

const Recess = ({ mouth, transition }: RecessProps) => (
  <motion.div
    layout
    transition={transition}
    className={cn(
      "absolute inset-x-0 top-0 mx-auto h-1.25 w-39.5 rounded-b-xs border-b border-white/25 bg-black/80 transition-[clip-path] duration-200 ease-out",
      MOUTH[mouth],
    )}
  />
);

/**
 * The one floating control at the bottom of the site: the gallery's search on
 * /discover, and the game's address bar on the play page. It outlives the route
 * change between them, so it morphs in place from one to the other. When a
 * cartridge is picked it closes to a slot on the way, and opens out into the
 * address once the cartridge is in.
 */
export const SiteDock = () => {
  const navigate = useNavigate();
  const hidden = useGameChromeHidden();
  const { insertion } = useInsertion();
  const { trigger } = useWebHaptics();
  const [surfaceRef, animateSurface] = useAnimate<HTMLDivElement>();
  const shelf = useSearch({ from: "/_site/discover", shouldThrow: false });
  const play = useSearch({ from: "/_site/", shouldThrow: false });
  const slug = insertion?.slug ?? play?.game;

  if (slug === undefined && shelf === undefined) {
    return null;
  }

  const game = featuredGames.find((item) => item.slug === slug);
  const face = insertion === null ? restingFace(slug) : "slot";

  const morph = { layout: slug === undefined ? LEAVE_GAME : ENTER_GAME };

  const open = () => {
    void trigger("success");
    void animateSurface(
      surfaceRef.current,
      { transform: ["translateY(0px)", "translateY(3px)", "translateY(0px)"] },
      { duration: 0.24, ease: "easeOut" },
    );
    void navigate({ search: { game: slug }, to: "/" }).then(() => gameFrame()?.focus());
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        {...gameChromeMotion(hidden)}
        layoutRoot
        layoutScroll
        className="pointer-events-none fixed inset-0 z-10"
      >
        <div ref={surfaceRef} className="absolute inset-0">
          <motion.div
            layout
            transition={morph}
            style={{ borderRadius: face === "search" ? 18 : 22 }}
            className={cn("nav-surface pointer-events-auto overflow-clip", AT_BOTTOM, PLACE[face])}
          >
            <Recess mouth={game === undefined ? "search" : face} transition={morph} />
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div key={face} layout="position" {...BLUR_FADE}>
                {face === "search" && (
                  <SearchFace query={shelf?.q ?? ""} category={shelf?.category} />
                )}
                {face === "slot" && <div className="h-11 md:h-9" />}
                {face === "url" && slug !== undefined && <UrlFace slug={slug} />}
              </motion.div>
            </AnimatePresence>
          </motion.div>
          <div className={cn("h-11 md:h-9", AT_BOTTOM, PLACE.slot)}>
            <AnimatePresence initial={false}>
              {game && insertion?.dropped !== true && (
                <CartridgeBay key={game.slug} game={game} insertion={insertion} onSeated={open} />
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </MotionConfig>
  );
};
