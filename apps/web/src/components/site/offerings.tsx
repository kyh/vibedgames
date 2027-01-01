import { useReducer, useRef, useState } from "react";
import { motion, useInView } from "motion/react";

import { OfferingCard } from "#/components/site/offering-card.tsx";
import { dealt, deckReducer, layOf } from "#/components/site/offerings-deck.ts";
import { OFFERINGS } from "#/content/build.ts";

const SPRING = {
  damping: 14,
  mass: 1,
  stiffness: 110,
  type: "spring" as const,
};

const MOBILE_CARD_CQW = 55;
const MOBILE_CARD_ASPECT = 0.8;
const MOBILE_STEP_CQW = 23;

const MOBILE_POSITIONS = [
  { left: 2, rotate: -7 },
  { left: 42, rotate: 5 },
  { left: 8, rotate: 8 },
  { left: 40, rotate: -4 },
  { left: 0, rotate: -3 },
] as const;

const MOBILE_STACK_CQW =
  MOBILE_STEP_CQW * (MOBILE_POSITIONS.length - 1) + MOBILE_CARD_CQW / MOBILE_CARD_ASPECT;

/** The offerings as a hand of cards, for a wide screen: the one under the pointer stands out and the rest move aside. */
export const OfferingsHand = () => {
  const [{ active, returns }, pick] = useReducer(deckReducer, OFFERINGS.length, dealt);

  return (
    <div
      onMouseMove={({ clientX, currentTarget }) => {
        const { left, width } = currentTarget.getBoundingClientRect();
        const card = Math.floor(((clientX - left) / width) * OFFERINGS.length);

        pick(Math.min(OFFERINGS.length - 1, Math.max(0, card)));
      }}
      onMouseLeave={() => {
        pick(null);
      }}
      className="hidden items-center justify-center sm:flex"
    >
      {OFFERINGS.map((card, i) => {
        const lay = layOf(i, returns[i] ?? 0);
        const isActive = active === i;

        const cardTarget = isActive
          ? { rotate: 0, scale: 1.1, x: "0%", y: "0%" }
          : {
              rotate: lay.rotate,
              scale: 1,
              x: `${lay.x}%`,
              y: `${lay.y}%`,
            };

        const innerX = active === null || isActive ? "0%" : `${80 / (i - active)}%`;

        return (
          <motion.div
            key={card.index}
            animate={cardTarget}
            transition={SPRING}
            style={{ zIndex: card.zIndex }}
            className="relative aspect-[0.8] w-[min(16rem,20vw+3rem)] shrink-0 md:w-[min(16rem,20vw+2rem)] rounded-[0.6em] first:ml-0 [&:not(:first-child)]:-ml-20"
          >
            <motion.div
              animate={{ x: innerX }}
              transition={SPRING}
              style={{ backgroundColor: card.color }}
              className="size-full rounded-[0.6em] p-5 text-black shadow-paper"
            >
              <OfferingCard
                card={card}
                onActivate={() => {
                  pick(i);
                }}
              />
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
};

const mobileCardTarget = (isInView: boolean, isActive: boolean, rotate: number) => {
  if (!isInView) {
    return { opacity: 0, rotate: 0, scale: 0.9, y: 20 };
  }

  return isActive
    ? { opacity: 1, rotate: 0, scale: 1.15, y: 0 }
    : { opacity: 1, rotate, scale: 1, y: 0 };
};

/** The offerings as a loose pile, for a phone: a tapped card comes to the top. */
export const OfferingsPile = () => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { margin: "-100px", once: true });
  const [active, setActive] = useState<number | null>(null);

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- backdrop dismissal for a decorative deck; every card is a real button, and a container that took focus would only add a dead tab stop
    <div
      ref={ref}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setActive(null);
        }
      }}
      className="relative my-auto w-full"
      style={{ height: `${MOBILE_STACK_CQW}cqw` }}
    >
      {OFFERINGS.map((card, i) => {
        const p = MOBILE_POSITIONS[i] ?? { left: 0, rotate: 0 };
        const isActive = active === i;
        const activeP = active === null ? null : MOBILE_POSITIONS[active];

        let innerX = "0%";
        let innerY = "0%";

        if (activeP && active !== null && !isActive) {
          innerX = `${Math.sign(p.left - activeP.left) * 40}%`;
          innerY = `${Math.sign(i - active) * 40}%`;
        }

        const cardTarget = mobileCardTarget(isInView, isActive, p.rotate);

        const transition = {
          damping: 14,
          delay: isInView && active === null ? 0.05 * i : 0,
          stiffness: 90,
          type: "spring" as const,
        };

        return (
          <motion.div
            key={card.index}
            initial={{ opacity: 0, rotate: 0, scale: 0.9, y: 20 }}
            animate={cardTarget}
            transition={transition}
            style={{
              aspectRatio: MOBILE_CARD_ASPECT,
              left: `${p.left}%`,
              top: `${i * MOBILE_STEP_CQW}cqw`,
              transformOrigin: "center center",
              width: `${MOBILE_CARD_CQW}cqw`,
              zIndex: isActive ? 50 : card.zIndex,
            }}
            className="absolute rounded-xl"
          >
            <motion.div
              animate={{ x: innerX, y: innerY }}
              transition={SPRING}
              style={{ backgroundColor: card.color }}
              className="size-full rounded-xl p-4 text-black shadow-paper"
            >
              <OfferingCard
                card={card}
                onActivate={() => {
                  setActive(i);
                }}
              />
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
};
