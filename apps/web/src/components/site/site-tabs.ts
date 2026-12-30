import { CompassIcon, HammerIcon, PlayIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useGameParam, usePathname } from "#/lib/use-game-param.ts";

export interface SiteTab {
  to: "/" | "/discover" | "/build";
  label: string;
  icon: LucideIcon;
  /** `true` keeps the current page's own search. */
  search: { game?: string } | true;
}

/** The site's three tabs. Discover and Play hand the open game to each other, so Play goes back to it. */
export const useSiteTabs = () => {
  const pathname = usePathname();
  const game = useGameParam();
  const gameSearch = game === undefined || game === "" ? {} : { game };

  return [
    {
      icon: CompassIcon,
      label: "Discover",
      search: pathname === "/discover" || gameSearch,
      to: "/discover",
    },
    {
      icon: PlayIcon,
      label: "Play",
      search: pathname === "/" || gameSearch,
      to: "/",
    },
    { icon: HammerIcon, label: "Build", search: {}, to: "/build" },
  ] satisfies SiteTab[];
};
