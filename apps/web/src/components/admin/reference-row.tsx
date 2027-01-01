import { useState } from "react";
import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { useMutation } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";

import { formatDateCompact } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

const statusOf = ({ status, visibility }: ManagedReference) => {
  if (status === "failed") {
    return { label: "Failed", variant: "destructive" } as const;
  }

  if (status === "processing") {
    return { label: "Cutting frames", variant: "default" } as const;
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
    <li>
      <details
        className="group"
        onToggle={() => {
          setOpened(true);
        }}
      >
        <summary className="hover:bg-foreground/3 focus-visible:ring-ring flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-medium">{name}</span>
              <Badge variant={variant}>{label}</Badge>
            </span>
            <span className="text-muted-foreground mt-0.5 block truncate text-xs/4.5">
              {made !== undefined && `${made} · `}
              Added {formatDateCompact(reference.created_at)}
            </span>
          </span>
          <ChevronDownIcon className="text-muted-foreground size-4 shrink-0 transition-transform duration-200 group-open:rotate-180" />
        </summary>
        {opened && (
          <div className="space-y-4 px-5 pt-2 pb-5">
            {children}
            <div className="border-t pt-4">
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
          </div>
        )}
      </details>
    </li>
  );
};
