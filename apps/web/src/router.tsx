import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { makeORPCClient, ORPCProvider } from "#/lib/orpc.tsx";
import { PAGE_SCROLLER } from "#/lib/page-scroller.ts";
import { createQueryClient } from "#/lib/query-client.ts";
import { routeTree } from "./routeTree.gen.ts";

export const getRouter = () => {
  const queryClient = createQueryClient();
  const orpc = createTanstackQueryUtils(makeORPCClient());

  const router = createRouter({
    Wrap: (props) => <ORPCProvider orpc={orpc} {...props} />,
    context: { queryClient },
    defaultPreload: "intent",
    routeTree,
    scrollRestoration: true,
    scrollToTopSelectors: [PAGE_SCROLLER],
  });

  setupRouterSsrQueryIntegration({ queryClient, router });

  return router;
};
