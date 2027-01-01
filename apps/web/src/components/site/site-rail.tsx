import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { motion } from "motion/react";

import { Logo } from "@repo/ui/components/logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";

import type { Account } from "#/components/site/account-menu.tsx";
import { AccountMenu } from "#/components/site/account-menu.tsx";
import { gameChromeMotion } from "#/components/game/game-chrome.tsx";
import { PageSheet } from "#/components/site/page-sheet.tsx";
import type { SiteTab } from "#/components/site/site-tabs.ts";
import { useSiteTabs } from "#/components/site/site-tabs.ts";
import { usePathname } from "#/lib/use-game-param.ts";

const RailTab = ({ icon: Icon, label, ...link }: SiteTab) => {
  const active = usePathname() === link.to;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            {...link}
            aria-label={label}
            className={cn(
              "text-muted-foreground hover:text-foreground relative flex size-9 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/30",
              active && "text-foreground",
            )}
          />
        }
      >
        <Icon className="relative size-4" />
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
};

const TabHighlight = ({ index }: { index: number }) => (
  <span
    aria-hidden
    style={{ translate: `0 calc(${Math.max(index, 0)} * 2.625rem)` }}
    className={cn(
      "absolute top-1 left-1 size-9 rounded-full nav-highlight transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
      index === -1 && "opacity-0",
    )}
  />
);

interface SiteRailProps {
  title: string;
  account: Account;
  /** Tucked away while a game is being played. */
  hidden?: boolean;
  /** Only the title beside the logo is tucked away, on a page that puts something else there. */
  titleHidden?: boolean;
}

/**
 * The site's one navigation: a left rail with the logo on top, the three tabs
 * centred on their own glass and the account at the bottom. The page title
 * sits beside the logo and scrolls away with the content. Below `md`
 * (the boundary `useIsMobile` shares) the rail is two pieces floating at the top: the
 * logo with the title, which opens the tabs as a {@link PageSheet}, and the account.
 * The page shows, and can be touched, between and around them.
 */
export const SiteRail = ({
  title,
  account,
  hidden = false,
  titleHidden = false,
}: SiteRailProps) => {
  const tabs = useSiteTabs();
  const pathname = usePathname();
  const activeIndex = tabs.findIndex((tab) => tab.to === pathname);
  const chromeMotion = gameChromeMotion(hidden, { x: -24 });

  // WARNING: animate these, never the header: its transform would re-anchor the fixed rail.
  return (
    <header className="absolute top-0 left-0 z-20">
      <motion.p
        {...gameChromeMotion(hidden || titleHidden, { x: -24 })}
        className="text-muted-foreground absolute left-rail top-0 hidden h-rail items-center text-sm whitespace-nowrap md:flex"
      >
        <span className="px-4">{title}</span>
      </motion.p>
      <motion.div
        {...chromeMotion}
        className="md:w-rail pointer-events-none fixed inset-x-4 top-3 flex items-center justify-between gap-2 *:pointer-events-auto md:inset-x-0 md:top-0 md:right-auto md:h-svh md:flex-col md:gap-0 md:pt-2 md:pb-4"
      >
        <div className="max-md:nav-surface flex min-w-0 items-center rounded-full max-md:pr-1.5 max-md:pl-1">
          <Link
            to="/discover"
            aria-label="Vibedgames"
            className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            <Logo className="h-4.5 w-auto md:h-4" />
          </Link>
          <div className="flex min-w-0 md:hidden">
            <PageSheet title={title} tabs={tabs} />
          </div>
        </div>
        <nav
          aria-label="Main"
          className="nav-surface relative hidden flex-col gap-1.5 rounded-full p-1 md:flex"
        >
          <TabHighlight index={activeIndex} />
          {tabs.map((tab) => (
            <RailTab key={tab.to} {...tab} />
          ))}
        </nav>
        <div className="shrink-0">
          <AccountMenu account={account} />
        </div>
      </motion.div>
    </header>
  );
};
