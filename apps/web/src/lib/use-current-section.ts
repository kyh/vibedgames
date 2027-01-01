import { useSyncExternalStore } from "react";

const HEADER = 120;

const subscribe = (notify: () => void) => {
  window.addEventListener("scroll", notify, { passive: true });
  window.addEventListener("resize", notify);

  return () => {
    window.removeEventListener("scroll", notify);
    window.removeEventListener("resize", notify);
  };
};

/**
 * The id of the section being read: the last whose heading has passed the top
 * of the window. Near the end of the page the line it has to pass moves down,
 * because the last sections can never scroll to the top.
 */
export const useCurrentSection = (ids: readonly string[]) =>
  useSyncExternalStore(
    subscribe,
    () => {
      const left = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      const line = HEADER + Math.max(0, window.innerHeight * 0.6 - left);

      const passed = (id: string) => {
        const heading = document.querySelector(`#${CSS.escape(id)}`);

        return heading !== null && heading.getBoundingClientRect().top < line;
      };

      return ids.findLast(passed) ?? null;
    },
    () => null,
  );
