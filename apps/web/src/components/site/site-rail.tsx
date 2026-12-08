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
      "absolute top-0 left-0 size-9 rounded-full nav-highlight transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
      index === -1 && "opacity-0",
    )}
  />
);

interface SiteRailProps {
  title: string;
  account: Account;
  /** Tucked away while a game is being played. */
  hidden?: boolean;
  /** Floats over a game, so each group needs its own backing to stay legible. */
  overGame?: boolean;
}

/**
 * The site's one navigation: a left rail with the logo on top, the three tabs
 * centred and the account at the bottom. The page title sits beside the logo;
 * over a page it scrolls away with the content, over a game it stays with the
 * rail. Below `md` (the boundary `useIsMobile` shares) the rail lies down into
 * a top bar, whose title opens the tabs as a {@link PageSheet}.
 */
export const SiteRail = ({ title, account, hidden = false, overGame = false }: SiteRailProps) => {
  const tabs = useSiteTabs();
  const pathname = usePathname();
  const activeIndex = tabs.findIndex((tab) => tab.to === pathname);
  const backing = overGame && "md:nav-surface md:rounded-full";

  return (
    <motion.header {...gameChromeMotion(hidden, { x: -24 })} className="absolute top-0 left-0 z-20">
      <p
        className={cn(
          "text-muted-foreground [view-transition-name:site-title] left-rail top-0 hidden h-rail items-center text-sm whitespace-nowrap md:flex",
          overGame ? "fixed" : "absolute",
        )}
      >
        <span className={cn("px-4 py-1.5", overGame && "text-foreground", backing)}>{title}</span>
      </p>
      <div className="max-md:nav-surface max-md:inset-ring-0 md:w-rail [view-transition-name:site-rail] fixed inset-x-0 top-0 flex h-rail items-center px-2 md:inset-y-0 md:right-auto md:h-auto md:flex-col md:justify-between md:px-0 md:py-2">
        <Link
          to="/discover"
          aria-label="Vibedgames"
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/30 md:size-9",
            backing,
          )}
        >
          <Logo className="h-4.5 w-auto md:h-4" />
        </Link>
        <div className="flex min-w-0 flex-1 md:hidden">
          <PageSheet title={title} tabs={tabs} />
        </div>
        <nav aria-label="Main" className={cn("relative hidden flex-col gap-1.5 md:flex", backing)}>
          <TabHighlight index={activeIndex} />
          {tabs.map((tab) => (
            <RailTab key={tab.to} {...tab} />
          ))}
        </nav>
        <div className={cn("shrink-0", backing)}>
          <AccountMenu account={account} />
        </div>
      </div>
    </motion.header>
  );
};
