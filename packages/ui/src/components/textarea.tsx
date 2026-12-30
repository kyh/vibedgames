import * as React from "react";

import { cn } from "cn";

const Textarea = ({ className, ...props }: React.ComponentProps<"textarea">) => (
  <textarea
    data-slot="textarea"
    className={cn(
      "flex field-sizing-content min-h-16 w-full rounded-xl border border-input bg-field px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-(length:--text-ui)/5",
      className,
    )}
    {...props}
  />
);

export { Textarea };
