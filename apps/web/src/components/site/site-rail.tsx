import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { motion } from "motion/react";

import { Logo } from "@repo/ui/components/logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";

import type { Account } from "#/components/site/account.ts";
import { AccountMenu } from "#/components/site/account-menu.tsx";
import { gameChromeMotion } from "#/components/game/game-chrome.tsx";
import { SiteSheet } from "#/components/site/site-sheet.tsx";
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

const HomeLink = () => (
  <Link
    to="/discover"
    aria-label="Vibedgames"
    className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/30"
  >
    <Logo className="h-4.5 w-auto md:h-4" />
  </Link>
);

/**
 * The site's one navigation. From `md` up it is a rail down the left: the logo on
 * top, the three tabs centred on their own glass and the account at the bottom, with
 * the page title beside the logo, scrolling away with the content. Below `md` it is a
 * pill floating over the page: the logo and the title, which opens all of that as a
 * {@link SiteSheet}.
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

  return (
    <header>
      <motion.div
        {...chromeMotion}
        className="nav-surface fixed inset-x-4 top-3 z-20 flex w-fit rounded-full pl-1 md:hidden"
      >
        <HomeLink />
        <SiteSheet title={title} tabs={tabs} account={account} />
      </motion.div>
      <motion.p
        {...gameChromeMotion(hidden || titleHidden, { x: -24 })}
        className="text-muted-foreground absolute top-0 left-rail z-20 hidden h-rail items-center px-4 text-sm whitespace-nowrap md:flex"
      >
        {title}
      </motion.p>
      <motion.div
        {...chromeMotion}
        className="fixed top-0 left-0 z-20 hidden h-svh w-rail flex-col items-center justify-between pt-2 pb-4 md:flex"
      >
        <HomeLink />
        <nav
          aria-label="Main"
          className="nav-surface relative flex flex-col gap-1.5 rounded-full p-1"
        >
          <TabHighlight index={activeIndex} />
          {tabs.map((tab) => (
            <RailTab key={tab.to} {...tab} />
          ))}
        </nav>
        <AccountMenu account={account} />
      </motion.div>
    </header>
  );
};
