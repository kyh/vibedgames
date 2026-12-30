import { createHydrationOptions } from "@orpc/tanstack-query";
import { QueryClient } from "@tanstack/react-query";

import { toast } from "@repo/ui/components/toast-queue";

const hydration = createHydrationOptions();

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      dehydrate: {
        ...hydration.dehydrate,
        shouldDehydrateQuery: (query) =>
          query.state.status === "pending" || query.state.status === "success",
      },
      hydrate: hydration.hydrate,
      mutations: {
        onError: (error) => {
          toast.error(error.message);
        },
      },
      queries: {
        staleTime: 30 * 1000,
      },
    },
  });
