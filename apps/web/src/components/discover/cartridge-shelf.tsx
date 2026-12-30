import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { preconnect, preload } from "react-dom";
import { useWebHaptics } from "web-haptics/react";

import { EASE_OUT } from "@repo/ui/lib/motion";

import { Cartridge } from "#/components/cartridge/cartridge.tsx";
import { useRestingCartridge } from "#/components/discover/use-resting-cartridge.ts";
import { prefersReducedMotion, useTrip } from "#/components/dock/cartridge-trip.tsx";
import type { FeaturedGame } from "#/components/game/data.ts";
import { CATEGORY_LABELS, gameUrl } from "#/components/game/data.ts";
import { pageScroller } from "#/lib/page-scroller.ts";

const EAGER_CARTRIDGES = 9;

const warmUp = ({ preview, previewPortrait, slug }: FeaturedGame) => {
  const portrait = window.matchMedia("(orientation: portrait)").matches;

  preload(portrait ? (previewPortrait ?? preview) : preview, { as: "image" });
  preconnect(gameUrl(slug));
};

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
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { homeRef, insert, trip } = useTrip();
  const { trigger } = useWebHaptics();
  const away = trip?.slug === game.slug;
  const held = hovered || focused || resting;

  return (
    <Link
      ref={away ? homeRef : undefined}
      aria-label={`${game.name}, ${CATEGORY_LABELS[game.category]}`}
      to="/"
      search={{ game: game.slug }}
      onClick={(event) => {
        const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

        if (opensElsewhere || placeRef.current === null) {
          return;
        }

        void trigger("selection");

        if (!prefersReducedMotion()) {
          event.preventDefault();
          insert({
            clip: takeClip(placeRef.current),
            from: placeRef.current.getBoundingClientRect(),
            slug: game.slug,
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
      className="group/cartridge scroll-mt-24 scroll-mb-40 focus-visible:ring-offset-background block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4"
    >
      <span
        ref={placeRef}
        className={cn(
          "ease-smooth-out pointer-events-none block transition-transform duration-300 group-active/cartridge:scale-98",
          away ? "opacity-0" : "motion-safe:group-hover/cartridge:-translate-y-1.5",
        )}
      >
        <Cartridge game={game} eager={eager} lit={resting}>
          <AnimatePresence>
            {held && game.clip !== undefined && <LabelClip key={game.clip} src={game.clip} />}
          </AnimatePresence>
        </Cartridge>
      </span>
    </Link>
  );
};

const GATHER = { distance: 48, fade: 200, from: 60, slide: 450, spread: 140 };

const centreOf = ({ left, top, width, height }: DOMRect) => ({
  x: left + width / 2,
  y: top + height / 2,
});

const gatherAround = (home: HTMLElement, list: HTMLElement) => {
  const hub = centreOf(home.getBoundingClientRect());

  const others = Array.from(list.querySelectorAll("[data-cartridge]"), (cartridge) => {
    const box = cartridge.getBoundingClientRect();
    const { x, y } = centreOf(box);

    return {
      cartridge,
      distance: Math.hypot(x - hub.x, y - hub.y),
      inView: box.bottom > 0 && box.top < window.innerHeight,
      x: x - hub.x,
      y: y - hub.y,
    };
  }).filter(({ cartridge, inView }) => cartridge !== home && inView);

  const distances = others.map(({ distance }) => distance);
  const nearest = Math.min(...distances);
  const reach = Math.max(...distances) - nearest || 1;

  for (const { cartridge, distance, x, y } of others) {
    const out = GATHER.distance / distance;
    const delay = GATHER.from + (GATHER.spread * (distance - nearest)) / reach;

    cartridge.animate([{ opacity: 0 }, {}], {
      delay,
      duration: GATHER.fade,
      easing: "ease-out",
      fill: "backwards",
    });
    cartridge.animate([{ transform: `translate(${x * out}px, ${y * out}px)` }, {}], {
      delay,
      duration: GATHER.slide,
      easing: `cubic-bezier(${EASE_OUT.join(",")})`,
      fill: "backwards",
    });
  }
};

/**
 * One cartridge per game, three to a row at most. When the list changes,
 * cartridges that stay slide to their new place while the rest fade where they
 * are, so keep it mounted when nothing matches. While one flies to the dock the
 * others clear out of its way. When one comes back they slide in towards it,
 * nearest first, to close around it as it lands.
 *
 * The clip plays on the label of the one under the pointer or keyboard focus.
 * Touch has neither, so there it is the one the page has come to rest on.
 */
export const CartridgeShelf = ({ games }: { games: readonly FeaturedGame[] }) => {
  const listRef = useRef<HTMLUListElement>(null);
  const resting = useRestingCartridge(listRef);
  const { homeRef, trip } = useTrip();
  const flyingHome = trip?.kind === "ejection" && trip.stage === "flying";
  const cleared = trip !== null && !flyingHome;
  const gathers = trip?.kind === "ejection" && trip.from === "game";

  useLayoutEffect(() => {
    if (!flyingHome || homeRef.current === null || listRef.current === null) {
      return;
    }

    if (gathers) {
      gatherAround(homeRef.current, listRef.current);
    }

    if (document.activeElement === pageScroller()) {
      homeRef.current.focus({ preventScroll: true });
    }
  }, [flyingHome, gathers, homeRef]);

  return (
    <ul
      ref={listRef}
      inert={cleared}
      className={cn(
        "relative grid mx-auto max-w-7xl gap-5 sm:grid-cols-2 md:gap-x-6 md:gap-y-9 lg:grid-cols-3",
        !gathers && "transition-opacity duration-500 ease-out starting:opacity-0",
        cleared && "opacity-0",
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
