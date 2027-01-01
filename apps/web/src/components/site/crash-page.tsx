import { Link } from "@tanstack/react-router";
import { BugIcon } from "lucide-react";

import { Button, buttonVariants } from "@repo/ui/components/button";

import { DeadEnd } from "#/components/site/dead-end.tsx";
import { siteConfig } from "#/lib/site-config.ts";

/**
 * What a page that threw shows in its place, centred in the window whatever
 * layout it broke inside. Both ways out load afresh, so neither leans on the
 * state that broke.
 */
export const CrashPage = () => (
  <div className="fixed inset-0 overflow-y-auto overscroll-contain">
    <DeadEnd
      icon={BugIcon}
      title="Something broke"
      actions={
        <>
          <Button
            onClick={() => {
              window.location.reload();
            }}
          >
            Try again
          </Button>
          <Link to="/discover" reloadDocument className={buttonVariants({ variant: "secondary" })}>
            Discover games
          </Link>
        </>
      }
    >
      That’s on us, not you. If it keeps happening,{" "}
      <a href={siteConfig.issues} className="text-foreground underline underline-offset-4">
        tell us what you were doing
      </a>
      .
    </DeadEnd>
  </div>
);
