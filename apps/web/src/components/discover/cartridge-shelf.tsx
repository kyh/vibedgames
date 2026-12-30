import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { preconnect, preload } from "react-dom";
import { useWebHaptics } from "web-haptics/react";

import { Cartridge } from "#/components/cartridge/cartridge.tsx";
import { useRestingCartridge } from "#/components/discover/use-resting-cartridge.ts";
import { useInsertion } from "#/components/dock/insertion.tsx";
import type { FeaturedGame } from "#/components/game/data.ts";
import { gameUrl } from "#/components/game/data.ts";

const EAGER_CARTRIDGES = 9;

const warmUp = ({ preview, previewPortrait, slug }: FeaturedGame) => {
  const portrait = window.matchMedia("(orientation: portrait)").matches;

  preload(portrait ? (previewPortrait ?? preview) : preview, { as: "image" });
  preconnect(gameUrl(slug));
};

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const TURNED = "[transform:translateX(--spacing(12))_rotateX(-13deg)_rotateY(22deg)]";

const FACING = "[transform:translateX(--spacing(3))_rotateX(-6deg)_rotateY(6deg)]";

const CARTRIDGE_HIDDEN = { opacity: 0, scale: 0.94 };

const CARTRIDGE_SHOWN = { opacity: 1, scale: 1 };

const CLIP_HIDDEN = { filter: "blur(12px)", opacity: 0, scale: 1.08 };

const CLIP_SHOWN = { filter: "blur(0px)", opacity: 1, scale: 1 };

const LabelClip = ({ src }: { src: string }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    video?.setAttribute("src", src);

    return () => {
      // WARNING: unmounting alone leaves a half-loaded clip downloading; only taking its source away stops it.
      video?.removeAttribute("src");
      video?.load();
    };
  }, [src]);

  return (
    <motion.video
      ref={ref}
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

const takeClip = (cartridge: HTMLElement) => {
  const video = cartridge.querySelector("video");

  if (video === null || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    return null;
  }

  const frame = document.createElement("canvas");
  frame.width = video.videoWidth;
  frame.height = video.videoHeight;
  frame.getContext("2d")?.drawImage(video, 0, 0);

  const { filter, opacity, transform } = getComputedStyle(video);

  return {
    frame,
    shown: { filter, opacity: Number(opacity), scale: new DOMMatrix(transform).a },
  };
};

interface ShelfCartridgeProps {
  game: FeaturedGame;
  eager: boolean;
  resting: boolean;
}

const ShelfCartridge = ({ game, eager, resting }: ShelfCartridgeProps) => {
  const placeRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { insert, insertion } = useInsertion();
  const { trigger } = useWebHaptics();
  const held = hovered || focused || resting;

  return (
    <Link
      aria-label={game.name}
      to="/"
      search={{ game: game.slug }}
      onClick={(event) => {
        const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

        if (opensElsewhere || placeRef.current === null || bodyRef.current === null) {
          return;
        }

        void trigger("selection");

        if (!prefersReducedMotion()) {
          event.preventDefault();
          insert({
            clip: takeClip(bodyRef.current),
            from: placeRef.current.getBoundingClientRect(),
            slug: game.slug,
            turned: getComputedStyle(bodyRef.current).transform,
          });
        }
      }}
      onPointerEnter={(event) => {
        warmUp(game);
        setHovered(event.pointerType === "mouse" && !prefersReducedMotion());
      }}
      onPointerLeave={() => {
        setHovered(false);
      }}
      onFocus={(event) => {
        warmUp(game);
        setFocused(event.currentTarget.matches(":focus-visible") && !prefersReducedMotion());
      }}
      onBlur={() => {
        setFocused(false);
      }}
      data-cartridge={game.slug}
      className={cn(
        "group/cartridge scroll-mt-24 scroll-mb-40 focus-visible:ring-offset-background block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4",
        insertion?.slug === game.slug && "invisible",
      )}
    >
      <span
        ref={placeRef}
        className="ease-smooth-out pointer-events-none block transition-transform duration-300 group-active/cartridge:scale-98 motion-safe:group-hover/cartridge:-translate-y-1.5"
      >
        <Cartridge
          game={game}
          eager={eager}
          lit={resting}
          bodyRef={bodyRef}
          bodyClassName={cn(
            "ease-smooth-out transition-transform duration-500",
            held ? FACING : TURNED,
          )}
        >
          <AnimatePresence>
            {held && game.clip !== undefined && <LabelClip key={game.clip} src={game.clip} />}
          </AnimatePresence>
        </Cartridge>
      </span>
    </Link>
  );
};

/**
 * One cartridge per game, three to a row at most. When the list changes,
 * cartridges that stay slide to their new place while the rest fade where they
 * are, so keep it mounted when nothing matches. While one flies to the dock the
 * others clear out of its way.
 *
 * They stand turned a little to one side. One turns to face the player, its
 * clip playing on the label, under the pointer or keyboard focus. Touch has neither,
 * so there it is the one the page has come to rest on.
 */
export const CartridgeShelf = ({ games }: { games: readonly FeaturedGame[] }) => {
  const listRef = useRef<HTMLUListElement>(null);
  const resting = useRestingCartridge(listRef);
  const inserting = useInsertion().insertion !== null;

  return (
    <ul
      ref={listRef}
      inert={inserting}
      className={cn(
        "relative grid mx-auto max-w-7xl gap-5 transition-opacity duration-500 ease-out sm:grid-cols-2 md:gap-x-6 md:gap-y-9 lg:grid-cols-3 starting:opacity-0",
        inserting && "opacity-0",
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {games.map((game, index) => (
          <motion.li
            key={game.slug}
            layout="position"
            initial={CARTRIDGE_HIDDEN}
            animate={CARTRIDGE_SHOWN}
            exit={{ ...CARTRIDGE_HIDDEN, transition: { duration: 0.2, ease: "easeOut" } }}
            transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
          >
            <ShelfCartridge
              game={game}
              eager={index < EAGER_CARTRIDGES}
              resting={resting === game.slug}
            />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
};
