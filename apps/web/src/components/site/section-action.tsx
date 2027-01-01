import { buttonVariants } from "@repo/ui/components/button";

import { isInternal } from "#/components/site/prose.tsx";
import type { Section } from "#/lib/doc.ts";

/** A section's one thing to do, as a button. */
export const SectionAction = ({ action }: { action: NonNullable<Section["action"]> }) => (
  <a
    href={action.href}
    rel={isInternal(action.href) ? undefined : "noopener noreferrer"}
    className={buttonVariants({ variant: "secondary" })}
  >
    {action.label}
  </a>
);
