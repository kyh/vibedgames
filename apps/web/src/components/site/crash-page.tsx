import { BugIcon } from "lucide-react";

import { Button } from "@repo/ui/components/button";

import { DeadEnd } from "#/components/site/dead-end.tsx";
import { siteConfig } from "#/lib/site-config.ts";

/**
 * What a page that threw shows in its place, centred in the window whatever
 * layout it broke inside. Trying again loads the page afresh, so it does not
 * lean on the state that broke.
 */
export const CrashPage = () => (
  <div className="fixed inset-0 overflow-y-auto overscroll-contain">
    <DeadEnd
      icon={BugIcon}
      title="Something broke"
      action={
        <Button
          onClick={() => {
            window.location.reload();
          }}
        >
          Try again
        </Button>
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
