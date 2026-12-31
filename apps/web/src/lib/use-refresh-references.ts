import { useQueryClient } from "@tanstack/react-query";

import { useORPC } from "#/lib/orpc.tsx";

/**
 * Reloads the admin list and the public library after a reference changed. It
 * leaves `references.process` alone: cancelling that call would drop a cut the
 * server is about to store.
 */
export const useRefreshReferences = () => {
  const orpc = useORPC();
  const qc = useQueryClient();

  return async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: orpc.references.list.key() }),
      qc.invalidateQueries({ queryKey: orpc.references.search.key() }),
    ]);
  };
};
