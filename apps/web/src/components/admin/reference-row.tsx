import { useState } from "react";
import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { useMutation } from "@tanstack/react-query";

import { formatDateCompact } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

const statusOf = ({ status, visibility }: ManagedReference) => {
  if (status === "failed") {
    return { label: "Failed", variant: "destructive" } as const;
  }

  if (status === "processing") {
    return { label: "Cutting frames", variant: "info" } as const;
  }

  return visibility === "public"
    ? ({ label: "Live", variant: "success" } as const)
    : ({ label: "Draft", variant: "default" } as const);
};

/** One reference in the admin list: where it stands, and once opened its `children` and a way to delete it. */
export const ReferenceRow = ({
  children,
  made,
  reference,
}: {
  children: React.ReactNode;
  /** What it was made for, beside its date. */
  made?: string;
  reference: ManagedReference;
}) => {
  const orpc = useORPC();
  const refresh = useRefreshReferences();
  const [opened, setOpened] = useState(false);
  const { label, variant } = statusOf(reference);
  const name = reference.name === "" ? "Untitled capture" : reference.name;

  const remove = useMutation(
    orpc.references.delete.mutationOptions({
      onSuccess: async () => {
        toast.success(`${name} deleted`);
        await refresh();
      },
    }),
  );

  return (
    <li className="py-3">
      <details
        onToggle={() => {
          setOpened(true);
        }}
      >
        <summary className="flex h-11 cursor-pointer items-center gap-3 text-sm">
          <Badge variant={variant}>{label}</Badge>
          <span className="min-w-0 truncate">{name}</span>
          <span className="text-muted-foreground ml-auto shrink-0 text-xs">
            {made !== undefined && `${made}, `}
            {formatDateCompact(reference.created_at)}
          </span>
        </summary>
        {opened && (
          <div className="space-y-4 pt-3 pb-6">
            {children}
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                alertDialog.open(`Delete ${name}?`, {
                  action: {
                    label: "Delete",
                    onClick: async () => {
                      await remove.mutateAsync({ id: reference.id });
                    },
                  },
                  description: "This deletes its files and text. There is no undo.",
                });
              }}
            >
              Delete
            </Button>
          </div>
        )}
      </details>
    </li>
  );
};
