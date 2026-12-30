import type { ShellUser } from "#/components/site/account-menu.tsx";
import { SiteRail } from "#/components/site/site-rail.tsx";
import { usePathname } from "#/lib/use-game-param.ts";

const TITLES = new Map([
  ["/admin", "Admin"],
  ["/admin/references", "Reference clips"],
  ["/home", "My games"],
  ["/settings", "Settings"],
]);

/**
 * Shared chrome for every logged-in page (/home, /settings, /admin). The rail's
 * width pads both sides so the content column stays viewport-centred.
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
    <main className="px-6 pt-28 pb-16 md:px-rail-text">
      <div className="mx-auto max-w-3xl space-y-16">{children}</div>
    </main>
  </>
);
