import { useNavigate, useSearch } from "@tanstack/react-router";
import { cn } from "cn";
import { AnimatePresence, motion, MotionConfig, useAnimate } from "motion/react";
import { useWebHaptics } from "web-haptics/react";

import { BLUR_FADE } from "@repo/ui/lib/motion";

import { CartridgeBay } from "#/components/dock/cartridge-bay.tsx";
import { useInsertion } from "#/components/dock/insertion.tsx";
import { SearchFace } from "#/components/dock/search-face.tsx";
import { gameFrame, UrlFace } from "#/components/dock/url-face.tsx";
import { featuredGames, filterGames } from "#/components/game/data.ts";
import type { GameCategory } from "#/components/game/data.ts";
import { gameChromeMotion, useGameChromeHidden } from "#/components/game/game-chrome.tsx";

const AT_BOTTOM = "absolute bottom-[calc(1rem+env(safe-area-inset-bottom))]";

const ENTER_GAME = { duration: 0.4, ease: [0.32, 0.72, 0, 1] } as const;

const LEAVE_GAME = { ...ENTER_GAME, delay: 0.1 };

const OVER_GAME = "inset-x-4 md:right-auto md:left-rail md:w-100";

/**
 * The one floating control at the bottom of the site: the gallery's search on
 * /discover, and the game's address bar on the play page. It outlives the route
 * change between them, so it morphs from one to the other, and a cartridge
 * picked off the shelf goes into its slot before the game opens.
 */
export const SiteDock = () => {
  const navigate = useNavigate();
  const hidden = useGameChromeHidden();
  const { insertion, searchRef } = useInsertion();
  const { trigger } = useWebHaptics();
  const [surfaceRef, animateSurface] = useAnimate<HTMLDivElement>();
  const shelf = useSearch({ from: "/_site/discover", shouldThrow: false });
  const play = useSearch({ from: "/_site/", shouldThrow: false });
  const slug = insertion?.slug ?? play?.game;

  if (slug === undefined && shelf === undefined) {
    return null;
  }

  const game = featuredGames.find((item) => item.slug === slug);
  const query = shelf?.q ?? "";

  const filter = (change: { category?: GameCategory; q?: string }) => {
    void navigate({
      replace: true,
      search: (prev) => ({ ...prev, ...change }),
      to: "/discover",
    });
  };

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
            transition={{ layout: slug === undefined ? LEAVE_GAME : ENTER_GAME }}
            style={{ borderRadius: slug === undefined ? 18 : 22 }}
            className={cn(
              "nav-surface pointer-events-auto overflow-clip",
              AT_BOTTOM,
              slug === undefined ? "inset-x-4 mx-auto max-w-lg" : OVER_GAME,
            )}
          >
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={slug === undefined ? "search" : "url"}
                layout="position"
                {...BLUR_FADE}
              >
                {slug === undefined ? (
                  <SearchFace
                    inputRef={searchRef}
                    query={query}
                    category={shelf?.category}
                    resultCount={filterGames({ category: shelf?.category, query }).length}
                    onQueryChange={(value) => {
                      filter({ q: value === "" ? undefined : value });
                    }}
                    onCategoryChange={(value) => {
                      filter({ category: value });
                    }}
                    onClearQuery={() => {
                      filter({ q: undefined });

                      if (searchRef.current) {
                        searchRef.current.value = "";
                        searchRef.current.focus();
                      }
                    }}
                  />
                ) : (
                  <UrlFace slug={slug} on={insertion === null} slotted={game !== undefined} />
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
          <div className={cn("h-11 md:h-9", AT_BOTTOM, OVER_GAME)}>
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
