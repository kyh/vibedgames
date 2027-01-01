import { cn } from "cn";
import type { AnimationPlaybackControls } from "motion/react";
import { animate, motion, useAnimate, usePresence } from "motion/react";
import { useEffectEvent, useLayoutEffect, useRef } from "react";

import { CARTRIDGE, FeaturedCartridge } from "#/components/cartridge/cartridge.tsx";
import type { ClipOnLabel, Trip } from "#/components/dock/cartridge-trip.tsx";
import type { FeaturedGame } from "#/components/game/data.ts";

const SLOT_SCALE = 0.44;
const SLOT_HEIGHT = CARTRIDGE.height * SLOT_SCALE;
const CLEARANCE = 10;
const LIFT = 14;

const CENTRED = {
  ...CARTRIDGE,
  marginLeft: -CARTRIDGE.width / 2,
  marginTop: -CARTRIDGE.height / 2,
};

const slide = (x: number) => `translateX(${x}px)`;

const drop = (y: number, scale: number) => `translateY(${y}px) scale(${scale})`;

const SEATED = drop(SLOT_HEIGHT / 2 + 2, SLOT_SCALE);
const POISED = drop(-SLOT_HEIGHT / 2 - CLEARANCE, SLOT_SCALE);

const FLY_IN = { duration: 0.38, ease: [0.45, 0.05, 0.3, 1] } as const;
const PUSH = { duration: 0.17, ease: [0.4, 0.2, 0.9, 0.6] } as const;
const RISE = { delay: 0.06, duration: 0.2, ease: [0.25, 0.5, 0.75, 0.9] } as const;
const FLY_HOME = { duration: 0.4, ease: [0.3, 0.15, 0.15, 1] } as const;
const LEAVE = { duration: 0.12, ease: "easeOut" } as const;

const LabelStill = ({ clip: { frame, shown } }: { clip: ClipOnLabel }) => (
  <motion.canvas
    ref={(canvas) => {
      canvas?.getContext("2d")?.drawImage(frame, 0, 0);
    }}
    initial={shown}
    animate={{ filter: "blur(0px)", opacity: 1, scale: 1 }}
    transition={{ duration: 0.25, ease: "easeOut" }}
    width={frame.width}
    height={frame.height}
    className="absolute inset-0 size-full object-cover"
  />
);

const slotAt = (lip: HTMLElement) => {
  let x = lip.offsetWidth / 2;
  let y = 0;

  for (let box: Element | null = lip; box instanceof HTMLElement; box = box.offsetParent) {
    x += box.offsetLeft;
    y += box.offsetTop;
  }

  return { x, y };
};

const fromSlot = (lip: HTMLElement, { left, top, width, height }: DOMRect) => {
  const slot = slotAt(lip);

  return {
    scale: width / CARTRIDGE.width,
    x: left + width / 2 - slot.x,
    y: top + height / 2 - slot.y,
  };
};

const poseOf = (element: HTMLElement) => new DOMMatrix(getComputedStyle(element).transform);

const takeInScroll = (slot: HTMLElement, cartridge: HTMLElement) => {
  const { a: scale, f: y } = poseOf(cartridge);
  const scrolled = poseOf(slot).f;

  slot.style.transform = "";

  return drop(y + scrolled, scale);
};

type Position = "shelf" | "air" | "lip" | "slot" | "home";

const whereabouts = (trip: Trip | null) => {
  if (trip?.kind !== "ejection") {
    return "slot";
  }

  return trip.stage === "leaving" ? "lip" : "home";
};

interface CartridgeBayProps {
  game: FeaturedGame;
  trip: Trip | null;
  homeRef: React.RefObject<HTMLElement | null>;
  onSeated: () => void;
  onOut: () => void;
  onHome: () => void;
}

/**
 * The slot in the dock's top edge and the cartridge that goes in and out of it.
 * The zero-height box is the slot's front lip: clipping below it is what makes
 * the cartridge go in rather than behind, all the way, so one that is seated is
 * out of sight. A cartridge clear of the slot flies unclipped, since the shelf
 * can be lower than the lip.
 *
 * Sideways and downwards run on separate elements so each keeps its own easing,
 * which bends the path, and both animate `transform` alone, off the main thread.
 * The slot is found by layout offsets, which ignore a dock still sliding into view.
 * A trip that changes direction carries on from wherever the cartridge has got to.
 */
