import { useEffect, useState } from "react";

import { pageScroller } from "#/lib/page-scroller.ts";

const SETTLE_MS = 250;

const plays = () =>
  window.matchMedia("(hover: none) and (prefers-reduced-motion: no-preference)").matches;

const sightLine = ({ clientHeight, scrollHeight, scrollTop }: HTMLElement) => {
  const scrollable = scrollHeight - clientHeight;

  return scrollable > 0 ? (scrollTop / scrollable) * clientHeight : 0;
};

const nearestTo = (y: number, list: HTMLElement) => {
  let nearest: { slug: string | undefined; distance: number } | undefined;

  for (const cartridge of list.querySelectorAll<HTMLElement>("[data-cartridge]")) {
    const { top, bottom } = cartridge.getBoundingClientRect();
    const distance = Math.max(top - y, y - bottom, 0);

    if (nearest === undefined || distance < nearest.distance) {
      nearest = { distance, slug: cartridge.dataset.cartridge };
    }
  }

  return nearest?.slug;
};

/**
 * The slug of the cartridge a touch screen has come to rest on, which stands in
 * for hover there. It waits for scrolling to stop, so a flick through the shelf
 * loads one clip and not every one it passes. The line it looks along slides from
 * the top of the screen to its foot as the page goes by, so the first and last
 * rows get a turn too. Mark each cartridge with `data-cartridge`.
 */
export const useRestingCartridge = (listRef: React.RefObject<HTMLElement | null>) => {
  const [slug, setSlug] = useState<string>();

  useEffect(() => {
    const page = pageScroller();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const settle = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setSlug(
          plays() && page !== null && listRef.current !== null
            ? nearestTo(sightLine(page), listRef.current)
            : undefined,
        );
      }, SETTLE_MS);
    };

    settle();
    page?.addEventListener("scroll", settle, { passive: true });
    window.addEventListener("resize", settle);

    return () => {
      clearTimeout(timer);
      page?.removeEventListener("scroll", settle);
      window.removeEventListener("resize", settle);
    };
  }, [listRef]);

  return slug;
};
