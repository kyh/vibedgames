import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { CompassIcon, HammerIcon, PlayIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";

import { Logo } from "@repo/ui/components/logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { useIsMobile } from "@repo/ui/hooks/use-mobile";

import type { Account } from "#/components/site/account-menu.tsx";
import { AccountMenu } from "#/components/site/account-menu.tsx";
import { gameChromeMotion } from "#/components/game/game-chrome.tsx";
import { useGameParam, usePathname } from "#/lib/use-game-param.ts";

interface RailTabProps {
  to: "/" | "/discover" | "/build";
  label: string;
  icon: LucideIcon;
  search: { game?: string };
}

const RailTab = ({ to, label, icon: Icon, search }: RailTabProps) => {
  const active = usePathname() === to;
  const isMobile = useIsMobile();

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            to={to}
            search={active ? true : search}
            viewTransition={to !== "/build"}
            aria-label={label}
            className={cn(
              "text-muted-foreground hover:text-foreground relative flex size-11 md:size-9 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/30",
              active && "text-foreground",
            )}
          />
        }
      >
        {active && (
          <motion.span
            layoutId="rail-disc"
            transition={{ bounce: 0.15, duration: 0.3, type: "spring" }}
            className="absolute inset-0.5 rounded-full md:inset-0 bg-white/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
          />
        )}
        <Icon className="relative size-5 md:size-4" />
      </TooltipTrigger>
      <TooltipContent side={isMobile ? "bottom" : "right"}>{label}</TooltipContent>
    </Tooltip>
  );
};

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
 * centred and the account at the bottom. Below `md` (the boundary
 * `useIsMobile` shares, which keeps tooltips on the right side) it lies down
 * into a top bar. The page title sits beside the logo; over a page it scrolls
 * away with the content, over a game it stays with the rail.
 */
export const SiteRail = ({ title, account, hidden = false, overGame = false }: SiteRailProps) => {
  const game = useGameParam();
  const gameSearch = game === undefined || game === "" ? {} : { game };
  const backing = overGame && "md:bg-background/80 md:rounded-full md:backdrop-blur-md";

  return (
    <motion.header {...gameChromeMotion(hidden, { x: -24 })} className="absolute top-0 left-0 z-20">
      <p
        className={cn(
          "text-muted-foreground left-rail top-0 hidden h-rail items-center text-sm whitespace-nowrap md:flex",
          overGame ? "fixed" : "absolute",
        )}
      >
        <span className={cn(overGame && "text-foreground px-3 py-1.5", backing)}>{title}</span>
      </p>
      <div className="bg-background/80 md:w-rail fixed inset-x-0 top-0 flex h-rail items-center gap-1 px-2 backdrop-blur-md md:inset-y-0 md:right-auto md:h-auto md:flex-col md:justify-between md:bg-transparent md:px-0 md:py-2.5 md:backdrop-blur-none">
        <Link
          to="/discover"
          aria-label="Vibedgames"
          className={cn(
            "flex size-11 shrink-0 md:size-9 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/30",
            backing,
          )}
        >
          <Logo className="h-4.5 w-auto md:h-4" />
        </Link>
        <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm md:hidden">
          {title}
        </span>
        <nav aria-label="Main" className={cn("flex md:flex-col md:gap-1", backing)}>
          <RailTab to="/discover" label="Discover" icon={CompassIcon} search={gameSearch} />
          <RailTab to="/" label="Play" icon={PlayIcon} search={gameSearch} />
          <RailTab to="/build" label="Build" icon={HammerIcon} search={{}} />
        </nav>
        <div className={cn("shrink-0", backing)}>
          <AccountMenu account={account} />
        </div>
      </div>
    </motion.header>
  );
};
