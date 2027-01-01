import { useNavigate, useSearch } from "@tanstack/react-router";
import { cn } from "cn";
import { AnimatePresence, motion, MotionConfig, useAnimate } from "motion/react";
import type { Transition, Variants } from "motion/react";
import { useWebHaptics } from "web-haptics/react";

import { gameFrame } from "#/components/canvas/game-frame.ts";
import { CartridgeBay } from "#/components/dock/cartridge-bay.tsx";
import { useDock } from "#/components/dock/dock-provider.tsx";
import type { Face } from "#/components/dock/use-dock-face.tsx";
import { FACES, useDockFace } from "#/components/dock/use-dock-face.tsx";
import { featuredGames } from "#/components/game/data.ts";
import { gameChromeMotion, useGameChromeHidden } from "#/components/game/game-chrome.tsx";
import { useReducedMotion } from "#/lib/reduced-motion.ts";

const AT_BOTTOM = "absolute inset-x-0 bottom-4 mx-auto";

const springOf = (face: Face) => ({
  layout: { bounce: FACES[face].bounce, duration: 0.8, type: "spring" as const },
});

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

interface RecessProps {
  open: boolean;
  transition: Transition;
}

const Recess = ({ open, transition }: RecessProps) => (
  <motion.div
    layout
    layoutAnchor={TOP_CENTRE}
    transition={transition}
    className={cn(
      "absolute inset-x-0 top-0 mx-auto h-1.25 w-39.5 rounded-b-xs border-b border-white/25 bg-black/80 transition-[clip-path] duration-200 ease-out",
      open ? "[clip-path:inset(0)]" : "[clip-path:inset(0_50%)]",
    )}
  />
);

/**
 * The one bar at the bottom of the site, which adapts to the page: `useDockFace`
 * says what it is there. It outlives every route change, so it morphs in place
 * from one face to the next. It closes to a slot on the way whenever a cartridge
 * goes in or comes out, and ducks out of sight while a game is played.
 *
 * Its frame is pinned to the window's bottom edge alone, and holds the safe area
 * itself: that is what lets a phone's browser carry it along while its own bars slide
 * away. Pinned to the top as well, it would wait for the scroll to end and then jump.
 */
export const SiteDock = () => {
  const navigate = useNavigate();
  const playing = useGameChromeHidden();
  const { homeRef, land, takeOff, trip } = useDock();
  const { trigger } = useWebHaptics();
  const still = useReducedMotion();
  const [surfaceRef, animateSurface] = useAnimate<HTMLDivElement>();
  const play = useSearch({ from: "/_site/", shouldThrow: false });
  const shown = useDockFace();

  if (shown === null) {
    return null;
  }

  const { away, content, face } = shown;
  const slug = trip?.slug ?? play?.game;
  const game = featuredGames.find((item) => item.slug === slug);
  const dropped = trip?.kind === "insertion" && trip.dropped === true;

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
        {...gameChromeMotion(playing || away === true)}
        layoutRoot
        layoutScroll
        className="@container pointer-events-none fixed inset-x-0 bottom-[env(safe-area-inset-bottom)] z-10"
      >
        <div ref={surfaceRef} className="absolute inset-0">
          <motion.div
            layout
            transition={springOf(face)}
            style={{ borderRadius: FACES[face].radius }}
            className={cn(
              "nav-surface pointer-events-auto flex items-end justify-center overflow-clip",
              AT_BOTTOM,
              FACES[face].size,
            )}
          >
            <Recess open={face === "slot"} transition={springOf(face)} />
            <AnimatePresence initial={false} custom={face}>
              {face !== "slot" && (
                <motion.div
                  key={face}
                  layout="position"
                  layoutAnchor={BOTTOM_CENTRE}
                  initial="blurred"
                  animate="sharp"
                  exit="left"
                  className={cn("absolute", FACES[face].size)}
                >
                  <motion.div variants={still ? FADE : FOCUS} style={{ originY: 1 }}>
                    {content}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          <div className={cn(AT_BOTTOM, FACES.slot.size)}>
            <AnimatePresence initial={false}>
              {game && !dropped && (
                <CartridgeBay
                  key={game.slug}
                  game={game}
                  trip={trip}
                  homeRef={homeRef}
                  onSeated={open}
                  onOut={takeOff}
                  onHome={land}
                />
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </MotionConfig>
  );
};
