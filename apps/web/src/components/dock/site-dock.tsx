import { useNavigate, useSearch } from "@tanstack/react-router";
import { cn } from "cn";
import { AnimatePresence, motion, MotionConfig, useAnimate, useReducedMotion } from "motion/react";
import type { Transition, Variants } from "motion/react";
import { useWebHaptics } from "web-haptics/react";

import { CartridgeBay } from "#/components/dock/cartridge-bay.tsx";
import { useInsertion } from "#/components/dock/insertion.tsx";
import { SearchFace } from "#/components/dock/search-face.tsx";
import { gameFrame, UrlFace } from "#/components/dock/url-face.tsx";
import { featuredGames } from "#/components/game/data.ts";
import { gameChromeMotion, useGameChromeHidden } from "#/components/game/game-chrome.tsx";

const AT_BOTTOM = "absolute inset-x-0 mx-auto bottom-[calc(1rem+env(safe-area-inset-bottom))]";

const SIZE = {
  search: "h-23 w-[min(32rem,calc(100cqw-2rem))]",
  slot: "h-11 w-56 md:h-9",
  url: "h-11 w-[calc(100cqw-2rem)] md:h-9 md:w-100",
};

type Face = keyof typeof SIZE;

const SPRING = { bounce: 0.4, duration: 0.8, type: "spring" } as const;

const MORPH = {
  search: { layout: SPRING },
  slot: { layout: { ...SPRING, bounce: 0.35 } },
  url: { layout: SPRING },
};

const TOP_CENTRE = { x: 0.5, y: 0 };

const BOTTOM_CENTRE = { x: 0.5, y: 1 };

const FOCUS: Variants = {
  blurred: { filter: "blur(5px)", opacity: 0, scale: 0.9 },
  left: (next: Face) => ({
    filter: "blur(5px)",
    opacity: 0,
    ...(next === "search" ? { scale: 1.4, y: -7.5 } : { scale: 0.7, y: 7.5 }),
  }),
  sharp: {
    filter: "blur(0px)",
    opacity: 1,
    scale: 1,
    transition: { delay: 0.05 },
    transitionEnd: { filter: "none" },
    y: 0,
  },
};

const FADE: Variants = {
  blurred: { opacity: 0 },
  left: { opacity: 0 },
  sharp: { opacity: 1 },
};

const restingFace = (slug: string | undefined) => (slug === undefined ? "search" : "url");

const MOUTH = {
  search: "[clip-path:inset(0_50%)]",
  slot: "[clip-path:inset(0)]",
  url: "[clip-path:inset(0_13px_0_16px)]",
};

interface RecessProps {
  mouth: keyof typeof MOUTH;
  transition: Transition;
}

const Recess = ({ mouth, transition }: RecessProps) => (
  <motion.div
    layout
    layoutAnchor={TOP_CENTRE}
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
  const still = useReducedMotion() === true;
  const [surfaceRef, animateSurface] = useAnimate<HTMLDivElement>();
  const shelf = useSearch({ from: "/_site/discover", shouldThrow: false });
  const play = useSearch({ from: "/_site/", shouldThrow: false });
  const slug = insertion?.slug ?? play?.game;

  if (slug === undefined && shelf === undefined) {
    return null;
  }

  const game = featuredGames.find((item) => item.slug === slug);
  const face = insertion === null ? restingFace(slug) : "slot";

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
        className="@container pointer-events-none fixed inset-0 z-10"
      >
        <div ref={surfaceRef} className="absolute inset-0">
          <motion.div
            layout
            transition={MORPH[face]}
            style={{ borderRadius: face === "search" ? 18 : 22 }}
            className={cn(
              "nav-surface pointer-events-auto flex items-end justify-center overflow-clip",
              AT_BOTTOM,
              SIZE[face],
            )}
          >
            <Recess mouth={game === undefined ? "search" : face} transition={MORPH[face]} />
            <AnimatePresence initial={false} custom={face}>
              {face !== "slot" && (
                <motion.div
                  key={face}
                  layout="position"
                  layoutAnchor={BOTTOM_CENTRE}
                  initial="blurred"
                  animate="sharp"
                  exit="left"
                  className={cn("absolute", SIZE[face])}
                >
                  <motion.div variants={still ? FADE : FOCUS} style={{ originY: 1 }}>
                    {face === "search" ? (
                      <SearchFace query={shelf?.q ?? ""} category={shelf?.category} />
                    ) : (
                      slug !== undefined && <UrlFace slug={slug} />
                    )}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          <div className={cn(AT_BOTTOM, SIZE.slot)}>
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
