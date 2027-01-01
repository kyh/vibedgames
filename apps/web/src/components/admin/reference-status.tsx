import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Badge } from "@repo/ui/components/badge";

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

/** Whether a reference is live, a draft, still being cut or failed. */
export const ReferenceStatus = ({ reference }: { reference: ManagedReference }) => {
  const { label, variant } = statusOf(reference);

  return <Badge variant={variant}>{label}</Badge>;
};
