import { useEffectEvent, useLayoutEffect, useRef } from "react";
import type { MotionValue } from "motion/react";
import { animate, useMotionValue, usePresence, useTransform } from "motion/react";

import { useReducedMotion } from "#/lib/reduced-motion.ts";

const SPRING = { bounce: 0.15, duration: 0.45, type: "spring" } as const;

const NOWHERE = { fade: 1, scale: 0.96, x: 0, y: 16 };

const RADIUS = 10;

/** A reference's place in the grid, found by the id its card is marked with. */
export const cardOf = (feed: HTMLElement | null, id: string) =>
  feed?.querySelector<HTMLElement>(`[data-reference="${CSS.escape(id)}"]`) ?? null;

const placeWithFeedHome = (feed: HTMLElement, card: HTMLElement) => {
  const { height, top, width, left } = card.getBoundingClientRect();

  const across =
    feed.getBoundingClientRect().left - (feed.offsetParent?.getBoundingClientRect().left ?? 0);

  return new DOMRect(left - across, top, width, height);
};

const holdPage = () => {
  const { clientWidth, style } = document.documentElement;
  style.paddingRight = `${window.innerWidth - clientWidth}px`;
  style.overflow = "hidden";
};

const releasePage = () => {
  const { style } = document.documentElement;
  style.paddingRight = "";
  style.overflow = "";
};

const originOf = (feed: HTMLElement | null, card: HTMLElement | null, slot: HTMLElement | null) => {
  if (!feed || !card || !slot) {
    return NOWHERE;
  }

  const home = placeWithFeedHome(feed, card);
  const stage = slot.getBoundingClientRect();

  return {
    fade: 0,
    scale: home.width / stage.width,
    x: home.left - stage.left,
    y: home.top - stage.top,
  };
};

interface Flight {
  feedRef: React.RefObject<HTMLElement | null>;
  id: string;
  onLanding: () => void;
  /** 0 with the grid in place, 1 with the reference on its stage: everything that moves reads it. */
  progress: MotionValue<number>;
}

/**
 * Carries a reference from its card in the grid to its stage and back. The one
 * spring drives the recording, the panel and the feed, so a flight turned round
 * half way carries on from where it was. A reference with no card in the grid,
 * as on a page opened by its address, fades instead. Going from one reference to
 * the next cuts straight to it.
 */
export const useFlight = ({ feedRef, id, onLanding, progress }: Flight) => {
  const [isPresent, remove] = usePresence();
  const still = useReducedMotion();
  const slotRef = useRef<HTMLDivElement>(null);
  const heading = useRef<{ id: string; to: 0 | 1 }>(null);
  const fade = useMotionValue(0);
  const fromScale = useMotionValue(1);
  const fromX = useMotionValue(0);
  const fromY = useMotionValue(0);
  const scale = useTransform(() => 1 + (1 - progress.get()) * (fromScale.get() - 1));

  const aimAt = (card: HTMLElement | null) => {
    const origin = originOf(feedRef.current, card, slotRef.current);
    fade.set(origin.fade);
    fromScale.set(origin.scale);
    fromX.set(origin.x);
    fromY.set(origin.y);
  };

  const fly = (to: 0 | 1, card: HTMLElement | null) => {
    aimAt(card);

    animate(progress, to, {
      ...(still ? { duration: 0 } : SPRING),
      onUpdate: () => {
        if (to === 0) {
          // WARNING: going back restores the page's old scroll a few frames in, which can take the card off screen.
          card?.scrollIntoView({ block: "nearest" });
          aimAt(card);
        }
      },
      onComplete: () => {
        if (to === 0) {
          remove?.();
        }
      },
    });
  };

  const steer = useEffectEvent((shownId: string, present: boolean) => {
    const was = heading.current;
    const to = present ? 1 : 0;
    const card = cardOf(feedRef.current, shownId);
    heading.current = { id: shownId, to };

    if (was?.id === shownId && was.to === to) {
      return;
    }

    if (to === 0) {
      onLanding();
      fly(0, card);
    } else if (was?.to === 1) {
      progress.jump(1);
      card?.scrollIntoView({ block: "nearest" });
    } else if (was !== null || card !== null) {
      if (was?.id !== shownId) {
        progress.jump(0);
      }

      fly(1, card);
    }
  });

  useLayoutEffect(() => {
    if (isPresent) {
      holdPage();
    } else {
      releasePage();
    }

    return releasePage;
  }, [isPresent]);

  useLayoutEffect(() => {
    steer(id, isPresent);
  }, [id, isPresent]);

  return {
    isPresent,
    recording: {
      borderRadius: useTransform(() => RADIUS / scale.get()),
      opacity: useTransform(() => 1 - (1 - progress.get()) * fade.get()),
      scale,
      x: useTransform(() => (1 - progress.get()) * fromX.get()),
      y: useTransform(() => (1 - progress.get()) * fromY.get()),
    },
    slotRef,
  };
};
