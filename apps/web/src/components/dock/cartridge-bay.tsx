import { cn } from "cn";
import { motion, useAnimate, useIsPresent } from "motion/react";
import { useEffectEvent, useLayoutEffect, useRef } from "react";

import { EASE_OUT } from "@repo/ui/lib/motion";

import { Cartridge, CARTRIDGE } from "#/components/cartridge/cartridge.tsx";
import type { ClipOnLabel, Insertion } from "#/components/dock/insertion.tsx";
import type { FeaturedGame } from "#/components/game/data.ts";

const SEATED_SCALE = 0.44;
const SEATED_HEIGHT = CARTRIDGE.height * SEATED_SCALE;
const SHOWING = 13;
const CLEARANCE = 10;
const LIFT = 14;

const CENTRED = {
  ...CARTRIDGE,
  marginLeft: -CARTRIDGE.width / 2,
  marginTop: -CARTRIDGE.height / 2,
};

const drop = (y: number, scale: number) => `translateY(${y}px) scale(${scale})`;

const SEATED = drop(SEATED_HEIGHT / 2 - SHOWING, SEATED_SCALE);
const POISED = drop(-SEATED_HEIGHT / 2 - CLEARANCE, SEATED_SCALE);

const FACE_ON = "translateX(0px) rotateX(0deg) rotateY(0deg)";

const FLY = { duration: 0.4, ease: [0.45, 0.05, 0.15, 1] } as const;
const PUSH = { duration: 0.14, ease: [0.5, 0, 0.9, 0.6] } as const;

const SUNK = { transform: `translateY(${SHOWING + 2}px)` };

const RAISED = { opacity: 1, transform: "translateY(0px)" };

const RAISE = { delay: 0.34, duration: 0.24, ease: EASE_OUT, opacity: { duration: 0 } };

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

interface CartridgeBayProps {
  game: FeaturedGame;
  insertion: Insertion | null;
  onSeated: () => void;
}

/**
 * The slot in the dock's top edge and the cartridge in it. The zero-height box
 * is the slot's front lip: clipping below it is what makes the cartridge go in
 * rather than behind. A cartridge that starts lower than the lip flies unclipped.
 *
 * Sideways, downwards and the turn to face the slot run on separate elements so
 * each keeps its own easing, which bends the path, and all animate `transform` alone, off the main thread.
 *
 * With nothing to insert, the cartridge comes up out of the slot once the dock
 * has settled under it, and sinks back before the dock leaves. Dropped on the way, it fades where it is.
 */
export const CartridgeBay = ({ game, insertion, onSeated }: CartridgeBayProps) => {
  const present = useIsPresent();
  const lipRef = useRef<HTMLDivElement>(null);
  const [slideRef, animateSlide] = useAnimate<HTMLDivElement>();
  const [bodyRef, animateBody] = useAnimate<HTMLSpanElement>();
  const [dropRef, animateDrop] = useAnimate<HTMLDivElement>();
  const seated = useEffectEvent(onSeated);
  const flying = insertion !== null && "will-change-transform";

  useLayoutEffect(() => {
    let cancelled = false;

    const fly = async (lip: HTMLDivElement, { from, turned }: Insertion) => {
      const slot = lip.getBoundingClientRect();
      const x = from.left + from.width / 2 - (slot.left + slot.width / 2);
      const y = from.top + from.height / 2 - slot.top;
      const scale = from.width / CARTRIDGE.width;
      const picked = `translateX(${x}px)`;
      const pose = new DOMMatrix(turned);
      pose.m41 /= scale;

      lip.style.clipPath = "none";
      slideRef.current.style.transform = picked;
      dropRef.current.style.transform = drop(y, scale);
      bodyRef.current.style.transform = String(pose);

      await Promise.all([
        animateSlide(slideRef.current, { transform: [picked, "translateX(0px)"] }, FLY),
        animateDrop(
          dropRef.current,
          { transform: [drop(y, scale), drop(y - LIFT, scale * 1.03), POISED] },
          { duration: FLY.duration, ease: ["easeOut", FLY.ease], times: [0, 0.22, 1] },
        ),
        animateBody(bodyRef.current, { transform: [String(pose), FACE_ON] }, FLY),
      ]);

      if (!cancelled) {
        lip.style.clipPath = "";
        await animateDrop(dropRef.current, { transform: [POISED, SEATED] }, PUSH);
      }

      if (!cancelled) {
        seated();
      }
    };

    if (present && insertion !== null && lipRef.current !== null) {
      void fly(lipRef.current, insertion);
    }

    return () => {
      cancelled = true;
    };
  }, [animateBody, animateDrop, animateSlide, bodyRef, dropRef, insertion, present, slideRef]);

  return (
    <div
      ref={lipRef}
      aria-hidden
      data-seated={insertion === null ? "" : undefined}
      className="clip-below absolute inset-x-0 top-1.25 h-0"
    >
      <motion.div
        initial={insertion === null ? SUNK : false}
        animate={{ ...RAISED, transition: RAISE }}
        exit={{ ...(insertion === null ? SUNK : { opacity: 0 }), transition: LEAVE }}
      >
        <div ref={slideRef} className={cn("absolute left-1/2", flying)}>
          <div
            ref={dropRef}
            style={{ ...CENTRED, transform: SEATED }}
            className={cn("absolute top-0 left-0", flying)}
          >
            <Cartridge game={game} bodyRef={bodyRef} eager lit={insertion !== null}>
              {insertion?.clip && <LabelStill clip={insertion.clip} />}
            </Cartridge>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