export const CartridgeBay = ({
  game,
  trip,
  homeRef,
  onSeated,
  onOut,
  onHome,
}: CartridgeBayProps) => {
  const [present, remove] = usePresence();
  const insertion = trip?.kind === "insertion" ? trip : null;
  const lipRef = useRef<HTMLDivElement>(null);
  const [slideRef, animateSlide] = useAnimate<HTMLDivElement>();
  const [dropRef, animateDrop] = useAnimate<HTMLDivElement>();
  const origin = insertion ? "shelf" : "slot";
  const first = useRef<Position>(origin);
  const position = useRef<Position>(origin);
  const rising = useRef<Promise<unknown>>(null);
  const seated = useEffectEvent(onSeated);
  const out = useEffectEvent(onOut);
  const home = useEffectEvent(onHome);
  const bound = whereabouts(trip);
  const flying = trip !== null && "will-change-transform";

  useLayoutEffect(
    () => () => {
      position.current = first.current;
      rising.current = null;
    },
    [],
  );

  useLayoutEffect(() => {
    const lip = lipRef.current;

    let fade: AnimationPlaybackControls | undefined;

    if (!present && lip !== null) {
      if (position.current === "home") {
        lip.style.opacity = "0";
        queueMicrotask(remove);
      } else {
        fade = animate(lip, { opacity: 0 }, { ...LEAVE, onComplete: remove });
      }
    }

    return () => {
      fade?.stop();
      lip?.style.removeProperty("opacity");
    };
  }, [present, remove]);

  useLayoutEffect(() => {
    const lip = lipRef.current;
    const flight = new AbortController();
    const { signal } = flight;

    const goIn = async (slot: HTMLElement) => {
      rising.current = null;

      if (position.current === "shelf" && insertion) {
        const { scale, x, y } = fromSlot(slot, insertion.from);

        position.current = "air";
        slot.style.clipPath = "none";
        slideRef.current.style.transform = slide(x);
        dropRef.current.style.transform = drop(y, scale);

        await Promise.all([
          animateSlide(slideRef.current, { transform: [slide(x), slide(0)] }, FLY_IN),
          animateDrop(
            dropRef.current,
            { transform: [drop(y, scale), drop(y - LIFT, scale * 1.03), POISED] },
            { ...FLY_IN, ease: ["easeOut", FLY_IN.ease], times: [0, 0.22, 1] },
          ),
        ]);
      } else if (position.current === "air") {
        await Promise.all([
          animateSlide(slideRef.current, { transform: slide(0) }, FLY_IN),
          animateDrop(
            dropRef.current,
            { transform: [takeInScroll(slot, dropRef.current), POISED] },
            FLY_IN,
          ),
        ]);
      }

      if (signal.aborted) {
        return;
      }

      position.current = "lip";
      slot.style.clipPath = "";
      await animateDrop(dropRef.current, { transform: SEATED }, PUSH);

      if (!signal.aborted) {
        position.current = "slot";
        seated();
      }
    };

    const lift = async () => {
      const start = position.current === "slot" ? [SEATED, POISED] : POISED;

      position.current = "lip";
      await animateDrop(dropRef.current, { transform: start }, RISE);
    };

    const goHome = async (slot: HTMLElement) => {
      if (position.current !== "air") {
        rising.current ??= lift();
        await rising.current;
      }

      if (signal.aborted) {
        return;
      }

      position.current = "air";
      rising.current = null;
      slot.style.clipPath = "none";
      out();

      const from = takeInScroll(slot, dropRef.current);

      if (homeRef.current !== null) {
        const { scale, x, y } = fromSlot(slot, homeRef.current.getBoundingClientRect());
        const { innerWidth, scrollY } = window;
        const { y: lipY } = slotAt(slot);

        const follow = () => {
          slot.style.transform = `translateY(${scrollY - window.scrollY + lipY - slotAt(slot).y}px)`;
        };

        window.addEventListener("scroll", follow, { passive: true, signal });
        window.addEventListener(
          "resize",
          () => {
            if (window.innerWidth === innerWidth) {
              follow();
            } else {
              home();
            }
          },
          { signal },
        );

        await Promise.all([
          animateSlide(slideRef.current, { transform: slide(x) }, FLY_HOME),
          animateDrop(
            dropRef.current,
            { transform: [from, drop(y - LIFT, scale * 1.03), drop(y, scale)] },
            { ...FLY_HOME, ease: [FLY_HOME.ease, "easeInOut"], times: [0, 0.78, 1] },
          ),
        ]);
      }

      if (!signal.aborted) {
        position.current = "home";
        home();
      }
    };

    if (present && lip !== null) {
      if (bound === "home") {
        void goHome(lip);
      } else if (bound === "lip") {
        rising.current ??= lift();
      } else if (position.current !== "slot") {
        void goIn(lip);
      }
    }

    return () => {
      flight.abort();
    };
  }, [animateDrop, animateSlide, bound, dropRef, homeRef, insertion, present, slideRef]);

  return (
    <div ref={lipRef} aria-hidden className="clip-below absolute inset-x-0 top-1.25 h-0">
      <div ref={slideRef} className={cn("absolute left-1/2", flying)}>
        <div
          ref={dropRef}
          style={{ ...CENTRED, transform: SEATED }}
          className={cn("absolute top-0 left-0", flying)}
        >
          <FeaturedCartridge game={game} eager lit={insertion !== null}>
            {insertion?.clip && <LabelStill clip={insertion.clip} />}
          </FeaturedCartridge>
        </div>
      </div>
    </div>
  );
};
