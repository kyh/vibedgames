import { cn } from "cn";
import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";

import { gameChromeMotion, useGameChromeHidden } from "#/components/game/game-chrome.tsx";
import { useGameParam, usePathname } from "#/lib/use-game-param.ts";

const bracketClass =
  "absolute inset-0 flex items-center justify-between before:content-['['] after:content-[']']";

const tabClass = (active: boolean) =>
  cn(
    "text-muted-foreground hover:text-foreground pointer-events-auto relative px-3 py-1.5 transition",
    active && "text-foreground",
  );

interface NavTabProps {
  to: "/" | "/discover" | "/build";
  label: string;
  active: boolean;
  search: { game?: string };
}

const NavTab = ({ to, label, active, search }: NavTabProps) => (
  <Link to={to} search={search} className={tabClass(active)}>
    {label}
    {active && <motion.div layoutId="nav-bracket" className={bracketClass} />}
  </Link>
);

export const Nav = () => {
  const pathname = usePathname();
  const game = useGameParam();
  const hidden = useGameChromeHidden();
  const search = game !== undefined && game !== "" ? { game } : {};

  return (
    <motion.nav
      {...gameChromeMotion(hidden)}
      className="pointer-events-none fixed bottom-0 left-0 z-10 flex h-nav items-center gap-2 px-4 font-mono text-xs"
    >
      <NavTab to="/discover" label="Discover" active={pathname === "/discover"} search={search} />
      <NavTab to="/" label="Play" active={pathname === "/"} search={search} />
      <NavTab to="/build" label="Build" active={pathname === "/build"} search={{}} />
    </motion.nav>
  );
};
