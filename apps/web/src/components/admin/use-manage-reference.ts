import type { ManagedReference } from "@repo/contract/references/references-schema";
import { toast } from "@repo/ui/components/toast-queue";
import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { useMutation, useQuery } from "@tanstack/react-query";

import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

const POLL_MS = 5000;

const PUBLISHED = "Live for every agent";

/** What a reference is called until it has a name. */
export const referenceName = ({ name }: Pick<ManagedReference, "name">) =>
  name === "" ? "Untitled capture" : name;

/** A reference as it stands now: one whose frames are being cut is moved along until they are. */
export const useLatestReference = (listed: ManagedReference) => {
  const orpc = useORPC();

  const progress = useQuery(
    orpc.references.process.queryOptions({
      enabled: listed.status === "processing",
      input: { id: listed.id },
      refetchInterval: ({ state }) => (state.data?.status === "processing" ? POLL_MS : false),
    }),
  );

  return listed.status === "processing" ? (progress.data ?? listed) : listed;
};

/** What an admin does to a reference of any kind: edit it, show or hide it, and delete it once they confirm. */
export const useManageReference = (reference: ManagedReference) => {
  const orpc = useORPC();
  const refresh = useRefreshReferences();
  const { id } = reference;
  const name = referenceName(reference);

  const update = useMutation(
    orpc.references.update.mutationOptions({
      onSuccess: async (_updated, { visibility }) => {
        toast.success(visibility === "public" ? PUBLISHED : "Saved as a draft");
        await refresh();
      },
    }),
  );

  const remove = useMutation(
    orpc.references.delete.mutationOptions({
      onSuccess: async () => {
        toast.success(`${name} deleted`);
        await refresh();
      },
    }),
  );

  const confirmDelete = (onDeleted?: () => void) => {
    alertDialog.open(`Delete ${name}?`, {
      action: {
        label: "Delete",
        onClick: async () => {
          await remove.mutateAsync({ id });
          onDeleted?.();
        },
      },
      description: "This deletes its files and text. There is no undo.",
    });
  };

  return { confirmDelete, update };
};
