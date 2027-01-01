import type { ShellUser } from "#/components/site/account-menu.tsx";
import { PageColumn } from "#/components/site/site-page.tsx";
import { SiteRail } from "#/components/site/site-rail.tsx";
import { usePathname } from "#/lib/use-game-param.ts";

const TITLES = new Map([
  ["/admin", "Admin"],
  ["/home", "My games"],
  ["/settings", "Settings"],
]);

/**
 * Shared chrome for every logged-in page (/home, /settings, /admin). The rail's
 * width pads both sides so the page stays viewport-centred.
 * Deliberately no page-entrance animation: loading states are the skeletons'
 * job.
 */
export const AccountShell = ({
  user,
  children,
}: {
  user: ShellUser;
  children: React.ReactNode;
}) => (
  <>
    <SiteRail title={TITLES.get(usePathname()) ?? ""} account={{ status: "signed-in", user }} />
    <PageColumn width="narrow">
      <main>{children}</main>
    </PageColumn>
  </>
);
