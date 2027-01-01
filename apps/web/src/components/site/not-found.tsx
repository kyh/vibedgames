import { Link } from "@tanstack/react-router";
import { GhostIcon } from "lucide-react";

import { buttonVariants } from "@repo/ui/components/button";

import { DeadEnd } from "#/components/site/dead-end.tsx";
import { SiteNav } from "#/components/site/site-nav.tsx";
import { NoScriptSections } from "#/components/site/text-fallback.tsx";
import { notFoundDoc } from "#/content/not-found.ts";
import { usePathname } from "#/lib/use-game-param.ts";

const LONG_PATH = 60;

/** HTML representation of a 404. The markdown one is `notFoundMarkdown`, whose links a client without JavaScript gets here too. */
export const NotFoundPage = () => {
  const pathname = usePathname();

  return (
    <>
      <main>
        <DeadEnd
          icon={GhostIcon}
          title="Page not found"
          actions={
            <>
              <Link to="/discover" className={buttonVariants()}>
                Discover games
              </Link>
              <Link to="/docs" className={buttonVariants({ variant: "secondary" })}>
                Read the docs
              </Link>
            </>
          }
        >
          {pathname.length > LONG_PATH
            ? "There’s nothing here."
            : `There’s nothing at ${pathname}.`}{" "}
          The link is wrong, or the page has moved.
        </DeadEnd>
        <NoScriptSections doc={notFoundDoc(pathname)} />
      </main>
      <SiteNav />
    </>
  );
};
