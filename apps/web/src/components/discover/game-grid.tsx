import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useState } from "react";
import { preload } from "react-dom";
import { useWebHaptics } from "web-haptics/react";

import type { FeaturedGame } from "#/components/game/data.ts";
import { CATEGORY_LABELS, DEFAULT_GAME } from "#/components/game/data.ts";

const TALL_CARDS = new Set(["bonk-derby", "flappy-dragons", "pacman", "starfall"]);

const EAGER_CARDS = 6;

const preloadFullPageCover = ({ preview, previewPortrait }: FeaturedGame) => {
  const portrait = window.matchMedia("(orientation: portrait)").matches;

  preload(portrait ? (previewPortrait ?? preview) : preview, { as: "image" });
};

const CardClip = ({ src }: { src: string }) => {
  const [playing, setPlaying] = useState(false);

  return (
    <video
      src={src}
      autoPlay
      loop
      muted
      playsInline
      aria-hidden
      onPlaying={() => {
        setPlaying(true);
      }}
      className={cn(
        "absolute inset-0 size-full object-cover transition-opacity duration-200",
        playing ? "opacity-100" : "opacity-0",
      )}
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
  const tall = TALL_CARDS.has(game.slug) && game.previewPortrait !== undefined;
  const [hovered, setHovered] = useState(false);

  return (
    <li className={cn("p-1 md:p-1.5", tall ? "row-span-26" : "row-span-9")}>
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
        style={{ viewTransitionName: morphs ? "game-cover" : undefined }}
        className="group bg-muted relative block size-full overflow-clip rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white md:rounded-xl"
      >
        <img
          src={tall ? game.previewPortrait : game.preview}
          alt={game.name}
          loading={eager ? "eager" : "lazy"}
          draggable={false}
          className="absolute inset-0 size-full object-cover"
        />
        {hovered && game.clip !== undefined && <CardClip src={game.clip} />}
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 flex items-baseline justify-between gap-3 bg-linear-to-t from-black/80 to-transparent px-4 pt-10 pb-3 text-sm text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <span className="truncate font-medium">{game.name}</span>
          <span className="shrink-0 text-white/70">{CATEGORY_LABELS[game.category]}</span>
        </span>
      </Link>
    </li>
  );
};

/**
 * Masonry without measuring: rows are a sixteenth of a column wide, each card
 * spans as many as its cover's shape needs, and grid auto-placement drops the
 * next card under the shortest column. Reading and tab order stay the list's.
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
      <ul className="grid auto-rows-[calc(100cqw/var(--columns)/16)] grid-cols-[repeat(var(--columns),minmax(0,1fr))] [--columns:2] lg:[--columns:3] xl:[--columns:4]">
        {games.map((game, index) => (
          <GameCard
            key={game.slug}
            game={game}
            eager={index < EAGER_CARDS}
            morphs={game.slug === openedSlug}
            onOpen={() => {
              setOpenedSlug(game.slug);
              void trigger("selection");
            }}
          />
        ))}
      </ul>
    </div>
  );
};
