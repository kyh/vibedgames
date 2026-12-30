import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Badge } from "@repo/ui/components/badge";

const statusOf = ({ published_at: publishedAt, status, visibility }: ManagedReference) => {
  if (status === "failed") {
    return { label: "Failed", variant: "destructive" } as const;
  }

  if (status === "processing") {
    return { label: "Cutting frames", variant: "info" } as const;
  }

  if (visibility === "public") {
    return { label: "Live", variant: "success" } as const;
  }

  return { label: publishedAt === null ? "Draft" : "Hidden", variant: "default" } as const;
};

/** Where a reference stands: a draft nobody has published, live, or hidden after it was. */
export const ReferenceBadge = ({ reference }: { reference: ManagedReference }) => {
  const { label, variant } = statusOf(reference);

  return <Badge variant={variant}>{label}</Badge>;
};
