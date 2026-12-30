import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

import { cn } from "cn";

const badgeVariants = cva(
  "inline-flex h-4.5 w-fit shrink-0 items-center rounded-full px-1.5 text-2xs font-medium whitespace-nowrap",
  {
    defaultVariants: { variant: "default" },
    variants: {
      variant: {
        default: "bg-muted text-muted-foreground",
        destructive: "bg-destructive/16 text-destructive",
        info: "bg-info/16 text-info",
        success: "bg-success/16 text-success",
      },
    },
  },
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

const Badge = ({
  className,
  mono = false,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { mono?: boolean }) => (
  <span
    data-slot="badge"
    className={cn(badgeVariants({ variant }), mono && "font-mono", className)}
    {...props}
  />
);

export { Badge };

export type { BadgeVariant };
