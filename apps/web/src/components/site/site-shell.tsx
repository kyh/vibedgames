import { useRouter } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useEffect } from "react";

import { gameChromeMotion } from "#/components/game/game-chrome.tsx";
import type { Account } from "#/components/site/account-menu.tsx";
import { SiteRail } from "#/components/site/site-rail.tsx";
import { focusPage, PAGE_SCROLLER_ID } from "#/lib/page-scroller.ts";

interface SiteShellProps {
  title: string;
  account: Account;
  /** The chrome is tucked away while a game is being played. */
  hidden?: boolean;
  /** What stays put over the page, in rows of its own. */
  overlay?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * What every page with the rail sits in. The page scrolls inside it and the window
 * never does, so a phone's browser bar stays as it is and nothing at the bottom has
 * to follow it. Over the page lies a grid as tall as the window: the rail in the
 * first row (the first column from `md`), the dock in the last. It sticks inside the
 * scroller rather than sitting beside it, so a swipe that starts on the dock still
 * scrolls the page.
 *
 * The outer clip matters: without one, Chrome on Android treats a scroller that fills the
 * window as the window itself and hides its bar again. The page takes focus when
 * nothing else has it, so that the keyboard scrolls it.
 */
export const SiteShell = ({
  title,
  account,
  hidden = false,
  overlay,
  children,
}: SiteShellProps) => {
  const router = useRouter();

  useEffect(() => {
    focusPage();

    return router.subscribe("onRendered", focusPage);
  }, [router]);

  return (
    <div className="h-dvh overflow-clip print:h-auto">
      <div
        data-scroll-restoration-id={PAGE_SCROLLER_ID}
        tabIndex={-1}
        className="relative grid h-full grid-cols-[minmax(0,1fr)] overflow-y-auto outline-none"
      >
        <div className="relative col-start-1 row-start-1">
          <motion.p
            {...gameChromeMotion(hidden, { x: -24 })}
            className="text-muted-foreground absolute left-rail top-0 hidden h-rail items-center text-sm whitespace-nowrap md:flex"
          >
            <span className="px-4">{title}</span>
          </motion.p>
          {children}
        </div>
        <div className="pointer-events-none sticky top-0 z-10 col-start-1 row-start-1 grid h-dvh overflow-clip grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto]">
          {overlay}
          <SiteRail title={title} account={account} hidden={hidden} />
        </div>
      </div>
    </div>
  );
};
