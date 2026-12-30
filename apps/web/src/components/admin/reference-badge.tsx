import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Badge } from "@repo/ui/components/badge";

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

/** Where a reference stands: a private draft, or live for every agent. */
export const ReferenceBadge = ({ reference }: { reference: ManagedReference }) => {
  const { label, variant } = statusOf(reference);

  return <Badge variant={variant}>{label}</Badge>;
};
