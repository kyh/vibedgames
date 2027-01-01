import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);

  return () => {
    query.removeEventListener("change", onChange);
  };
};

/** Whether the person asked for less motion, as of now. For an event handler; a component uses {@link useReducedMotion}. */
export const prefersReducedMotion = () => window.matchMedia(QUERY).matches;

/**
 * Whether the person asked for less motion. The server can't know, so it says no
 * and so does the render that hydrates its page; the answer follows at once.
 * Motion's hook of the same name answers during hydration, which then draws
 * something other than the server did.
 */
export const useReducedMotion = () =>
  useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
