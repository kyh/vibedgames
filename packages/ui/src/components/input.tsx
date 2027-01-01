import { Input as InputPrimitive } from "@base-ui/react/input";

import { cn } from "cn";

/** The look of a one-line field, for a native control `Input` cannot render. */
const inputClassName =
  "h-9 w-full min-w-0 rounded-full border border-input bg-field px-3 py-1 text-base outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-(length:--text-ui)/5";

const filled =
  "h-10 rounded-md bg-secondary text-center not-focus-visible:not-aria-invalid:border-transparent";

const inputVariants = {
  code: cn(filled, "font-mono tracking-[0.3em] uppercase"),
  default: "read-only:bg-transparent read-only:text-muted-foreground",
  filled,
  mono: "font-mono read-only:text-muted-foreground",
};

type InputProps = InputPrimitive.Props & { variant?: keyof typeof inputVariants };

const Input = ({ className, variant = "default", ...props }: InputProps) => (
  <InputPrimitive
    data-slot="input"
    className={cn(inputClassName, inputVariants[variant], className)}
    {...props}
  />
);

export { Input, inputClassName };
