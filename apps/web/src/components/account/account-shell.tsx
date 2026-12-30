import type { ShellUser } from "#/components/site/account-menu.tsx";
import { SiteShell } from "#/components/site/site-shell.tsx";
import { usePathname } from "#/lib/use-game-param.ts";

const TITLES = new Map([
  ["/admin", "Admin"],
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
  <SiteShell title={TITLES.get(usePathname()) ?? ""} account={{ status: "signed-in", user }}>
    <main className="px-6 pt-28 pb-16 md:px-rail-text">
      <div className="mx-auto max-w-3xl space-y-16">{children}</div>
    </main>
  </SiteShell>
);
