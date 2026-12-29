import { Input as InputPrimitive } from "@base-ui/react/input";

import { cn } from "cn";

/** The look of a one-line field, for a native control `Input` cannot render. */
const inputClassName =
  "h-9 w-full min-w-0 rounded-full border border-input bg-field px-3 py-1 text-base outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-[0.8125rem]/5";

const Input = ({ className, ...props }: InputPrimitive.Props) => (
  <InputPrimitive data-slot="input" className={cn(inputClassName, className)} {...props} />
);

export { Input, inputClassName };
