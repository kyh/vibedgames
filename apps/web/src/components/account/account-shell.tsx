import { Link } from "@tanstack/react-router";

import type { ShellUser } from "#/components/site/account-menu.tsx";
import { SideNav, SideNavGroup, sideNavLink, SideNavLayout } from "#/components/site/side-nav.tsx";
import { PageColumn } from "#/components/site/site-page.tsx";
import { SiteRail } from "#/components/site/site-rail.tsx";
import { ACCOUNT_PAGES, accountPageAt, ADMIN_PAGES } from "#/lib/account-pages.ts";
import { usePathname } from "#/lib/use-game-param.ts";

const Pages = ({
  current,
  pages,
  title,
}: {
  current: string | undefined;
  pages: typeof ACCOUNT_PAGES | typeof ADMIN_PAGES;
  title: string;
}) => (
  <SideNavGroup title={title}>
    {pages.map(({ label, to }) => (
      <li key={to}>
        <Link
          to={to}
          activeOptions={{ exact: true }}
          aria-current={to === current ? "page" : undefined}
          className={sideNavLink(to === current)}
        >
          {label}
        </Link>
      </li>
    ))}
  </SideNavGroup>
);

/**
 * What every signed-in page has around it: the site's rail, and the account's
 * pages listed beside the one that is open. Deliberately no page-entrance
 * animation: loading states are the skeletons' job.
 */
export const AccountShell = ({
  children,
  user,
}: {
  children: React.ReactNode;
  user: ShellUser;
}) => {
  const page = accountPageAt(usePathname());

  return (
    <>
      <SiteRail title={page?.label ?? ""} titleHidden account={{ status: "signed-in", user }} />
      <PageColumn>
        <SideNavLayout
          nav={
            <SideNav label="Account" current={page?.to}>
              <Pages title="Account" pages={ACCOUNT_PAGES} current={page?.to} />
              {user.isAdmin && <Pages title="Admin" pages={ADMIN_PAGES} current={page?.to} />}
            </SideNav>
          }
        >
          <main className="min-w-0">{children}</main>
        </SideNavLayout>
      </PageColumn>
    </>
  );
};
