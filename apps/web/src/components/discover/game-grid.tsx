import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { preload } from "react-dom";
import { useWebHaptics } from "web-haptics/react";

import type { FeaturedGame } from "#/components/game/data.ts";
import { CATEGORY_LABELS, coverLayout, DEFAULT_GAME } from "#/components/game/data.ts";

const TALL_CARDS = new Set(["bonk-derby", "flappy-dragons", "pacman", "starfall"]);

const isTall = (game: FeaturedGame) =>
  TALL_CARDS.has(game.slug) && game.previewPortrait !== undefined;

const EAGER_CARDS = 6;

const preloadFullPageCover = ({ preview, previewPortrait }: FeaturedGame) => {
  const portrait = window.matchMedia("(orientation: portrait)").matches;

  preload(portrait ? (previewPortrait ?? preview) : preview, { as: "image" });
};

const CARD_HIDDEN = { opacity: 0, scale: 0.94 };

const CARD_SHOWN = { opacity: 1, scale: 1 };

const CLIP_HIDDEN = { filter: "blur(12px)", opacity: 0, scale: 1.08 };

const CLIP_SHOWN = { filter: "blur(0px)", opacity: 1, scale: 1 };

const CardClip = ({ src }: { src: string }) => {
  const [playing, setPlaying] = useState(false);

  return (
    <motion.video
      src={src}
      autoPlay
      loop
      muted
      playsInline
      aria-hidden
      onPlaying={() => {
        setPlaying(true);
      }}
      initial={CLIP_HIDDEN}
      animate={playing ? CLIP_SHOWN : CLIP_HIDDEN}
      exit={{ ...CLIP_HIDDEN, transition: { duration: 0.25, ease: "easeOut" } }}
      transition={{ delay: 0.08, duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
      className="absolute inset-0 size-full object-cover"
    />
  );
};

interface GameCardProps {
  game: FeaturedGame;
  eager: boolean;
  morphs: boolean;
  onOpen: () => void;
}

const GameCard = ({ game, eager, morphs, onOpen }: GameCardProps) => {
  const [hovered, setHovered] = useState(false);

  return (
    <Link
      to="/"
      search={{ game: game.slug }}
      viewTransition
      onClick={onOpen}
      onPointerEnter={(event) => {
        preloadFullPageCover(game);
        setHovered(
          event.pointerType === "mouse" &&
            !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        );
      }}
      onPointerLeave={() => {
        setHovered(false);
      }}
      onFocus={() => {
        preloadFullPageCover(game);
      }}
      style={morphs ? coverLayout(game.slug).transition : undefined}
      className="group bg-muted relative block size-full overflow-clip rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white md:rounded-xl"
    >
      <img
        src={isTall(game) ? game.previewPortrait : game.preview}
        alt={game.name}
        loading={eager ? "eager" : "lazy"}
        draggable={false}
        className="absolute inset-0 size-full object-cover"
      />
      <AnimatePresence>
        {hovered && game.clip !== undefined && <CardClip key={game.clip} src={game.clip} />}
      </AnimatePresence>
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 flex items-baseline justify-between gap-3 bg-linear-to-t from-black/80 to-transparent px-4 pt-10 pb-3 text-sm text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        <span className="truncate font-medium">{game.name}</span>
        <span className="shrink-0 text-white/70">{CATEGORY_LABELS[game.category]}</span>
      </span>
    </Link>
  );
};

/**
 * Masonry without measuring: rows are a sixteenth of a column wide, each card
 * spans as many as its cover's shape needs, and grid auto-placement drops the
 * next card under the shortest column. Reading and tab order stay the list's.
 * When the list changes, cards that stay slide to their new place while the
 * rest fade where they are, so keep it mounted when nothing matches.
 */
export const GameGrid = ({
  games,
  activeSlug = DEFAULT_GAME,
}: {
  games: readonly FeaturedGame[];
  activeSlug?: string;
}) => {
  const [openedSlug, setOpenedSlug] = useState(activeSlug);
  const { trigger } = useWebHaptics();

  return (
    <div className="@container">
      <ul className="relative grid auto-rows-[calc(100cqw/var(--columns)/16)] grid-cols-[repeat(var(--columns),minmax(0,1fr))] [--columns:2] lg:[--columns:3] xl:[--columns:4]">
        <AnimatePresence initial={false} mode="popLayout">
          {games.map((game, index) => (
            <motion.li
              key={game.slug}
              layout="position"
              initial={CARD_HIDDEN}
              animate={CARD_SHOWN}
              exit={{ ...CARD_HIDDEN, transition: { duration: 0.2, ease: "easeOut" } }}
              transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
              className={cn("p-1 md:p-[5px]", isTall(game) ? "row-span-26" : "row-span-9")}
            >
              <GameCard
                game={game}
                eager={index < EAGER_CARDS}
                morphs={game.slug === openedSlug}
                onOpen={() => {
                  setOpenedSlug(game.slug);
                  void trigger("selection");
                }}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
};
