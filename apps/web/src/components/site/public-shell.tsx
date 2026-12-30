import { z } from "zod";

import { authClient } from "#/auth/client.ts";
import { DEFAULT_GAME, featuredGames } from "#/components/game/data.ts";
import { useGameChromeHidden } from "#/components/game/game-chrome.tsx";
import type { Account } from "#/components/site/account-menu.tsx";
import { SiteShell } from "#/components/site/site-shell.tsx";
import { useGameParam, usePathname } from "#/lib/use-game-param.ts";

const adminUser = z.looseObject({ role: z.literal("admin") });

const useAccount: () => Account = () => {
  const { data, isPending } = authClient.useSession();

  if (data) {
    const { email, name } = data.user;

    return {
      status: "signed-in",
      user: { email, isAdmin: adminUser.safeParse(data.user).success, name },
    };
  }

  return { status: isPending ? "pending" : "signed-out" };
};

const PAGE_TITLES = new Map([
  ["/about", "About"],
  ["/build", "Build"],
  ["/contact", "Contact"],
  ["/discover", "Discover"],
  ["/docs", "Docs"],
  ["/install", "Install"],
  ["/install/cli", "Install"],
  ["/install/mcp", "Install"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
]);

const usePageTitle = () => {
  const pathname = usePathname();
  const slug = useGameParam() ?? DEFAULT_GAME;

  if (pathname === "/") {
    return featuredGames.find((game) => game.slug === slug)?.name ?? slug;
  }

  return PAGE_TITLES.get(pathname.replace(/\/$/u, "")) ?? "Not found";
};

interface PublicShellProps {
  overlay?: React.ReactNode;
  children: React.ReactNode;
}

/** The shell of the public pages, where the session is only known in the browser. */
export const PublicShell = ({ overlay, children }: PublicShellProps) => (
  <SiteShell
    title={usePageTitle()}
    account={useAccount()}
    hidden={useGameChromeHidden()}
    overlay={overlay}
  >
    {children}
  </SiteShell>
);
