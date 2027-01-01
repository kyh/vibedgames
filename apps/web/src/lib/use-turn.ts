import { useEffect, useRef, useState } from "react";
import { useInView } from "motion/react";

import { useReducedMotion } from "#/lib/reduced-motion.ts";

/**
 * Counts from 0 to `count` and round again, a step every `ms`, while the element
 * `ref` is on is on screen. Stays at 0 for someone who asked for less motion.
 */
export const useTurn = <E extends Element>(count: number, ms: number) => {
  const ref = useRef<E>(null);
  const seen = useInView(ref);
  const still = useReducedMotion();
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    const timer =
      seen && !still
        ? setInterval(() => {
            setTurn((now) => (now + 1) % count);
          }, ms)
        : undefined;

    return () => {
      clearInterval(timer);
    };
  }, [count, ms, seen, still]);

  return { ref, turn };
};
