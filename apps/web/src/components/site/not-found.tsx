import { useRouterState } from "@tanstack/react-router";

import { Prose } from "#/components/site/prose.tsx";
import { PublicShell } from "#/components/site/public-shell.tsx";
import { notFoundDoc } from "#/content/not-found.ts";

/** HTML representation of a 404. The markdown one is `notFoundMarkdown`. */
export const NotFoundPage = () => {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <PublicShell>
      <Prose doc={notFoundDoc(pathname)} />
    </PublicShell>
  );
};
